import { beforeEach, describe, expect, it } from "vitest";
import scene from "@/gen/scene.json";
import { EVERYTHING, tagsOf } from "@/store/api";
import { asksBecause, type Rules, type Wish } from "./alone";
import { bytes, change, count, degrees, initials, km, list, mad, madShort, plural, points, safePath, share, tons, whole } from "./format";
import { cutAt } from "./geo";
import { insights, weekday, weekGrid } from "./insights";
import { levelName, LEVELS, named, pageOf, pageOfId, SHIPMENT, stateOf } from "./names";
import { errorOf, messageOf, otherError, statusOf } from "./problem";
import { addDays, ago, clock, dayOf, length, plainDay, setZone, span, when } from "./time";
import type { Analytics } from "./types";

describe("the clock of the company", () => {
  const at = "2026-12-26T14:40:00Z";
  beforeEach(() => setZone("Africa/Lagos")); // one hour ahead all year. Morocco changed its rule in 2026, and an older Node.js does not know that yet
  it("shows times where the company is, not where the reader sits", () => {
    expect(clock(at)).toBe("15:40");
    expect(dayOf("2026-12-26T23:30:00Z")).toBe("2026-12-27");
    expect(span(at, "2026-12-26T16:00:00Z")).toBe("15:40 to 17:00");
  });
  it("falls back to UTC for a zone nobody knows", () => {
    setZone("Mars/Olympus");
    expect(clock(at)).toBe("14:40");
  });
  it("names the day only when it is not today", () => {
    expect(when(at, at)).toBe("15:40");
    expect(when("2026-12-27T08:00:00Z", at)).toBe("tomorrow 09:00");
    expect(when("2026-12-25T08:00:00Z", at)).toBe("yesterday 09:00");
    expect(when("2026-12-30T08:00:00Z", at)).toBe("Wed 30 Dec 09:00");
  });
  it("says how long ago", () => {
    const now = Date.parse(at);
    expect(ago(at, now)).toBe("just now");
    expect(ago(now - 12 * 60_000, now)).toBe("12 min ago");
    expect(ago(now + 3 * 3_600_000, now)).toBe("in 3 h");
    expect(ago(now - 3 * 86_400_000, now)).toBe("3 d ago");
    expect(ago("2026-11-02T10:00:00Z", now)).toBe("2 Nov");
  });
  it("counts days without a clock, and says lengths", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(plainDay("2026-12-26")).toBe("26 Dec");
    expect([length(45), length(60), length(80), length(4 * 1440), length(-5)]).toEqual(["45 min", "1 h", "1 h 20 min", "4 days", "0 min"]);
  });
});

describe("numbers as text", () => {
  it("writes money, ways and weights", () => {
    expect([mad(4580.4), madShort(1540), madShort(11_300_000), madShort(27_790)]).toEqual(["4,580 MAD", "1,540 MAD", "11.3M MAD", "27.8K MAD"]);
    expect([km(8.25), km(8), km(302.6), tons(13_360), degrees(-18)]).toEqual(["8.3 km", "8 km", "303 km", "13.4 t", "−18.0 °C"]);
    expect([share(0.954, 1), count(2782), bytes(2100), bytes(3 * 1024 * 1024)]).toEqual(["95.4%", "2,782", "2 KB", "3.0 MB"]);
  });
  it("compares with the time before", () => {
    expect(change(110, 100)).toBe(10);
    expect(change(5, 0)).toBeNull();
    expect(points(0.954, 0.956)).toBe(-0.2);
  });
  it("puts words together", () => {
    expect([plural(1, "load"), plural(3, "load"), plural(2, "delivery", "deliveries")]).toEqual(["1 load", "3 loads", "2 deliveries"]);
    expect([list([]), list(["A5"]), list(["N1", "N4", "A5"])]).toEqual(["", "A5", "N1, N4 and A5"]);
    expect(initials("Amina Belkadi")).toBe("AB");
    expect(whole("Send WB-46567 on")).toBe("Send WB\u201146567 on");
  });
  it("only goes back to pages of the app after signing in", () => {
    expect(safePath("/app/shipments?q=x")).toBe("/app/shipments?q=x");
    for (const bad of ["https://evil.example", "//evil.example", "/app\\@evil.example", "/apple", "", null]) expect(safePath(bad)).toBe("/app");
  });
});

describe("names", () => {
  it("shows the trouble of a load before its state", () => {
    expect(stateOf({ state: "MOVING", risk: "LATE", onTime: true })).toBe("LATE");
    expect(stateOf({ state: "MOVING", risk: "OK", onTime: true })).toBe("MOVING");
    expect(named(SHIPMENT, stateOf({ state: "DELIVERED", risk: "OK", onTime: false })).name).toBe("Delivered late");
    expect(named(SHIPMENT, "ON_HOLD").name).toBe("On hold");
  });
  it("knows the page behind a number", () => {
    expect(pageOfId("WB-46567")).toBe("/app/shipments/WB-46567");
    expect(pageOfId("T-202")).toBe("/app/vehicles/T-202");
    expect(pageOfId("ROUTE")).toBe("/app/agents/route");
    expect(pageOfId("something else")).toBeUndefined();
    expect(pageOf("thread", "abc")).toBe("/app/inbox?t=abc");
  });
  it("goes from watching to acting alone", () => {
    expect(LEVELS.map((l) => l.key)).toEqual(["OBSERVE", "RECOMMEND", "DRAFT", "APPROVE", "AUTO"]);
    expect(levelName("AUTO")).toBe("Act alone");
  });
});

describe("errors in words", () => {
  const taken = { status: 409, message: "This email has an account already.", field: "email" };
  it("puts the message at its field, or above the form", () => {
    expect(errorOf(taken, "email")).toBe(taken.message);
    expect(errorOf(taken, "name")).toBeUndefined();
    expect(otherError(taken, ["email"])).toBeUndefined();
    expect(otherError(taken, ["name"])).toBe(taken.message);
    expect(statusOf(taken)).toBe(409);
  });
  it("has words for the unexpected", () => expect(messageOf(new Error("boom"))).toBe("Something went wrong. Try again."));
});

describe("a line on the map", () => {
  const line = [{ lat: 34, lng: -6 }, { lat: 34, lng: -5 }, { lat: 35, lng: -5 }];
  it("is cut where the truck is", () => {
    const [behind, ahead] = cutAt(line, { lat: 34.01, lng: -5.5 });
    expect(behind).toHaveLength(2);
    expect(behind[1].lng).toBeCloseTo(-5.5);
    expect(ahead).toHaveLength(3);
    expect(ahead[0]).toEqual(behind[1]);
  });
  it("stays whole at its ends, and when it is no line", () => {
    expect(cutAt(line, line[0])[0]).toEqual([line[0], line[0]]);
    expect(cutAt(line, { lat: 36, lng: -5 })[1]).toEqual([line[2], line[2]]);
    expect(cutAt([line[0]], line[0])).toEqual([[line[0]], []]);
  });
});

describe("what stands out", () => {
  const day = (key: string, n: number) => ({ key, count: n });
  const lane = (from: string, onTime: number, n: number) => ({ from, to: "Casablanca", count: n, onTime, rate: 12 });
  const year = { days: 30, onTimeAll: 0.95, onTimeBefore: 0.93, loadsAll: 900, loadsBefore: 880, empty: 0.07, emptyBefore: 0.08, lanes: [lane("Tangier", 0.98, 200), lane("Fès", 0.9, 150), lane("Oujda", 0.5, 4)], lateWhy: [day("Traffic", 20), day("Loading", 10)], hours: [day("6-14", 35), day("1-9", 12)] } as unknown as Analytics;
  it("says it in plain sentences", () => {
    expect(insights(year).map((x) => x.text)).toEqual([
      "More loads are on time than in the 30 days before: up 2 points.",
      "Fès to Casablanca is the weakest of the big lanes: 15 of 150 loads came late.",
      "Traffic is behind 20 of 30 late loads.",
      "The busiest hour at the docks is Saturday from 14:00, with 35 deliveries.",
    ]);
  });
  it("says nothing when there is too little to say", () => {
    expect(insights({ ...year, loadsAll: 5, loadsBefore: 3, lanes: [], lateWhy: [day("Traffic", 1)], hours: [day("1-9", 2)] })).toEqual([]);
  });
  it("puts the hours of a week into a grid", () => {
    const grid = weekGrid([day("7-23", 3), day("7-23", 1), day("9-1", 5)]);
    expect(grid[6][23]).toBe(4);
    expect(grid.flat().reduce((a, b) => a + b)).toBe(4);
    expect([weekday(1), weekday(7), weekday(8)]).toEqual(["Monday", "Sunday", ""]);
  });
});

describe("the front page", () => {
  const rules: Rules = { km: 20, money: 1500, cold: true, quiet: true };
  const wish = (w: Partial<Wish>): Wish => ({ id: "x", agent: "ROUTE", title: "", note: "", ...w });
  it("asks for the same reasons as the server", () => {
    expect(asksBecause(wish({ km: 34 }), rules)).toMatch(/outside the limit/);
    expect(asksBecause(wish({ km: 34 }), { ...rules, km: 40 })).toBeNull();
    expect(asksBecause(wish({ money: 1500 }), rules)).toBeNull();
    expect(asksBecause(wish({ money: 1501 }), rules)).toMatch(/costs more/);
    expect(asksBecause(wish({ cold: true }), rules)).toMatch(/Cold loads/);
    expect([20, 21, 5, 6].map((hour) => !asksBecause(wish({ writes: true, hour }), rules))).toEqual([true, false, false, true]);
    expect(asksBecause(wish({ never: "No." }), { km: 99, money: 9999, cold: false, quiet: false })).toBe("No.");
  });
  it("tells a true story: the other road is longer and faster", () => {
    expect(scene.turn.km).toBeGreaterThan(scene.stay.km);
    expect(scene.turn.minutes).toBeLessThan(scene.stay.minutes);
    for (const d of [scene.turn, scene.stay]) {
      expect(d.notes.at(-1)![0]).toBe(d.minutes);
      expect(d.notes.every((n, i) => !i || n[1] >= d.notes[i - 1][1])).toBe(true);
    }
  });
});

describe("live news", () => {
  it("loads only what an event made old", () => {
    expect(tagsOf("shipment.late")).toEqual(["Load", "Road", "Badge", "Fleet"]);
    expect(tagsOf("message.new")).toContain("Inbox");
    expect(tagsOf("weather.rain")).toEqual([]);
    for (const e of ["trucks.moved", "road.jam", "paper.new", "customer.saved", "driver.saved", "exception.new", "proposal.new"]) expect(EVERYTHING).toEqual(expect.arrayContaining(tagsOf(e)));
  });
});
