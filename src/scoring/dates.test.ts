import { describe, expect, it } from "vitest";
import { inQuarterHourWindow, localClock, nearestQuarterHour } from "./dates";

describe("localClock", () => {
  it("reads the wall clock in the given zone", () => {
    // 2026-12-13 (Sunday) 12:00 UTC is 19:00 in Ho Chi Minh City and 13:00 in Berlin.
    const at = new Date("2026-12-13T12:00:00Z");
    expect(localClock(at, "Asia/Ho_Chi_Minh")).toEqual({ date: "2026-12-13", weekday: 7, minuteOfDay: 19 * 60 });
    expect(localClock(at, "Europe/Berlin")).toEqual({ date: "2026-12-13", weekday: 7, minuteOfDay: 13 * 60 });
  });

  it("rolls the date over past local midnight", () => {
    expect(localClock(new Date("2026-12-13T18:30:00Z"), "Asia/Ho_Chi_Minh").date).toBe("2026-12-14");
  });
});

describe("nearestQuarterHour", () => {
  it("snaps a slightly early or late run onto its slot", () => {
    expect(nearestQuarterHour(new Date("2026-12-13T13:29:57Z")).toISOString()).toBe("2026-12-13T13:30:00.000Z");
    expect(nearestQuarterHour(new Date("2026-12-13T13:30:40Z")).toISOString()).toBe("2026-12-13T13:30:00.000Z");
  });
});

describe("inQuarterHourWindow", () => {
  it("matches only the 15 minutes from the start time", () => {
    expect(inQuarterHourWindow(20 * 60 + 30, 20, 30)).toBe(true);
    expect(inQuarterHourWindow(20 * 60 + 44, 20, 30)).toBe(true);
    expect(inQuarterHourWindow(20 * 60 + 45, 20, 30)).toBe(false);
    expect(inQuarterHourWindow(20 * 60 + 15, 20, 30)).toBe(false);
  });
});
