// Pure time-zone logic: parsing the "Places" setting and working out each
// place's wall-clock time, offset and day relative to the TV's local time.

export interface Place {
  label: string;
  zone: string;
  /** False when the zone isn't one Intl knows. */
  valid: boolean;
}

export const DEFAULT_ZONES = "London = Europe/London\nNew York = America/New_York\nTokyo = Asia/Tokyo";
export const MAX_PLACES = 6;

const validCache = new Map<string, boolean>();

/** True if Intl accepts zone as a time zone. */
export function isValidZone(zone: string): boolean {
  let ok = validCache.get(zone);
  if (ok === undefined) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: zone });
      ok = zone.length > 0;
    } catch {
      ok = false;
    }
    validCache.set(zone, ok);
  }
  return ok;
}

/** The label for a bare "Area/City" line: "America/New_York" → "New York". */
export function labelFromZone(zone: string): string {
  const city = zone.split("/").pop() ?? zone;
  return city.replace(/_/g, " ").trim() || zone;
}

/**
 * Parse one place per line, "Label = Area/City" or just "Area/City".
 * Blank lines and lines starting with # are skipped; at most max places.
 */
export function parsePlaces(text: string | undefined | null, max = MAX_PLACES): Place[] {
  const out: Place[] = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.lastIndexOf("=");
    let label: string;
    let zone: string;
    if (eq >= 0) {
      label = line.slice(0, eq).trim();
      zone = line.slice(eq + 1).trim();
    } else {
      label = "";
      zone = line;
    }
    zone = zone.replace(/\s+/g, "_");
    if (!label) label = labelFromZone(zone);
    out.push({ label, zone, valid: isValidZone(zone) });
    if (out.length >= max) break;
  }
  return out;
}

export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string | undefined): Intl.DateTimeFormat {
  const key = zone ?? "";
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    fmtCache.set(key, f);
  }
  return f;
}

/** Wall-clock time at the instant date in zone (undefined: the TV's zone). */
export function wallTime(date: Date, zone?: string): WallTime {
  const p: Record<string, number> = {};
  for (const part of formatter(zone).formatToParts(date)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return {
    year: p.year,
    month: p.month,
    day: p.day,
    hour: p.hour % 24,
    minute: p.minute,
    second: p.second,
  };
}

function asUTC(w: WallTime): number {
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
}

/** Minutes zone is ahead of UTC at date. */
export function utcOffsetMinutes(date: Date, zone?: string): number {
  const instant = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUTC(wallTime(new Date(instant), zone)) - instant) / 60000);
}

export interface Relative {
  wall: WallTime;
  /** Minutes the place is ahead of the TV (negative: behind). */
  offsetMinutes: number;
  /** Calendar days ahead of the TV's date: -1 yesterday, 0 today, 1 tomorrow. */
  dayDiff: number;
  night: boolean;
}

/** Where a place stands relative to the TV's local time (localZone) at date. */
export function relative(date: Date, zone: string, localZone?: string): Relative {
  const wall = wallTime(date, zone);
  const local = wallTime(date, localZone);
  const offsetMinutes = utcOffsetMinutes(date, zone) - utcOffsetMinutes(date, localZone);
  const dayDiff = Math.round(
    (Date.UTC(wall.year, wall.month - 1, wall.day) - Date.UTC(local.year, local.month - 1, local.day)) / 86400000,
  );
  return { wall, offsetMinutes, dayDiff, night: wall.hour < 7 || wall.hour >= 19 };
}

const MINUS = "\u2212";

/** "+9 h", "−2 h", "+5:30 h", "−3:30 h". */
export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? MINUS : "+";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m ? `${sign}${h}:${String(m).padStart(2, "0")} h` : `${sign}${h} h`;
}

/** The small line under the time: "Tomorrow · +9 h", "Today · −2 h", "Same time". */
export function describe(rel: Pick<Relative, "offsetMinutes" | "dayDiff">): string {
  if (rel.offsetMinutes === 0) return "Same time";
  const day = rel.dayDiff > 0 ? "Tomorrow" : rel.dayDiff < 0 ? "Yesterday" : "Today";
  return `${day} · ${formatOffset(rel.offsetMinutes)}`;
}

export interface TimeText {
  /** "09:05", "9:05", "21:05:07". */
  time: string;
  /** "AM"/"PM" in 12-hour mode, else "". */
  period: string;
}

export function formatTime(w: WallTime, format24h: boolean, showSeconds: boolean): TimeText {
  const mm = String(w.minute).padStart(2, "0");
  const ss = showSeconds ? `:${String(w.second).padStart(2, "0")}` : "";
  if (format24h) return { time: `${String(w.hour).padStart(2, "0")}:${mm}${ss}`, period: "" };
  const h12 = w.hour % 12 || 12;
  return { time: `${h12}:${mm}${ss}`, period: w.hour < 12 ? "AM" : "PM" };
}

/**
 * Columns for n entries in a box of width × height, picking the layout
 * that gives each entry the most room for its text (entries are wider than
 * tall, roughly 1.6:1).
 */
export function chooseColumns(n: number, width: number, height: number): number {
  if (n <= 1 || !(width > 0) || !(height > 0)) return Math.max(1, n);
  let best = 1;
  let bestScore = -1;
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c);
    const score = Math.min(width / c / 1.6, height / rows);
    if (score > bestScore + 0.01) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}
