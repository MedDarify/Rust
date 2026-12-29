// Writes src/gen/types.ts from the gRPC contracts, so the web app and the services can't drift apart. Run: npm run types
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const from = new URL("../../backend/src/main/proto/suture/", import.meta.url);
const PLAIN = { string: "string", bool: "boolean", int32: "number", int64: "number", double: "number" };
const camel = (s) => s.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const out = ["// Written by scripts/types.mjs from the gRPC contracts. Don't change it by hand."];
for (const file of readdirSync(from).sort()) {
  const text = readFileSync(new URL(file, from), "utf8").split("\n").map((line) => line.split("//")[0]).join("\n");
  for (const [, name, body] of text.matchAll(/message (\w+) \{([^}]*)\}/g)) {
    const fields = [...body.matchAll(/\b(repeated )?(map<string, string>|\w+) (\w+) = \d+;/g)].map(([, many, type, field]) => {
      const t = type.startsWith("map") ? "Record<string, string>" : (PLAIN[type] ?? type);
      return `  ${camel(field)}: ${many ? `${t}[]` : PLAIN[type] || type.startsWith("map") ? t : `${t} | null`};`;
    });
    out.push(fields.length ? `export type ${name} = {\n${fields.join("\n")}\n};` : `export type ${name} = Record<string, never>;`);
  }
}
mkdirSync(new URL("../src/gen/", import.meta.url), { recursive: true });
writeFileSync(new URL("../src/gen/types.ts", import.meta.url), `${out.join("\n")}\n`);
