import {z} from "zod";
import {audience, authorize, automatic, businessInfo, provider, send, SmsError} from "@/lib/server/sms";
import {smsPhone, SMS_MAX} from "@/lib/sms";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers: {"Cache-Control": "no-store"}});
const id = z.string().uuid();
const input = z.discriminatedUnion("action", [
  z.object({action: z.literal("send"), businessId: id, phones: z.array(z.string()).min(1).max(1000), message: z.string().trim().min(1).max(SMS_MAX)}),
  z.object({action: z.literal("automatic"), businessId: id, force: z.boolean().default(false)}),
  z.object({action: z.literal("settings"), businessId: id, senderId: z.string().trim().regex(/^[A-Za-z0-9 .-]{1,11}$/, "Use 1 to 11 letters, numbers or spaces for the sender name.").or(z.literal("")), autoMessages: z.boolean()}),
]);

async function guard(run: () => Promise<Response>) {
  try { return await run(); }
  catch (cause) { return cause instanceof SmsError ? reply({error: cause.message}, cause.status) : reply({error: "SMS request failed. Try again."}, 500); }
}

/** Status, settings and recent history for one business. */
export const GET = (request: Request) => guard(async () => {
  const businessId = id.safeParse(new URL(request.url).searchParams.get("business"));
  if (!businessId.success) return reply({error: "Select a valid business."}, 400);
  const access = await authorize(request, businessId.data);
  const info = await businessInfo(access.db, businessId.data);
  const history = await access.db.from("sms_messages").select("id,kind,recipient:recipients->0,recipient_count,body,status,credit_used,failure_reason,created_at")
    .eq("business_id", businessId.data).order("created_at", {ascending: false}).limit(50);
  if (history.error) throw new SmsError("SMS database setup is missing. Run supabase/migrations/202612090001_sms.sql.", 503);
  return reply({configured: !!provider(), sender: info.sender, autoMessages: info.auto, admin: access.admin, history: history.data});
});

export const POST = (request: Request) => guard(async () => {
  const raw = await request.text();
  if (raw.length > 40000) return reply({error: "Request is too large."}, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return reply({error: "Invalid request."}, 400); }
  const parsed = input.safeParse(body);
  if (!parsed.success) return reply({error: parsed.error.issues[0]?.message ?? "Invalid request."}, 400);
  const p = parsed.data, access = await authorize(request, p.businessId);

  if (p.action === "settings") {
    if (!access.admin) throw new SmsError("Only an admin can change SMS settings.", 403);
    const saved = await access.db.from("sms_settings").upsert({business_id: p.businessId, sender_id: p.senderId || null, auto_messages: p.autoMessages, updated_at: new Date().toISOString()});
    if (saved.error) throw new SmsError("SMS database setup is missing. Run supabase/migrations/202612090001_sms.sql.", 503);
    return reply({ok: true});
  }
  // Staff trigger the regular check, which respects the saved setting; only an admin may force it.
  if (p.action === "automatic" && p.force && !access.admin) throw new SmsError("Only an admin can send confirmations and reminders manually.", 403);
  if (p.action === "automatic") return reply(await automatic(access.db, p.businessId, access.product, access.userId, p.force));

  // The browser only names phone numbers; who may receive them is decided here.
  const people = await audience(access.db, p.businessId, access.product);
  const wanted = [...new Set(p.phones.map(x => smsPhone(x)).filter((x): x is string => !!x))];
  const allowed = wanted.map(x => people.get(x)).filter(x => !!x);
  if (wanted.length > 1 && !access.admin) throw new SmsError("Only an admin can send to several people at once.", 403);
  if (!allowed.length) throw new SmsError("None of these people have agreed to receive messages.");
  const info = await businessInfo(access.db, p.businessId);
  const result = await send(access.db, {businessId: p.businessId, kind: allowed.length > 1 ? "bulk" : "single", people: allowed, body: p.message, sender: info.sender, userId: access.userId});
  return reply({...result, sentTo: allowed.length, leftOut: wanted.length - allowed.length + (p.phones.length - wanted.length)});
});
