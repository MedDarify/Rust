import { beforeEach, describe, expect, it } from "vitest";
import { amount, centsOf, change, initials, moneyText, plural, safePath, share, usd, usdShort } from "./format";
import { named, pageOf, picks, targetPage, WORK } from "./names";
import { errorOf, messageOf, otherError, statusOf } from "./problem";
import { addDays, ago, clock, dayOf, length, minuteOf, readDays, setZone, startOf } from "./time";
import { hideInvites } from "./observe";

describe("the clock of the shop", () => {
  const at = "2026-12-26T14:40:00Z";
  beforeEach(() => setZone("America/Chicago"));
  it("shows times where the machines stand, not where the reader sits", () => {
    expect(clock(at)).toBe("8:40 AM");
    expect(minuteOf(at)).toBe(8 * 60 + 40);
    expect(dayOf("2026-12-26T03:00:00Z")).toBe("2026-12-25");
    expect(clock("2026-07-01T13:00:00Z")).toBe("8:00 AM");
  });
  it("starts a day at midnight there, also when the clocks change", () => {
    expect(new Date(startOf("2026-12-26")).toISOString()).toBe("2026-12-26T06:00:00.000Z");
    expect(new Date(startOf("2026-07-01")).toISOString()).toBe("2026-07-01T05:00:00.000Z");
    // March 8 has 23 hours, November 1 has 25.
    expect((startOf("2026-03-09") - startOf("2026-03-08")) / 3_600_000).toBe(23);
    expect((startOf("2026-11-02") - startOf("2026-11-01")) / 3_600_000).toBe(25);
  });
  it("counts days without a clock", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(readDays("hold, due 2027-01-08")).toBe("hold, due Jan 8");
  });
  it("writes durations and distances", () => {
    expect(length(80 * 60_000)).toBe("1 h 20 min");
    expect(length(72 * 3_600_000)).toBe("3 days");
    expect(ago(Date.parse(at) - 5 * 60_000, Date.parse(at))).toBe("5 min ago");
    expect(ago(Date.parse(at) + 3 * 3_600_000, Date.parse(at))).toBe("in 3 h");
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
    expect(plural(1, "piece")).toBe("1 piece");
    expect(plural(1200, "piece")).toBe("1,200 pieces");
    expect(share(0.7345, 1)).toBe("73.5%");
    expect(amount(12.345, "kg")).toBe("12.35 kg");
    expect(change(110, 100)).toBe(10);
    expect(change(5, 0)).toBeNull();
    expect(initials("Ingrid Marie Solberg")).toBe("IS");
  });
  it("shows a state it does not know, instead of breaking", () => {
    expect(named(WORK, "HOLD").name).toBe("On hold");
    expect(named(WORK, "FROZEN")).toEqual({ name: "FROZEN", tone: "plain" });
    expect(picks({ A: "One", B: { name: "Two" } })).toEqual([{ value: "A", label: "One" }, { value: "B", label: "Two" }]);
  });
});

describe("links", () => {
  it("stay inside the app", () => {
    expect(safePath("/app/sales?status=READY")).toBe("/app/sales?status=READY");
    for (const bad of ["https://example.com", "//example.com", "/application", "/app\\..\\x", null]) expect(safePath(bad)).toBe("/app");
  });
  it("lead to the thing they are about", () => {
    expect(pageOf({ kind: "work-order", id: "7" })).toBe("/app/work-orders/7");
    expect(pageOf({ kind: "item", id: "7" })).toBe("/app/inventory/7");
    expect(targetPage("products")).toBe("/app/sales/prices");
    expect(targetPage("orders/7")).toBe("/app/orders/7");
  });
});

it("puts an error next to the field it is about", () => {
  const e = { status: 422, message: "Enter a day.", field: "due" };
  expect(errorOf(e, "due")).toBe("Enter a day.");
  expect(errorOf(e, "qty")).toBeUndefined();
  expect(otherError(e, ["due"])).toBeUndefined();
  expect(otherError(e, ["qty"])).toBe("Enter a day.");
  expect(statusOf(e)).toBe(422);
  expect(messageOf(new Error("socket hang up"))).toBe("Something went wrong. Try again.");
});

it("keeps the secret of an invitation out of what Observe gets", () => {
  const event = { view: { route: "/invite/:token", url: "/invite/s3cret" }, requests: [{ url: "/api/auth/invite/s3cret?x=1" }], crumbs: ["to /invite/s3cret"] };
  expect(hideInvites(event)).toEqual({ view: { route: "/invite/:token", url: "/invite/hidden" }, requests: [{ url: "/api/auth/invite/hidden?x=1" }], crumbs: ["to /invite/hidden"] });
});
