import { describe, expect, it } from "vitest";
import { initials, safePath, usd, usdShort } from "./format";
import { errorOf, messageOf, otherError } from "./problem";
import { ago, clock, dayOf, length, minuteOf, minuteText, setZone, weekStart } from "./time";

describe("the hospital's clock", () => {
  const at = "2026-12-26T12:40:00Z";
  it("shows times in its zone", () => {
    setZone("America/New_York", -300, new Date(at));
    expect(clock(at)).toBe("7:40 AM");
    expect(minuteOf(at)).toBe(7 * 60 + 40);
    expect(dayOf("2026-12-26T03:00:00Z")).toBe("2026-12-25");
    // Still right in summer, when the offset is another one.
    expect(clock("2026-07-01T12:00:00Z")).toBe("8:00 AM");
  });
  it("believes the server when the browser's tables are out of date", () => {
    setZone("America/New_York", -240, new Date(at));
    expect(clock(at)).toBe("8:40 AM");
    setZone("Mars/Base", 60, new Date(at));
    expect(clock(at)).toBe("1:40 PM");
  });
  it("writes durations and distances", () => {
    expect(length(80 * 60_000)).toBe("1 h 20 min");
    expect(ago(Date.parse(at) - 5 * 60_000, Date.parse(at))).toBe("5 min ago");
    expect(ago(Date.parse(at) + 3 * 3_600_000, Date.parse(at))).toBe("in 3 h");
    expect(minuteText(13 * 60 + 5)).toBe("1:05 PM");
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
  });
});

it("writes money and names", () => {
  expect(usd(13_200)).toBe("$132");
  expect(usd(13_250)).toBe("$132.50");
  expect(usdShort(1_839_200)).toBe("$18.4K");
  expect(initials("Dr Ada Lindgren")).toBe("AL");
});

it("follows links inside the app only", () => {
  expect(safePath("/app/flow?tab=beds")).toBe("/app/flow?tab=beds");
  for (const bad of ["https://example.com", "//example.com", "/application", "/app\\..\\x", null]) expect(safePath(bad)).toBe("/app");
});

it("puts an error next to its field", () => {
  const e = { status: 422, message: "Enter a name.", field: "name" };
  expect(errorOf(e, "name")).toBe("Enter a name.");
  expect(otherError(e, ["name"])).toBeUndefined();
  expect(otherError(e, ["email"])).toBe("Enter a name.");
  expect(messageOf(new Error("x"))).toBe("Something went wrong. Try again.");
});
