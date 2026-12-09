import { describe, expect, it } from "vitest";
import { daysUntil, DEFAULT_PREP_CONFIG, formatAnnouncement, formatGroupStatus, needsNudge, PREP_TOPICS, prepActions } from "./prep";

describe("daysUntil", () => {
  it("counts whole local days to the meeting", () => {
    expect(daysUntil("2026-12-09", "2026-12-24")).toBe(15);
    expect(daysUntil("2026-12-24", "2026-12-24")).toBe(0);
    expect(daysUntil("2026-12-25", "2026-12-24")).toBe(-1);
  });
});

describe("prepActions", () => {
  it("announces once, in the daytime, before the meeting", () => {
    expect(prepActions({ daysLeft: 15, localHour: 10, announced: false })).toEqual(["announce"]);
    expect(prepActions({ daysLeft: 15, localHour: 3, announced: false })).toEqual([]);
    expect(prepActions({ daysLeft: 15, localHour: 10, announced: true })).toEqual([]);
    expect(prepActions({ daysLeft: 0, localHour: 10, announced: false })).toEqual([]);
  });
  it("nudges privately and posts group status on fixed evenings only", () => {
    expect(prepActions({ daysLeft: 12, localHour: 19, announced: true })).toEqual(["dm_nudge"]);
    expect(prepActions({ daysLeft: 12, localHour: 20, announced: true })).toEqual([]);
    expect(prepActions({ daysLeft: 7, localHour: 20, announced: true })).toEqual(["group_status"]);
    expect(prepActions({ daysLeft: 11, localHour: 19, announced: true })).toEqual([]);
    expect(prepActions({ daysLeft: 0, localHour: 17, announced: true })).toEqual(["meeting_day"]);
    expect(prepActions({ daysLeft: -1, localHour: 17, announced: true })).toEqual([]);
  });
});

describe("needsNudge", () => {
  const now = new Date("2026-12-12T18:00:00Z");
  it("skips people who are done or talked recently", () => {
    expect(needsNudge({ done: [...PREP_TOPICS], lastUpdate: null }, now)).toBe(false);
    expect(needsNudge({ done: [], lastUpdate: new Date("2026-12-12T08:00:00Z") }, now)).toBe(false);
    expect(needsNudge({ done: [], lastUpdate: new Date("2026-12-11T08:00:00Z") }, now)).toBe(true);
    expect(needsNudge({ done: ["look_back"], lastUpdate: null }, now)).toBe(true);
  });
});

describe("messages", () => {
  it("links to the private chat and shows topic counts, never content", () => {
    expect(formatAnnouncement(DEFAULT_PREP_CONFIG, "dodo_bot")).toContain("https://t.me/dodo_bot?start=chuanbi");
    expect(formatAnnouncement(DEFAULT_PREP_CONFIG, "dodo_bot")).toContain("23/12");
    const status = formatGroupStatus(DEFAULT_PREP_CONFIG, 7, [
      { personId: 1, name: "Bố", telegramUserId: "1", done: ["look_back", "energy"], started: ["own_1"], lastUpdate: null },
      { personId: 2, name: "Mẹ", telegramUserId: "2", done: [], started: [], lastUpdate: null },
    ], "dodo_bot");
    expect(status).toContain("Bố: 2/7 phần");
    expect(status).toContain("Mẹ: chưa bắt đầu");
  });
});
