import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe as group, expect, it } from "vitest";
import {
  chooseColumns,
  describe,
  formatOffset,
  formatTime,
  labelFromZone,
  parsePlaces,
  relative,
  utcOffsetMinutes,
  wallTime,
} from "../src/zones";

const fixture = readFileSync(resolve(__dirname, "fixtures/places.txt"), "utf8");

group("parsePlaces", () => {
  it("reads labels, bare zones, comments and blanks, and caps at 6", () => {
    const places = parsePlaces(fixture);
    expect(places.map((p) => [p.label, p.zone, p.valid])).toEqual([
      ["Home", "Africa/Johannesburg", true],
      ["Mum", "Europe/London", true],
      ["New York", "America/New_York", true],
      ["India", "Asia/Kolkata", true],
      ["Office", "Mars/Olympus_Mons", false],
      ["Ho Chi Minh", "Asia/Ho_Chi_Minh", true],
    ]);
  });
  it("handles empty input and missing zone", () => {
    expect(parsePlaces("")).toEqual([]);
    expect(parsePlaces(undefined)).toEqual([]);
    expect(parsePlaces("Nowhere =")).toEqual([{ label: "Nowhere", zone: "", valid: false }]);
  });
  it("labels bare zones from the city part", () => {
    expect(labelFromZone("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(labelFromZone("UTC")).toBe("UTC");
    expect(parsePlaces("UTC")[0]).toEqual({ label: "UTC", zone: "UTC", valid: true });
  });
});

group("offsets", () => {
  it("follows DST changes on each side", () => {
    // US clocks change on 8 March 2026, UK on 29 March: a 4-hour gap between.
    const ny = (iso: string) => relative(new Date(iso), "America/New_York", "Europe/London").offsetMinutes;
    expect(ny("2026-03-01T12:00:00Z")).toBe(-300);
    expect(ny("2026-03-15T12:00:00Z")).toBe(-240);
    expect(ny("2026-04-05T12:00:00Z")).toBe(-300);
    // Exactly at the US change (02:00 EST → 03:00 EDT = 07:00Z).
    expect(utcOffsetMinutes(new Date("2026-03-08T06:59:59Z"), "America/New_York")).toBe(-300);
    expect(utcOffsetMinutes(new Date("2026-03-08T07:00:00Z"), "America/New_York")).toBe(-240);
  });
  it("handles half-hour and 45-minute zones", () => {
    const jan = new Date("2026-01-15T12:00:00Z");
    const jul = new Date("2026-07-15T12:00:00Z");
    expect(relative(jan, "Asia/Kolkata", "Europe/London").offsetMinutes).toBe(330);
    expect(relative(jul, "Asia/Kolkata", "Europe/London").offsetMinutes).toBe(270);
    expect(relative(jan, "Asia/Kathmandu", "UTC").offsetMinutes).toBe(345);
    expect(relative(jan, "Asia/Kolkata", "Asia/Kolkata").offsetMinutes).toBe(0);
    expect(wallTime(jan, "Asia/Kolkata")).toMatchObject({ hour: 17, minute: 30 });
  });
});

group("day difference", () => {
  it("tomorrow, today and yesterday", () => {
    const d = new Date("2026-06-15T20:00:00Z"); // London 21:00, Tokyo 05:00 on the 16th
    expect(relative(d, "Asia/Tokyo", "Europe/London")).toMatchObject({ dayDiff: 1, offsetMinutes: 480 });
    expect(relative(d, "America/Los_Angeles", "Asia/Tokyo")).toMatchObject({ dayDiff: -1, offsetMinutes: -960 });
    expect(relative(d, "America/New_York", "Europe/London")).toMatchObject({ dayDiff: 0, offsetMinutes: -300 });
  });
  it("across a month and year boundary", () => {
    const d = new Date("2026-12-31T22:30:00Z"); // Sydney: 1 Jan 2027 09:30 (AEDT)
    expect(relative(d, "Australia/Sydney", "UTC")).toMatchObject({ dayDiff: 1, offsetMinutes: 660 });
    expect(relative(d, "UTC", "Australia/Sydney")).toMatchObject({ dayDiff: -1, offsetMinutes: -660 });
  });
  it("marks night outside 07:00–19:00", () => {
    const d = new Date("2026-06-15T20:00:00Z");
    expect(relative(d, "Asia/Tokyo", "UTC").night).toBe(true); // 05:00
    expect(relative(d, "America/New_York", "UTC").night).toBe(false); // 16:00
    expect(relative(new Date("2026-06-15T19:00:00Z"), "UTC").night).toBe(true);
    expect(relative(new Date("2026-06-15T07:00:00Z"), "UTC").night).toBe(false);
  });
});

group("text", () => {
  it("formats offsets and lines", () => {
    expect(formatOffset(540)).toBe("+9 h");
    expect(formatOffset(-120)).toBe("\u22122 h");
    expect(formatOffset(330)).toBe("+5:30 h");
    expect(formatOffset(-210)).toBe("\u22123:30 h");
    expect(describe({ offsetMinutes: 540, dayDiff: 1 })).toBe("Tomorrow · +9 h");
    expect(describe({ offsetMinutes: -120, dayDiff: -1 })).toBe("Yesterday · \u22122 h");
    expect(describe({ offsetMinutes: 60, dayDiff: 0 })).toBe("Today · +1 h");
    expect(describe({ offsetMinutes: 0, dayDiff: 0 })).toBe("Same time");
  });
  it("formats 24 and 12 hour times", () => {
    const w = { year: 2026, month: 1, day: 1, hour: 0, minute: 5, second: 7 };
    expect(formatTime(w, true, false)).toEqual({ time: "00:05", period: "" });
    expect(formatTime(w, true, true)).toEqual({ time: "00:05:07", period: "" });
    expect(formatTime(w, false, false)).toEqual({ time: "12:05", period: "AM" });
    expect(formatTime({ ...w, hour: 13 }, false, true)).toEqual({ time: "1:05:07", period: "PM" });
  });
  it("chooses a row when wide and a grid when narrow", () => {
    expect(chooseColumns(3, 600, 130)).toBe(3);
    expect(chooseColumns(6, 290, 280)).toBe(2);
    expect(chooseColumns(4, 290, 280)).toBe(2);
    expect(chooseColumns(1, 100, 100)).toBe(1);
  });
});
