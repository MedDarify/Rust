import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DocBlock, Piece } from "@/gen/views";
import { compare, fromPaste, join, makeBlock, move, split, typed, wordsIn } from "./blocks";
import { dayAt, sunAt } from "./day";
import { bytes, change, initials, inUnit, list, plural, safePath, share, took } from "./format";
import { scheduleText, tintOf } from "./names";
import { bare, rich } from "./rich";
import { hourOfSky, mix, skyAt } from "./sky";
import { reader, streamAnswer } from "./stream";
import { addDays, ago, clock, dayOf, greeting, setZone, when } from "./time";

const block = (id: string, type: DocBlock["type"], text = ""): DocBlock => ({ id, type, text });

describe("the clock of the workspace", () => {
  beforeEach(() => setZone("Africa/Lagos")); // one hour ahead all year
  const at = "2026-12-26T23:30:00Z";
  it("shows times where the workspace is", () => {
    expect(clock(at)).toBe("00:30");
    expect(dayOf(at)).toBe("2026-12-27");
    expect(when(at, "2026-12-26T12:00:00Z")).toBe("tomorrow 00:30");
  });
  it("believes the server when the zones of this computer are old", () => {
    setZone("Africa/Lagos", 0);
    expect(clock(at)).toBe("23:30");
    setZone("Africa/Lagos", 180);
    expect(clock(at)).toBe("02:30");
    setZone("Africa/Lagos", 60);
    expect(clock(at)).toBe("00:30");
  });
  it("falls back to UTC for a zone it does not know", () => {
    setZone("Moon/Tranquility");
    expect(clock(at)).toBe("23:30");
  });
  it("counts days over a year", () => expect(addDays("2026-12-31", 1)).toBe("2027-01-01"));
  it("says how long ago", () => {
    const now = Date.parse(at);
    expect([ago(now, now), ago(now - 5 * 60_000, now), ago(now + 3 * 3_600_000, now), ago(now - 2 * 86_400_000, now)]).toEqual(["just now", "5 min ago", "in 3 h", "2 d ago"]);
  });
  it("greets", () => expect([3, 8, 14, 19].map(greeting)).toEqual(["Good night", "Good morning", "Good afternoon", "Good evening"]));
});

describe("numbers and words", () => {
  it("writes numbers in the unit of their column", () => expect([inUnit(1250, "money"), inUnit(-3.25, "percent"), inUnit(48_200, "money", true)]).toEqual(["$1,250", "−3.3%", "$48.2K"]));
  it("writes sizes, times and parts", () => expect([bytes(900), bytes(2048), bytes(5_452_595), took(40), took(1240), took(125_000), share(0.734), share(0.024)]).toEqual(["900 B", "2 KB", "5.2 MB", "40 ms", "1.2 s", "2 min 5 s", "73%", "2.4%"]));
  it("has nothing to compare with zero", () => expect([change(12, 10), change(5, 0)]).toEqual([20, null]));
  it("joins words", () => expect([list([]), list(["a"]), list(["a", "b", "c"]), plural(1, "file"), plural(2, "reply", "replies"), initials("Mira van Castell")]).toEqual(["", "a", "a, b and c", "1 file", "2 replies", "MC"]));
  it("never sends a person to another site after the sign-in", () => {
    for (const bad of ["https://evil.test", "//evil.test", "/app\\evil", "/application", "", null]) expect(safePath(bad)).toBe("/app");
    expect(safePath("/app/chats?x=1")).toBe("/app/chats?x=1");
  });
  it("describes when an agent works", () => {
    expect(scheduleText({ every: "WEEK", at: "08:00", weekday: 1 } as never)).toBe("Every Monday at 08:00");
    expect(scheduleText({ every: "DAY", at: "07:30", weekday: 0 } as never)).toBe("Every day at 07:30");
  });
  it("gives a person the same colour each time", () => expect(tintOf("Ada Lindqvist")).toBe(tintOf("Ada Lindqvist")));
});

describe("an answer while it arrives", () => {
  const line = (p: unknown) => `data: ${JSON.stringify(p)}\n\n`;
  it("puts pieces together that were cut anywhere", () => {
    const got: Piece[] = [];
    const read = reader((p) => got.push(p));
    const all = line({ type: "text", text: "Hel" }) + line({ type: "text", text: "lo\n\nthere" });
    for (const c of all) read(c);
    expect(got).toEqual([{ type: "text", text: "Hel" }, { type: "text", text: "lo\n\nthere" }]);
  });
  it("reads letters that arrive in two halves", async () => {
    const data = new TextEncoder().encode(line({ type: "text", text: "Größe €5" }));
    vi.stubGlobal("fetch", async () => new Response(new ReadableStream({ start(c) { for (const b of data) c.enqueue(new Uint8Array([b])); c.close(); } })));
    const got: Piece[] = [];
    await streamAnswer("/chats", {}, new AbortController().signal, (p) => got.push(p));
    expect(got).toEqual([{ type: "text", text: "Größe €5" }]);
  });
  it("passes on why the server said no", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ message: "No credits left" }, { status: 402 }));
    await expect(streamAnswer("/chats", {}, new AbortController().signal, () => {})).rejects.toEqual({ status: 402, message: "No credits left" });
  });
});

describe("the text of an answer", () => {
  it("knows paragraphs, lists and bold words", () => {
    expect(rich("South is **under**.\n\n- North\n- East\n1. First").map((p) => p.type)).toEqual(["p", "ul", "ol"]);
    expect(rich("a **b** c")[0]).toEqual({ type: "p", runs: [{ text: "a ", bold: false }, { text: "b", bold: true }, { text: " c", bold: false }] });
  });
  it("leaves tags as text", () => expect(rich("<img onerror=x>")[0]).toMatchObject({ runs: [{ text: "<img onerror=x>" }] }));
  it("can be read aloud", () => expect(bare("## Plan\n**Now**")).toBe("Plan\nNow"));
});

describe("the editor", () => {
  it("turns signs at the start into parts", () => {
    expect(typed(block("a", "text"), "- milk")).toEqual({ id: "a", type: "bullet", text: "milk" });
    expect(typed(block("a", "text"), "[x] done")).toEqual({ id: "a", type: "todo", text: "done", done: true });
    expect(typed(block("a", "bullet"), "- milk").text).toBe("- milk");
  });
  it("splits a part with Enter, and ends a list at an empty point", () => {
    const r = split([block("a", "bullet", "one two")], "a", 3);
    expect(r.blocks.map((b) => [b.type, b.text])).toEqual([["bullet", "one"], ["bullet", " two"]]);
    expect(r.focus).toBe(r.blocks[1].id);
    expect(split([block("a", "bullet")], "a", 0).blocks[0].type).toBe("text");
  });
  it("joins with Backspace, and keeps the cursor", () => {
    const two = [block("a", "text", "one"), block("b", "text", "two")];
    expect(join(two, "b")).toEqual({ blocks: [block("a", "text", "onetwo")], focus: "a", at: 3 });
    expect(join(two, "a")).toBeNull();
    expect(join([block("a", "bullet", "x")], "a")?.blocks[0].type).toBe("text");
  });
  it("moves parts, but not over the edge", () => {
    const two = [block("a", "text"), block("b", "text")];
    expect(move(two, "a", 1).map((b) => b.id)).toEqual(["b", "a"]);
    expect(move(two, "a", -1)).toBe(two);
  });
  it("takes in pasted lines", () => expect(fromPaste("# Plan\n\n- one\ntwo").map((b) => b.type)).toEqual(["title", "bullet", "text"]));
  it("counts words", () => expect(wordsIn([block("a", "text", " one  two "), makeBlock("text")])).toBe(2));
  it("shows what changed", () => expect(compare("the red lamp", "the blue lamp")).toEqual([{ text: "the ", kind: "same" }, { text: "red", kind: "gone" }, { text: "blue", kind: "new" }, { text: " lamp", kind: "same" }]));
});

describe("the sky", () => {
  it("mixes colours", () => expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080"));
  it("flows over midnight without a jump", () => {
    const red = (h: number) => parseInt(skyAt(h, true)[2].slice(1, 3), 16);
    for (let h = 0; h < 24; h += 0.25) expect(Math.abs(red(h) - red(h + 0.25))).toBeLessThan(12);
    expect(skyAt(24.5, false)).toEqual(skyAt(0.5, false));
  });
  it("follows the clock only when asked", () => expect([hourOfSky("CLOCK", 9), hourOfSky("NIGHT", 9)]).toEqual([9, 1]));
  it("turns scrolling into hours", () => {
    const stops: [number, number][] = [[0, 6], [100, 8], [300, 18]];
    expect([-5, 0, 50, 200, 900].map((y) => dayAt(stops, y))).toEqual([6, 6, 7, 13, 18]);
  });
  it("lets the sun rise and set", () => {
    expect(sunAt(12).y).toBeGreaterThan(sunAt(7).y);
    expect(sunAt(19.7).y).toBeLessThan(0.05);
  });
});
