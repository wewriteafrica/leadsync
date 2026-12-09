// SMS rules shared by the browser and the server: phone numbers, message length
// and the wording of automatic messages.

/** Ghana numbers to the local 10-digit form mNotify accepts (0241234567). Null if not valid. */
export function smsPhone(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("233")) digits = "0" + digits.slice(3);
  if (/^[2-5]\d{8}$/.test(digits)) digits = "0" + digits;
  return /^0[2-5]\d{8}$/.test(digits) ? digits : null;
}

// Characters that fit the standard SMS alphabet; anything else (emoji, some
// accents) makes every part much shorter.
const gsm = /^[A-Za-z0-9 \r\n@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/;
export const SMS_MAX = 640;

/** How many SMS a message costs per recipient. */
export function smsParts(text: string) {
  const standard = gsm.test(text);
  // Unicode messages are counted in UTF-16 units, so most emoji take two.
  const length = standard ? [...text].reduce((n, c) => n + ("^{}\\[~]|€".includes(c) ? 2 : 1), 0) : text.length;
  const single = standard ? 160 : 70, multi = standard ? 153 : 67;
  return {length, standard, parts: length === 0 ? 0 : length <= single ? 1 : Math.ceil(length / multi)};
}

export type Booking = {name: string; when: Date; business: string; timezone: string; contact?: string};
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
const stamp = (b: Booking, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", {timeZone: b.timezone, ...options}).format(b.when);
const callBack = (b: Booking) => (b.contact?.trim() ? ` To change it, call ${b.contact.trim()}.` : "");

// Kept short (one SMS) and free of clinical details.
export const confirmationText = (b: Booking) =>
  `Hello ${firstName(b.name)}, your appointment at ${b.business} is booked for ${stamp(b, {weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true})}.${callBack(b)}`;
export const reminderText = (b: Booking) =>
  `Reminder: ${firstName(b.name)}, you have an appointment at ${b.business} tomorrow at ${stamp(b, {hour: "numeric", minute: "2-digit", hour12: true})}.${callBack(b)}`;

/** Calendar day (YYYY-MM-DD) of an instant in a timezone. */
export const dayIn = (when: Date, timezone: string) =>
  new Intl.DateTimeFormat("en-CA", {timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit"}).format(when);
