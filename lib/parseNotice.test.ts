import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eventsToIcs } from "./ics";
import { parseNotice } from "./parseNotice";

describe("parseNotice", () => {
  it("parses a dated water outage with time range", () => {
    const text = `Water Outage Notice
Area: Ward 4

Date: 15 March 2025
Time: 08:00 - 14:00

Please store water.`;
    const events = parseNotice(text, new Date("2025-01-10T12:00:00"));
    assert.equal(events.length, 1);
    assert.match(events[0].summary, /Water Outage/i);
    assert.equal(events[0].allDay, false);
    assert.equal(events[0].start.getFullYear(), 2025);
    assert.equal(events[0].start.getMonth(), 2);
    assert.equal(events[0].start.getDate(), 15);
    assert.equal(events[0].start.getHours(), 8);
    assert.equal(events[0].end.getHours(), 14);
  });

  it("parses a single-line pasted notice with previewable times", () => {
    const text = "Water Outage Ward 4, 15 March 2025, 08:00-16:00";
    const events = parseNotice(text, new Date("2025-01-10T12:00:00"));
    assert.equal(events.length, 1);
    assert.equal(events[0].summary, "Water Outage Ward 4");
    assert.equal(events[0].allDay, false);
    assert.equal(events[0].start.getFullYear(), 2025);
    assert.equal(events[0].start.getMonth(), 2);
    assert.equal(events[0].start.getDate(), 15);
    assert.equal(events[0].start.getHours(), 8);
    assert.equal(events[0].start.getMinutes(), 0);
    assert.equal(events[0].end.getHours(), 16);
    assert.equal(events[0].end.getMinutes(), 0);

    const ics = eventsToIcs(events, new Date("2025-01-01T00:00:00Z"));
    assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /DTSTART:20250315T080000/);
    assert.match(ics, /DTEND:20250315T160000/);
    assert.match(ics, /SUMMARY:Water Outage Ward 4/);
    assert.match(ics, /END:VCALENDAR\r\n$/);
  });

  it("falls back to all-day tomorrow when no date is present", () => {
    const now = new Date("2025-06-01T10:00:00");
    const events = parseNotice("Club AGM — details TBA", now);
    assert.equal(events.length, 1);
    assert.equal(events[0].allDay, true);
    assert.equal(events[0].start.getDate(), 2);
  });

  it("parses load-shedding style day with multiple slots", () => {
    const text = `Load shedding Stage 4
Monday 10 February 2025: 06:00-08:30 and 14:00-16:30`;
    const events = parseNotice(text, new Date("2025-01-01"));
    assert.equal(events.length, 2);
    assert.equal(events[0].start.getHours(), 6);
    assert.equal(events[1].start.getHours(), 14);
  });
});

describe("eventsToIcs", () => {
  it("emits a valid VCALENDAR for pasted notice text", () => {
    const events = parseNotice(
      `School sports day\n12 April 2025\n09:00 - 13:00`,
      new Date("2025-01-01")
    );
    const ics = eventsToIcs(events, new Date("2025-01-01T00:00:00Z"));
    assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /VERSION:2\.0/);
    assert.match(ics, /BEGIN:VEVENT/);
    assert.match(ics, /DTSTART:20250412T090000/);
    assert.match(ics, /DTEND:20250412T130000/);
    assert.match(ics, /SUMMARY:School sports day/);
    assert.match(ics, /END:VCALENDAR\r\n$/);
  });
});
