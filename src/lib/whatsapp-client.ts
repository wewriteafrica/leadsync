import { z } from "zod";
import { backend } from "./backend";

const connectionSchema = z.object({
  phone_number_id: z.string().nullable(),
  display_phone_number: z.string().nullable(),
  status: z.enum(["not_connected", "pending", "connected", "suspended"]),
  connected_at: z.string().nullable(),
});
const responseSchema = z.object({
  connection: connectionSchema.nullable(),
  serverConfigured: z.boolean(),
});
const errorSchema = z.object({ error: z.string() });
export type WhatsAppConnection = z.infer<typeof connectionSchema>;
export type WhatsAppSetupResult = z.infer<typeof responseSchema>;

export async function requestWhatsApp(
  businessId: string,
  method: "GET" | "POST" | "DELETE",
  phoneNumberId?: string,
): Promise<WhatsAppSetupResult> {
  if (!backend) throw new Error("Supabase authentication is not configured.");
  const {
    data: { session },
    error,
  } = await backend.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error("Sign in again to manage this connection.");
  const response = await fetch(
    `/api/whatsapp?business=${encodeURIComponent(businessId)}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      ...(method === "POST"
        ? { body: JSON.stringify({ businessId, phoneNumberId }) }
        : {}),
    },
  );
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error("WhatsApp setup returned an invalid response.");
  }
  if (!response.ok) {
    const parsed = errorSchema.safeParse(body);
    throw new Error(
      parsed.success ? parsed.data.error : "WhatsApp setup request failed.",
    );
  }
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success)
    throw new Error("WhatsApp setup returned an unexpected response.");
  return parsed.data;
}
