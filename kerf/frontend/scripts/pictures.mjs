// Makes the machine pictures in public/machines from the 3D models: npm run pictures
// Needs Google Chrome. Set CHROME to its path when it is not in the usual place.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const root = join(import.meta.dirname, "..");
const chromePath = process.env.CHROME ?? (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const KINDS = ["MILL", "LATHE", "LASER", "BRAKE", "WELD", "PAINT", "ASSEMBLY", "INSPECT", "RACK", "PART"];

const server = await createServer({ root, configFile: false, logLevel: "error", server: { port: 5199 } });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), "kerf-pictures-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=9377", `--user-data-dir=${profile}`, "--no-first-run", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let info;
for (let i = 0; i < 60 && !info; i++) {
  await sleep(150);
  info = await fetch("http://127.0.0.1:9377/json/version").then((r) => r.json(), () => null);
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let last = 0;
const open = new Map();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  open.get(m.id)?.(m.result);
  open.delete(m.id);
};
const send = (method, params, sessionId) => new Promise((r) => (open.set(++last, r), ws.send(JSON.stringify({ id: last, method, params, sessionId }))));

for (const kind of KINDS) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 640, height: 420, deviceScaleFactor: 2, mobile: false }, sessionId);
  await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } }, sessionId);
  await send("Page.navigate", { url: `http://localhost:5199/scripts/studio.html?kind=${kind}` }, sessionId);
  for (let i = 0; i < 100; i++) {
    await sleep(150);
    const { result } = await send("Runtime.evaluate", { expression: "document.title" }, sessionId);
    if (result.value === "ready") break;
  }
  const { data } = await send("Page.captureScreenshot", { format: "webp", quality: 88 }, sessionId);
  writeFileSync(join(root, "public/machines", `${kind.toLowerCase()}.webp`), Buffer.from(data, "base64"));
  await send("Target.closeTarget", { targetId });
  console.log(kind.toLowerCase());
}
ws.close();
chrome.kill();
await server.close();
await sleep(300);
rmSync(profile, { recursive: true, force: true });
process.exit(0);
