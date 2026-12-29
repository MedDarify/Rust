import { beforeEach, describe, expect, it } from "vitest";
import { centsOf, change, initials, moneyText, plural, safePath, share, usd, usdShort } from "./format";
import { named, pageOf, picks, RIGHTS, targetPage, VISITS } from "./names";
import { errorOf, messageOf, otherError, statusOf } from "./problem";
import { addDays, addMonths, age, ago, clock, dayOf, length, minuteInput, minuteOf, minuteOfInput, minuteText, monday, monthName, readDays, setZone, startOf, today, weekdayFull, weekdayName } from "./time";

describe("the clock of the clinics", () => {
  const at = "2026-12-26T14:40:00Z";
  beforeEach(() => setZone("America/Chicago"));
  it("shows times where the clinics are, not where the reader sits", () => {
    expect(clock(at)).toBe("8:40 AM");
    expect(minuteOf(at)).toBe(8 * 60 + 40);
    expect(dayOf("2026-12-26T03:00:00Z")).toBe("2026-12-25");
    expect(clock("2026-07-01T13:00:00Z")).toBe("8:00 AM");
  });
  it("falls back to UTC for a zone nobody knows", () => {
    setZone("Mars/Olympus");
    expect(clock(at)).toBe("2:40 PM");
  });
  it("starts a day at midnight there, also when the clocks change", () => {
    expect(new Date(startOf("2026-12-26")).toISOString()).toBe("2026-12-26T06:00:00.000Z");
    // March 8 has 23 hours, November 1 has 25.
    expect((startOf("2026-03-09") - startOf("2026-03-08")) / 3_600_000).toBe(23);
    expect((startOf("2026-11-02") - startOf("2026-11-01")) / 3_600_000).toBe(25);
  });
  it("counts days and months without a clock", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12");
    expect(monthName("2026-11")).toBe("November 2026");
    expect(monday("2026-12-27")).toBe("2026-12-21");
    expect(monday("2026-12-28")).toBe("2026-12-28");
  });
  it("names the weekdays the way the server counts them", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(weekdayFull)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(weekdayName("7")).toBe("Sun");
  });
  it("reads opening hours both ways", () => {
    expect(minuteText(510)).toBe("8:30 AM");
    expect(minuteText(0)).toBe("12:00 AM");
    expect(minuteText(780)).toBe("1:00 PM");
    expect(minuteOfInput(minuteInput(510))).toBe(510);
  });
  it("counts whole years of life", () => {
    expect(age("1958-12-28", "2026-12-27")).toBe(67);
    expect(age("1958-12-27", "2026-12-27")).toBe(68);
  });
  it("writes durations, distances and days in a sentence", () => {
    expect(length(80 * 60_000)).toBe("1 h 20 min");
    expect(length(72 * 3_600_000)).toBe("3 days");
    expect(ago(Date.parse(at) - 5 * 60_000, Date.parse(at))).toBe("5 min ago");
    expect(ago(Date.parse(at) + 3 * 3_600_000, Date.parse(at))).toBe("in 3 h");
    const year = Number(today().slice(0, 4));
    expect(readDays(`Due ${year}-01-07`)).toBe("Due Jan 7");
    expect(readDays(`Due ${year + 1}-01-07`)).toBe(`Due Jan 7, ${year + 1}`);
  });
});

describe("money", () => {
  it("is written from whole cents", () => {
    expect(usd(13_200)).toBe("$132");
    expect(usd(13_250)).toBe("$132.50");
    expect(usdShort(1_839_200)).toBe("$18.4K");
    expect(moneyText(8705)).toBe("87.05");
  });
  it("is read without losing a cent", () => {
    expect(centsOf("87.05")).toBe(8705);
    expect(centsOf(" $1,250.5 ")).toBe(125_050);
    // 1.1 * 100 is not 110 for a computer.
    expect(centsOf("1.10")).toBe(110);
    for (const bad of ["", "12,50", "1.234", "-5", "abc", "1e3"]) expect(centsOf(bad)).toBeNull();
  });
});

describe("words", () => {
  it("counts and compares", () => {
    expect(plural(1, "claim")).toBe("1 claim");
    expect(plural(1200, "claim")).toBe("1,200 claims");
    expect(share(0.7345, 1)).toBe("73.5%");
    expect(change(110, 100)).toBe(10);
    expect(change(5, 0)).toBeNull();
  });
  it("leaves the title out of the initials", () => {
    expect(initials("Dr. Leila Haddad")).toBe("LH");
    expect(initials("Drew Marsh")).toBe("DM");
    expect(initials("")).toBe("");
  });
  it("keeps unknown states readable", () => {
    expect(named(VISITS, "ARRIVED").name).toBe("Waiting");
    expect(named(VISITS, "NEW_STATE")).toEqual({ name: "NEW_STATE", tone: "plain" });
    expect(picks({ A: "One", B: { name: "Two" } })).toEqual([{ value: "A", label: "One" }, { value: "B", label: "Two" }]);
  });
});

describe("addresses", () => {
  it("never lead out of the app after a sign-in", () => {
    expect(safePath("/app/billing?x=1")).toBe("/app/billing?x=1");
    for (const bad of ["https://evil.test", "//evil.test", "/apple", "/app\\@evil.test", "", null]) expect(safePath(bad)).toBe("/app");
  });
  it("open the right page for a hit and a target", () => {
    expect(pageOf({ kind: "claim", id: "7", title: "CL-7" })).toBe("/app/billing/claims/7");
    expect(pageOf({ kind: "invoice", id: "7", title: "IN-7" })).toBe("/app/billing/invoices?q=IN-7");
    expect(pageOf({ kind: "patient", id: "7", title: "Ana" })).toBe("/app/patients/7");
    expect(targetPage("/billing/appeals")).toBe("/app/billing/appeals");
  });
});

describe("rights", () => {
  it("give settings to the owner only, and money to nobody at the front desk", () => {
    expect(Object.entries(RIGHTS).filter(([, r]) => r.admin).map(([role]) => role)).toEqual(["OWNER"]);
    expect(RIGHTS.FRONT_DESK.billing).toBeUndefined();
    expect(RIGHTS.MANAGER.clinical).toBeUndefined();
  });
});

describe("problems", () => {
  const p = { status: 422, message: "Pick a time.", field: "time" };
  it("stand at the field they belong to", () => {
    expect(errorOf(p, "time")).toBe("Pick a time.");
    expect(errorOf(p, "patient")).toBeUndefined();
    expect(otherError(p, ["time"])).toBeUndefined();
    expect(otherError(p, ["patient"])).toBe("Pick a time.");
    expect(statusOf(p)).toBe(422);
  });
  it("say something useful when nobody knows what broke", () => {
    expect(messageOf(new TypeError("x is undefined"))).toBe("Something went wrong. Try again.");
    expect(otherError(undefined, [])).toBeUndefined();
  });
});
