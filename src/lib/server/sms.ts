// Server-only SMS sending through mNotify. Never import this from browser code.
import {createClient, type SupabaseClient} from "@supabase/supabase-js";
import {confirmationText, dayIn, reminderText, smsPhone, SMS_MAX} from "@/lib/sms";
import type {ClinicState} from "@/lib/hms/domain";

export type Person = {name: string; phone: string};
export type Access = {db: SupabaseClient; userId: string; product: "business" | "clinic"; admin: boolean};
export class SmsError extends Error { constructor(message: string, public status = 400) { super(message); } }

const MAX_RECIPIENTS = 1000, PAGE = 1000, SEND_TIMEOUT_MS = 20000;
// A message mNotify refused is tried again only after this long, so a lasting problem is not retried on every run.
const RETRY_AFTER_MS = 6 * 3600000;
const AUTOMATIC_TIMEOUT_MS = 45000, AUTOMATIC_FINALIZATION_MARGIN_MS = 5000;
const automaticTimeout = () => new SmsError("Automatic SMS processing reached its time limit. Remaining messages will be checked on the next run.", 503);

async function request<Q extends {abortSignal(signal: AbortSignal): Q}, T>(query: Q, complete: (query: Q) => PromiseLike<T>, deadline?: number): Promise<T> {
  if (deadline === undefined) return complete(query);
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw automaticTimeout();
  const result = await complete(query.abortSignal(AbortSignal.timeout(remaining)));
  if (Date.now() >= deadline) throw automaticTimeout();
  return result;
}

/** Saves a send's outcome, retrying the database write only; the SMS itself is never sent again here. */
async function record(db: SupabaseClient, id: string, fields: Record<string, unknown>, deadline?: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (deadline !== undefined && Date.now() >= deadline) return false;
    const {error} = await request(db.from("sms_messages").update(fields).eq("id", id), query => query, deadline);
    if (!error) return true;
    await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
  }
  // Left as "sending": it is never retried automatically and shows as unconfirmed.
  console.error(`[sms] Could not save the outcome of SMS ${id} (${String(fields.status)}); it stays "sending" and needs checking in mNotify.`);
  return false;
}

/** The mNotify key and address. The address can be pointed elsewhere for testing. */
export function provider() {
  const key = process.env.MNOTIFY_API_KEY;
  return key ? {key, base: (process.env.MNOTIFY_BASE_URL || "https://api.mnotify.com/api").replace(/\/$/, "")} : null;
}

/** Checks the signed-in user may send SMS for this business, as its staff or as its clinic's staff. */
export async function authorize(request: Request, businessId: string): Promise<Access> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new SmsError("SMS server setup is incomplete.", 503);
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new SmsError("Sign in to continue.", 401);
  const options = {auth: {persistSession: false, autoRefreshToken: false}};
  const {data: {user}, error} = await createClient(url, anon, options).auth.getUser(token);
  if (error?.name === "AuthRetryableFetchError") throw new SmsError("The server could not be reached. Check your connection and try again.", 503);
  if (error || !user) throw new SmsError("Your session has expired. Sign in again.", 401);
  const db = createClient(url, secret, options);
  // The business's product decides whose contacts are used: patients for a clinic, leads and sales otherwise.
  const business = await db.from("businesses").select("module").eq("id", businessId).maybeSingle();
  if (business.error) throw new SmsError("Could not verify access to this business.", 503);
  if (!business.data) throw new SmsError("Business not found.", 404);
  if (business.data.module !== "hms") {
    const member = await db.from("business_members").select("role").eq("user_id", user.id).eq("business_id", businessId).maybeSingle();
    if (member.error) throw new SmsError("Could not verify access to this business.", 503);
    if (member.data) return {db, userId: user.id, product: "business", admin: member.data.role === "client_admin"};
    throw new SmsError("You do not have access to SMS for this business.", 403);
  }
  // Clinic staff (one clinic per user): doctors do not send SMS.
  const clinic = await db.from("hms_members").select("role,hms_workspaces!inner(business_id)").eq("user_id", user.id).eq("active", true).maybeSingle();
  if (clinic.error) throw new SmsError("Could not verify access to this clinic.", 503);
  const workspace = clinic.data?.hms_workspaces as unknown as {business_id: string | null} | null;
  if (clinic.data && workspace?.business_id === businessId && clinic.data.role !== "doctor") return {db, userId: user.id, product: "clinic", admin: clinic.data.role === "admin"};
  throw new SmsError("You do not have access to SMS for this business.", 403);
}

export async function businessInfo(db: SupabaseClient, businessId: string, deadline?: number) {
  const b = await request(db.from("businesses").select("*").eq("id", businessId), query => query.single(), deadline);
  if (b.error) throw new SmsError("Business not found.", 404);
  const s = await request(db.from("sms_settings").select("sender_id,auto_messages").eq("business_id", businessId), query => query.maybeSingle(), deadline);
  if (s.error) throw new SmsError("SMS database setup is missing. Run supabase/migrations/202612090001_sms.sql.", 503);
  return {
    name: String(b.data.name), timezone: String(b.data.timezone || "Africa/Accra"), contact: (b.data.phone as string | null) ?? "",
    sender: s.data?.sender_id || process.env.MNOTIFY_SENDER_ID || "", auto: !!s.data?.auto_messages,
  };
}

async function clinicState(db: SupabaseClient, businessId: string, deadline?: number) {
  const w = await request(db.from("hms_workspaces").select("state").eq("business_id", businessId), query => query.maybeSingle(), deadline);
  if (w.error || !w.data) throw new SmsError("Clinic records could not be loaded.", 503);
  return w.data.state as ClinicState;
}

/**
 * Everyone who may receive SMS, keyed by phone. Consent is the WhatsApp
 * consent already recorded: for leads and sales the most recently updated
 * record for a phone decides, so a withdrawal wins over an older yes.
 */
export async function audience(db: SupabaseClient, businessId: string, product: Access["product"], deadline?: number): Promise<Map<string, Person>> {
  const people = new Map<string, Person>();
  if (product === "clinic") {
    for (const p of (await clinicState(db, businessId, deadline)).patients) {
      const phone = p.whatsapp === "yes" ? smsPhone(p.whatsappPhone || p.phone) : null;
      if (phone) people.set(phone, {name: p.name, phone});
    }
    return people;
  }
  const latest = new Map<string, {name: string; consent: boolean; at: string}>();
  for (const table of ["leads", "sales"]) {
    // Read every page: Supabase caps a reply at 1,000 rows, and a withdrawal on a later page must count.
    const all: {customer_name: string; phone: string | null; whatsapp_consent: boolean; updated_at: string}[] = [];
    for (let from = 0; ; from += PAGE) {
      const rows = await request(db.from(table).select("customer_name,phone,whatsapp_consent,updated_at").eq("business_id", businessId).neq("phone", "") /* also skips empty phones (null) */.order("id").range(from, from + PAGE - 1), query => query, deadline);
      if (rows.error) throw new SmsError("Could not load contacts.", 503);
      all.push(...rows.data);
      if (rows.data.length < PAGE) break;
    }
    for (const r of all) {
      const phone = smsPhone(r.phone ?? "");
      if (!phone) continue;
      const seen = latest.get(phone);
      if (!seen || r.updated_at > seen.at) latest.set(phone, {name: r.customer_name, consent: !!r.whatsapp_consent, at: r.updated_at});
    }
  }
  for (const [phone, r] of latest) if (r.consent) people.set(phone, {name: r.name, phone});
  return people;
}

/** Records the send first (so a repeat is refused), then calls mNotify and records the outcome. */
export async function send(db: SupabaseClient, input: {businessId: string; kind: "single" | "bulk" | "confirmation" | "reminder"; ref?: string; people: Person[]; body: string; sender: string; userId: string | null; deadline?: number}) {
  const api = provider();
  if (!api) throw new SmsError("SMS is not set up on the server. Add MNOTIFY_API_KEY to the server settings.", 503);
  if (!input.sender) throw new SmsError("Set an SMS sender name first. It must be approved in your mNotify account.", 409);
  const body = input.body.trim();
  if (!body || body.length > SMS_MAX) throw new SmsError(`Write a message of 1 to ${SMS_MAX} characters.`);
  if (!input.people.length) throw new SmsError("No recipients have agreed to receive messages.");
  if (input.people.length > MAX_RECIPIENTS) throw new SmsError(`Send to at most ${MAX_RECIPIENTS} people at a time.`);
  const fields = {business_id: input.businessId, kind: input.kind, ref: input.ref ?? null, recipients: input.people, recipient_count: input.people.length, body, created_by: input.userId};
  let row = await request(db.from("sms_messages").insert(fields).select("id"), query => query.single(), input.deadline);
  if (row.error?.code === "23505" && input.ref) {
    // Already sent or being sent: skip. Only a failed attempt is claimed again, and
    // only by one caller, because the update requires it to still be "failed".
    row = await request(db.from("sms_messages").update({...fields, status: "sending", failure_reason: null, failed_at: null, created_at: new Date().toISOString()})
      .eq("business_id", input.businessId).eq("ref", input.ref).eq("status", "failed")
      // failed_at is empty when it was never handed to mNotify (time limit), so that retries at once.
      .or(`failed_at.is.null,failed_at.lt.${new Date(Date.now() - RETRY_AFTER_MS).toISOString()}`).select("id"), query => query.maybeSingle(), input.deadline) as typeof row;
    if (!row.error && !row.data) return {skipped: true as const};
  }
  if (row.error || !row.data) throw new SmsError("SMS database setup is missing. Run supabase/migrations/202612090001_sms.sql.", 503);
  const timeoutMs = Math.min(SEND_TIMEOUT_MS, input.deadline ? input.deadline - Date.now() - AUTOMATIC_FINALIZATION_MARGIN_MS : SEND_TIMEOUT_MS);
  if (timeoutMs <= 0) {
    const reason = "Automatic SMS processing reached its time limit. Remaining messages will be checked on the next run.";
    await record(db, row.data.id, {status: "failed", failure_reason: reason}, input.deadline);
    throw new SmsError(reason, 503);
  }
  let response: Response;
  try {
    response = await fetch(`${api.base}/sms/quick?key=${encodeURIComponent(api.key)}`, {
      method: "POST", headers: {"Content-Type": "application/json", Accept: "application/json"},
      body: JSON.stringify({recipient: input.people.map(p => p.phone), sender: input.sender, message: body, is_schedule: false, schedule_date: ""}),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    // No reply (for example a timeout): mNotify may still have sent it. Never retried automatically.
    const reason = "No reply from mNotify, so it may or may not have been sent. Check the mNotify dashboard before sending again.";
    await record(db, row.data.id, {status: "unknown", failure_reason: reason}, input.deadline);
    throw new SmsError(reason, 502);
  }
  const result = await response.json().catch(() => null) as {status?: string; message?: string; summary?: {_id?: string; credit_used?: number; total_rejected?: number}} | null;
  if (response.ok && result?.status === "success") {
    await record(db, row.data.id, {status: "sent", provider_id: result.summary?._id ?? null, credit_used: result.summary?.credit_used ?? null}, input.deadline);
    return {skipped: false as const, id: row.data.id, rejected: result.summary?.total_rejected ?? 0, credits: result.summary?.credit_used ?? null};
  }
  if (response.ok) {
    // Accepted but the reply could not be read: treat like no reply.
    const reason = "mNotify's reply could not be read, so it may have been sent. Check the mNotify dashboard before sending again.";
    await record(db, row.data.id, {status: "unknown", failure_reason: reason}, input.deadline);
    throw new SmsError(reason, 502);
  }
  // A clear refusal: nothing was sent, so an automatic message may be retried later.
  const reason = result?.message ? `mNotify: ${result.message}` : `mNotify did not accept the message (${response.status}).`;
  await record(db, row.data.id, {status: "failed", failure_reason: reason, failed_at: new Date().toISOString()}, input.deadline);
  throw new SmsError(reason, 502);
}

type Upcoming = {id: string; name: string; phone: string; when: Date};

async function upcoming(db: SupabaseClient, businessId: string, product: Access["product"], deadline?: number): Promise<Upcoming[]> {
  const now = Date.now(), until = now + 31 * 86400000;
  if (product === "clinic") {
    const s = await clinicState(db, businessId, deadline);
    return s.appointments.filter(a => a.status === "booked").map(a => {
      const p = s.patients.find(x => x.id === a.patientId);
      return {id: a.id, name: p?.name ?? "", phone: p ? (p.whatsappPhone || p.phone) : "", when: new Date(a.start)};
    }).filter(a => a.when.getTime() > now && a.when.getTime() < until);
  }
  const rows = await request(db.from("appointments").select("id,customer_name,phone,date_time,status").eq("business_id", businessId)
    .in("status", ["requested", "confirmed"]).gt("date_time", new Date(now).toISOString()).lt("date_time", new Date(until).toISOString()), query => query, deadline);
  if (rows.error) throw new SmsError("Could not load appointments.", 503);
  return rows.data.map(a => ({id: a.id, name: a.customer_name, phone: a.phone, when: new Date(a.date_time)}));
}

/**
 * Sends what is due and was not sent yet: a confirmation for each upcoming
 * appointment (again if it was moved), and a reminder for tomorrow's. Safe to
 * run any number of times. Only for people who agreed to messages.
 */
export async function automatic(db: SupabaseClient, businessId: string, product: Access["product"], userId: string | null, force = false) {
  const deadline = Date.now() + AUTOMATIC_TIMEOUT_MS;
  const info = await businessInfo(db, businessId, deadline);
  if (!info.auto && !force) return {sent: 0, skipped: 0, failed: 0, off: true};
  const people = await audience(db, businessId, product, deadline), tomorrow = dayIn(new Date(Date.now() + 86400000), info.timezone);
  let sent = 0, skipped = 0, failed = 0;
  for (const a of await upcoming(db, businessId, product, deadline)) {
    if (Date.now() >= deadline) throw automaticTimeout();
    const phone = smsPhone(a.phone), person = phone ? people.get(phone) : undefined;
    if (!person) continue;
    const booking = {name: a.name || person.name, when: a.when, business: info.name, timezone: info.timezone, contact: info.contact};
    const due: [("confirmation" | "reminder"), string, string][] = [["confirmation", `confirm:${a.id}:${a.when.toISOString()}`, confirmationText(booking)]];
    if (dayIn(a.when, info.timezone) === tomorrow) due.push(["reminder", `remind:${a.id}:${tomorrow}`, reminderText(booking)]);
    for (const [kind, ref, body] of due) {
      if (deadline - Date.now() <= AUTOMATIC_FINALIZATION_MARGIN_MS) throw automaticTimeout();
      try { if ((await send(db, {businessId, kind, ref, people: [person], body, sender: info.sender, userId, deadline})).skipped) skipped++; else sent++; }
      catch (cause) { failed++; if (cause instanceof SmsError && [503, 409].includes(cause.status)) throw cause; }
    }
  }
  return {sent, skipped, failed, off: false};
}
