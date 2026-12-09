import {backend} from "./backend";

export type SmsHistory = {id: string; kind: "single" | "bulk" | "confirmation" | "reminder"; recipient: {name: string; phone: string} | null; recipient_count: number; body: string; status: "sending" | "sent" | "failed" | "unknown"; credit_used: number | null; failure_reason: string | null; created_at: string};
export type SmsStatus = {configured: boolean; sender: string; autoMessages: boolean; admin: boolean; history: SmsHistory[]};
export type AutoResult = {sent: number; skipped: number; failed: number; off: boolean};

/** Calls /api/sms as the signed-in user. */
export async function requestSms<T>(businessId: string, body?: Record<string, unknown>): Promise<T> {
  if (!backend) throw new Error("Authentication is not connected.");
  const {data: {session}} = await backend.auth.getSession();
  if (!session) throw new Error("Sign in again to send messages.");
  const response = await fetch(body ? "/api/sms" : `/api/sms?business=${encodeURIComponent(businessId)}`, {
    method: body ? "POST" : "GET",
    headers: {Authorization: `Bearer ${session.access_token}`, ...(body ? {"Content-Type": "application/json"} : {})},
    ...(body ? {body: JSON.stringify({businessId, ...body})} : {}),
  });
  const result = await response.json().catch(() => ({error: "The SMS service returned an unexpected reply."}));
  if (!response.ok) throw new Error(result.error ?? "SMS request failed.");
  return result as T;
}

/**
 * Sends any appointment confirmations and next-day reminders that are due.
 * Called when staff open the app; the server makes repeats harmless. Errors
 * are ignored here: staff see them on the Messages page.
 */
export function runAutomaticSms(businessId: string) {
  return requestSms<AutoResult>(businessId, {action: "automatic"}).catch(() => null);
}
