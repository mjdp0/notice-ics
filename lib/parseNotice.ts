export type ParsedEvent = {
  summary: string;
  description: string;
  start: Date;
  end: Date;
  allDay: boolean;
};

const MONTHS: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTimeToken(raw: string): { h: number; m: number } | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "");
  let m = s.match(/^(\d{1,2})[:h.](\d{2})\s*(am|pm)?$/i);
  if (m) {
    let h = Number(m[1]);
    const min = Number(m[2]);
    const ap = m[3]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (h > 23 || min > 59) return null;
    return { h, m: min };
  }
  m = s.match(/^(\d{1,2})\s*(am|pm)$/i);
  if (m) {
    let h = Number(m[1]);
    const ap = m[2].toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    if (h > 23) return null;
    return { h, m: 0 };
  }
  return null;
}

function parseDateParts(
  day: number,
  month: number,
  year: number | null,
  now: Date
): Date | null {
  if (day < 1 || day > 31 || month < 0 || month > 11) return null;
  let y = year;
  if (y == null) {
    y = now.getFullYear();
    const candidate = new Date(y, month, day);
    // If more than ~60 days in the past, roll to next year
    const past = (now.getTime() - candidate.getTime()) / (1000 * 60 * 60 * 24);
    if (past > 60) y += 1;
  } else if (y < 100) {
    y += 2000;
  }
  const d = new Date(y, month, day);
  if (d.getMonth() !== month || d.getDate() !== day) return null;
  return d;
}

type DateHit = { index: number; date: Date; raw: string };

const MONTH_ALT =
  "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";

function findDates(text: string, now: Date): DateHit[] {
  const hits: DateHit[] = [];
  const patterns: Array<{
    re: RegExp;
    pick: (m: RegExpExecArray) => Date | null;
  }> = [
    {
      // 15 March 2025 / 15 Mar / 15th March 2025
      re: new RegExp(
        String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTH_ALT})(?:\s+(\d{4}|\d{2}))?\b`,
        "gi"
      ),
      pick: (m) => {
        const month = MONTHS[m[2].toLowerCase()];
        if (month == null) return null;
        return parseDateParts(Number(m[1]), month, m[3] ? Number(m[3]) : null, now);
      },
    },
    {
      // March 15, 2025 / March 15 — (?!\d) avoids treating "February 2025" as day 20
      re: new RegExp(
        String.raw`\b(${MONTH_ALT})\s+(\d{1,2})(?:st|nd|rd|th)?(?!\d)(?:,?\s+(\d{4}|\d{2}))?\b`,
        "gi"
      ),
      pick: (m) => {
        const month = MONTHS[m[1].toLowerCase()];
        if (month == null) return null;
        return parseDateParts(Number(m[2]), month, m[3] ? Number(m[3]) : null, now);
      },
    },
    {
      // 15/03/2025 or 15-03-2025 or 15.03.2025
      re: /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})\b/g,
      pick: (m) => {
        const a = Number(m[1]);
        const b = Number(m[2]);
        const y = Number(m[3]);
        // Prefer D/M/Y (common in municipal notices); if month>12 swap
        if (b >= 1 && b <= 12) return parseDateParts(a, b - 1, y, now);
        if (a >= 1 && a <= 12) return parseDateParts(b, a - 1, y, now);
        return null;
      },
    },
    {
      // ISO 2025-03-15
      re: /\b(\d{4})-(\d{2})-(\d{2})\b/g,
      pick: (m) =>
        parseDateParts(Number(m[3]), Number(m[2]) - 1, Number(m[1]), now),
    },
  ];

  for (const { re, pick } of patterns) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const date = pick(m);
      if (!date) continue;
      hits.push({ index: m.index, date, raw: m[0] });
    }
  }

  hits.sort((a, b) => a.index - b.index);
  // Deduplicate overlapping hits (same day near same index)
  const out: DateHit[] = [];
  for (const h of hits) {
    const dup = out.find(
      (o) =>
        Math.abs(o.index - h.index) < 8 &&
        o.date.toDateString() === h.date.toDateString()
    );
    if (!dup) out.push(h);
  }
  return out;
}

type TimeRange = { startH: number; startM: number; endH: number; endM: number };

function findTimeRangesNear(text: string, from: number, to: number): TimeRange[] {
  const slice = text.slice(from, to);
  const ranges: TimeRange[] = [];
  const re =
    /(\d{1,2}(?::\d{2}|h\d{2}|\.\d{2})?\s*(?:am|pm)?)\s*(?:–|-|to|until|till|—)\s*(\d{1,2}(?::\d{2}|h\d{2}|\.\d{2})?\s*(?:am|pm)?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(slice)) !== null) {
    const a = parseTimeToken(m[1]);
    const b = parseTimeToken(m[2]);
    if (!a || !b) continue;
    ranges.push({ startH: a.h, startM: a.m, endH: b.h, endM: b.m });
  }
  if (ranges.length) return ranges;

  // Single time → 1 hour default
  const single =
    /\b(\d{1,2}(?::\d{2}|h\d{2}|\.\d{2})\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))\b/gi;
  const first = single.exec(slice);
  if (first) {
    const t = parseTimeToken(first[1]);
    if (t) {
      ranges.push({
        startH: t.h,
        startM: t.m,
        endH: Math.min(23, t.h + 1),
        endM: t.m,
      });
    }
  }
  return ranges;
}

function firstTitleLine(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (/^https?:\/\//i.test(t)) continue;
    return t.slice(0, 120);
  }
  return "Notice";
}

function summaryFrom(text: string, dates: DateHit[]): string {
  if (dates.length > 0 && dates[0].index > 0) {
    const before = text
      .slice(0, dates[0].index)
      .replace(/[,;:\-\u2013\u2014\s]+$/u, "")
      .trim();
    if (before) return before.slice(0, 120);
  }
  return firstTitleLine(text);
}

function atLocal(
  base: Date,
  h: number,
  m: number
): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
}

/**
 * Best-effort: turn free-form notice text into one or more calendar events.
 * Always returns at least one event when text is non-empty (all-day tomorrow
 * fallback if no date is found), so paste → .ics always works.
 */
export function parseNotice(
  text: string,
  now: Date = new Date()
): ParsedEvent[] {
  const cleaned = text.replace(/\u00a0/g, " ").trim();
  if (!cleaned) return [];

  const dates = findDates(cleaned, now);
  const summary = summaryFrom(cleaned, dates);
  const events: ParsedEvent[] = [];

  if (dates.length === 0) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    events.push({
      summary,
      description: cleaned,
      start,
      end,
      allDay: true,
    });
    return events;
  }

  for (let i = 0; i < dates.length; i++) {
    const hit = dates[i];
    const nextIndex = i + 1 < dates.length ? dates[i + 1].index : cleaned.length;
    // Look a bit before the date too (labels like "Date: ... Time: ...")
    const windowStart = Math.max(0, hit.index - 40);
    const ranges = findTimeRangesNear(cleaned, windowStart, nextIndex);

    if (ranges.length === 0) {
      const start = new Date(
        hit.date.getFullYear(),
        hit.date.getMonth(),
        hit.date.getDate()
      );
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      events.push({
        summary,
        description: cleaned,
        start,
        end,
        allDay: true,
      });
      continue;
    }

    for (const r of ranges) {
      let start = atLocal(hit.date, r.startH, r.startM);
      let end = atLocal(hit.date, r.endH, r.endM);
      if (end <= start) {
        end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
      }
      events.push({
        summary,
        description: cleaned,
        start,
        end,
        allDay: false,
      });
    }
  }

  return events;
}

export function slugifyFilename(summary: string): string {
  const base = summary
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return (base || "notice") + ".ics";
}

export { pad };
