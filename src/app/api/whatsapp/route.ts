import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const businessIdSchema = z.string().uuid();
const connectionInput = z
  .object({
    businessId: businessIdSchema,
    phoneNumberId: z.string().regex(/^\d{1,32}$/),
  })
  .strict();
const graphVersionSchema = z.string().regex(/^v\d+\.\d+$/);
const graphResponseSchema = z
  .object({
    display_phone_number: z.string().optional(),
    error: z.object({ message: z.string().optional() }).optional(),
  })
  .passthrough();

type Settings = { url: string; publicKey: string; secretKey: string };
function settings(): Settings | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && publicKey && secretKey ? { url, publicKey, secretKey } : null;
}
async function authorize(request: Request, businessId: string, write = false) {
  const config = settings();
  if (!config)
    return {
      response: reply(
        {
          error:
            "WhatsApp server setup is incomplete. Configure the Supabase server credentials.",
        },
        503,
      ),
    } as const;
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token)
    return { response: reply({ error: "Sign in to continue." }, 401) } as const;
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const auth = createClient(config.url, config.publicKey, options);
  const {
    data: { user },
    error,
  } = await auth.auth.getUser(token);
  if (error || !user)
    return {
      response: reply(
        { error: "Your session has expired. Sign in again." },
        401,
      ),
    } as const;
  const db = createClient(config.url, config.secretKey, options);
  const member = await db
    .from("business_members")
    .select("role")
    .eq("user_id", user.id)
    .eq("business_id", businessId)
    .maybeSingle();
  if (member.error)
    return {
      response: reply(
        { error: "Could not verify access to this business." },
        503,
      ),
    } as const;
  if (!member.data)
    return {
      response: reply(
        { error: "You do not have access to this business." },
        403,
      ),
    } as const;
  if (write && member.data.role !== "client_admin")
    return {
      response: reply(
        { error: "Only a Client Admin can manage this WhatsApp connection." },
        403,
      ),
    } as const;
  return { db, config } as const;
}
function businessFromRequest(request: Request) {
  const businessId = new URL(request.url).searchParams.get("business");
  return businessId && businessIdSchema.safeParse(businessId).success
    ? businessId
    : null;
}
function graphConfig() {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  return accessToken && version && graphVersionSchema.safeParse(version).success
    ? { accessToken, version }
    : null;
}
const connectionColumns =
  "phone_number_id,display_phone_number,status,connected_at";

export async function GET(request: Request) {
  const businessId = businessFromRequest(request);
  if (!businessId) return reply({ error: "Select a valid business." }, 400);
  const auth = await authorize(request, businessId);
  if ("response" in auth) return auth.response;
  const { data, error } = await auth.db
    .from("whatsapp_connections")
    .select(connectionColumns)
    .eq("business_id", businessId)
    .maybeSingle();
  if (error)
    return reply(
      {
        error:
          "WhatsApp setup database is unavailable. Apply the WhatsApp messaging migration and retry.",
      },
      503,
    );
  const graph = graphConfig();
  return reply({ connection: data, serverConfigured: !!graph });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 4000) return reply({ error: "Request is too large." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: "Invalid request body." }, 400);
  }
  const parsed = connectionInput.safeParse(body);
  if (!parsed.success)
    return reply(
      { error: "Enter a valid business and Meta phone number ID." },
      400,
    );
  const { businessId, phoneNumberId } = parsed.data;
  const auth = await authorize(request, businessId, true);
  if ("response" in auth) return auth.response;
  const graph = graphConfig();
  if (!graph)
    return reply(
      {
        error:
          "Configure the server-only WHATSAPP_ACCESS_TOKEN and WHATSAPP_GRAPH_API_VERSION before connecting.",
      },
      503,
    );
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 10000);
  let metaResponse: Response;
  try {
    metaResponse = await fetch(
      `https://graph.facebook.com/${graph.version}/${phoneNumberId}?fields=display_phone_number`,
      {
        headers: { Authorization: `Bearer ${graph.accessToken}` },
        cache: "no-store",
        signal: controller.signal,
      },
    );
  } catch {
    return reply(
      {
        error:
          "Could not reach Meta to verify this phone number. Check the server connection and try again.",
      },
      502,
    );
  } finally {
    clearTimeout(timeout);
  }
  let metaBody: unknown;
  try {
    metaBody = await metaResponse.json();
  } catch {
    return reply(
      {
        error:
          "Meta returned an invalid response while verifying this phone number.",
      },
      502,
    );
  }
  const meta = graphResponseSchema.safeParse(metaBody);
  if (!metaResponse.ok) {
    const message = meta.success ? meta.data.error?.message : undefined;
    return reply(
      {
        error: message
          ? `Meta could not verify this phone number: ${message}`
          : "Meta could not verify this phone number. Check the ID and access token.",
      },
      502,
    );
  }
  if (!meta.success || !meta.data.display_phone_number)
    return reply(
      { error: "Meta did not return a display phone number for this ID." },
      502,
    );
  const now = new Date().toISOString();
  const { data, error } = await auth.db
    .from("whatsapp_connections")
    .upsert({
      business_id: businessId,
      phone_number_id: phoneNumberId,
      display_phone_number: meta.data.display_phone_number,
      status: "connected",
      connected_at: now,
      updated_at: now,
    })
    .select(connectionColumns)
    .single();
  if (error)
    return reply(
      {
        error:
          "The verified WhatsApp connection could not be saved. Check the WhatsApp migration and database privileges.",
      },
      503,
    );
  return reply({ connection: data, serverConfigured: true });
}

export async function DELETE(request: Request) {
  const businessId = businessFromRequest(request);
  if (!businessId) return reply({ error: "Select a valid business." }, 400);
  const auth = await authorize(request, businessId, true);
  if ("response" in auth) return auth.response;
  const { error } = await auth.db
    .from("whatsapp_connections")
    .delete()
    .eq("business_id", businessId);
  if (error)
    return reply(
      { error: "The WhatsApp connection could not be removed." },
      503,
    );
  return reply({ connection: null, serverConfigured: !!graphConfig() });
}
