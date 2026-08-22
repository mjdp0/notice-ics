import type { ParsedEvent } from "./parseNotice";
import { pad } from "./parseNotice";

function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let remaining = line;
  parts.push(remaining.slice(0, 75));
  remaining = remaining.slice(75);
  while (remaining.length > 0) {
    parts.push(" " + remaining.slice(0, 74));
    remaining = remaining.slice(74);
  }
  return parts.join("\r\n");
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatUtcStamp(d: Date): string {
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    "T" +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    "Z"
  );
}

function formatLocalDate(d: Date): string {
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
}

function formatLocalDateTime(d: Date): string {
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    "T" +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

function uidFor(event: ParsedEvent, index: number): string {
  const key =
    formatUtcStamp(event.start) +
    "-" +
    index +
    "-" +
    Math.abs(hashString(event.summary + event.description)).toString(36);
  return `${key}@notice-ics`;
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return h;
}

/** Build a valid VCALENDAR body (CRLF line endings). */
export function eventsToIcs(events: ParsedEvent[], now: Date = new Date()): string {
  if (!events.length) {
    throw new Error("No events to export");
  }

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//notice-ics//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:notice-ics",
  ];

  const stamp = formatUtcStamp(now);

  events.forEach((event, index) => {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${uidFor(event, index)}`);
    lines.push(`DTSTAMP:${stamp}`);
    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatLocalDate(event.start)}`);
      lines.push(`DTEND;VALUE=DATE:${formatLocalDate(event.end)}`);
    } else {
      lines.push(`DTSTART:${formatLocalDateTime(event.start)}`);
      lines.push(`DTEND:${formatLocalDateTime(event.end)}`);
    }
    lines.push(foldLine(`SUMMARY:${escapeText(event.summary)}`));
    lines.push(foldLine(`DESCRIPTION:${escapeText(event.description)}`));
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
