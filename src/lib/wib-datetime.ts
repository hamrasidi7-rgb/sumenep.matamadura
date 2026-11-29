// Dates and times in the CMS are typed and shown in WIB (Asia/Jakarta, UTC+7,
// no daylight saving); the database stores UTC (DATETIME(3), every connection
// runs SET time_zone = '+00:00'). The conversion uses an explicit +07:00, so the
// result is the same whatever time zone the editor's browser or the server uses.

const WIB_OFFSET_MS = 7 * 3600_000;
const INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** ISO instant → value of <input type="datetime-local"> in WIB, e.g. "2026-11-28T09:00". */
export function isoToWibInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  return new Date(time + WIB_OFFSET_MS).toISOString().slice(0, 16);
}

/** datetime-local value typed in WIB → ISO instant (UTC), or null when it is not a real date and time. */
export function wibInputToIso(value: string): string | null {
  if (!INPUT_PATTERN.test(value)) return null;
  const date = new Date(`${value}:00+07:00`);
  if (Number.isNaN(date.getTime())) return null;
  // Refuse dates the parser would roll over (e.g. 31 February → 3 March).
  return isoToWibInput(date.toISOString()) === value ? date.toISOString() : null;
}
