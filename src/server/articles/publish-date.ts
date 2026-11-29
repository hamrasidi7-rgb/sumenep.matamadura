// The publication date chosen by the Admin: in the past (backdate), now, or in
// the future (scheduled). Pure rules, shared by the service and the unit tests.
//
//   - publishedAt <= now → live immediately, with that date;
//   - publishedAt >  now → scheduled (status PUBLISHED, hidden until then);
//   - outside 2000-01-01 … now + 5 years → refused (almost always a typo, e.g. 0226).

export const EARLIEST_PUBLISH_AT = new Date("2000-01-01T00:00:00.000Z");
export const MAX_SCHEDULE_AHEAD_MS = 5 * 366 * 24 * 3600_000;

/** Why `publishAt` cannot be used as the publication date, or null when it can. */
export function publishDateProblem(publishAt: Date, now: Date = new Date()): string | null {
  const time = publishAt.getTime();
  if (Number.isNaN(time)) return "Tanggal terbit tidak valid.";
  if (time < EARLIEST_PUBLISH_AT.getTime()) return "Tanggal terbit paling awal 1 Januari 2000.";
  if (time > now.getTime() + MAX_SCHEDULE_AHEAD_MS) return "Tanggal terbit paling jauh 5 tahun ke depan.";
  return null;
}
