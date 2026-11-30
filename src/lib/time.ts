// Date/time fields are read and shown in the business's timezone, not the
// device's, so a booking or arrival means the same moment for every member of
// staff wherever their device clock is set.
const zoneParts = (date: Date, tz?: string) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((x) => [x.type, x.value]),
  ) as Record<string, string>;

/** "YYYY-MM-DDTHH:mm" for a datetime-local input, in the given timezone. */
export function zonedInput(iso?: string, tz?: string) {
  const p = zoneParts(iso ? new Date(iso) : new Date(), tz);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Converts a datetime-local value entered in `tz` to an ISO instant. */
export function zonedIso(value: string, tz?: string) {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return new Date(value).toISOString();
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let t = wall;
  for (let i = 0; i < 2; i++) {
    const p = zoneParts(new Date(t), tz);
    t += wall - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  }
  return new Date(t).toISOString();
}

/** Calendar day "YYYY-MM-DD" of an instant in `tz`. */
export function zonedDay(iso: string | Date, tz?: string) {
  return zonedInput(typeof iso === "string" ? iso : iso.toISOString(), tz).slice(0, 10);
}

export const phoneKey = (v: string) => v.replace(/[^0-9]/g, "");
