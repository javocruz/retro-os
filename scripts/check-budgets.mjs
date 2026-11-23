// Size budgets for the production build (roadmap 9.8). Run after `pnpm build`; fails if anything grew past
// its budget. Sizes are gzip, which is roughly what a visitor downloads.
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const KB = 1024;
const dist = new URL("../dist/", import.meta.url);
const gz = (file) => gzipSync(readFileSync(new URL(file, dist))).length;
const assets = readdirSync(new URL("assets/", dist));
const html = readFileSync(new URL("index.html", dist), "utf8");
const entry = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((m) => m[1]);
const find = (re) => assets.filter((f) => re.test(f)).map((f) => `assets/${f}`);

const budgets = [
  { what: "launcher JavaScript (first load)", files: entry.filter((f) => f.endsWith(".js")), max: 90 * KB },
  { what: "launcher CSS", files: entry.filter((f) => f.endsWith(".css")), max: 10 * KB },
  { what: "v86 JavaScript (loaded on demand)", files: find(/^libv86-.*\.js$/), max: 100 * KB },
  { what: "v86 WebAssembly (loaded on demand)", files: find(/^v86-.*\.wasm$/), max: 420 * KB },
];

let failed = false;
for (const b of budgets) {
  if (b.files.length === 0) {
    console.error(`FAIL  ${b.what}: no files found`);
    failed = true;
    continue;
  }
  const size = b.files.reduce((n, f) => n + gz(f), 0);
  const ok = size <= b.max;
  failed ||= !ok;
  console.log(`${ok ? "ok  " : "FAIL"}  ${b.what}: ${(size / KB).toFixed(1)} KB of ${b.max / KB} KB`);
}
process.exit(failed ? 1 : 0);
