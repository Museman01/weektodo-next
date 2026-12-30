import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, extname } from "node:path";
import { inflateSync } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = path => readFileSync(join(root, path));
const manifest = JSON.parse(read("scripts/core-icons.json"));
const css = read("src/assets/style/coreIcons.css").toString();
const sourceExtensions = new Set([".vue", ".js", ".mjs", ".scss", ".css", ".html"]);
function sourceIcons(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return sourceIcons(file);
    return sourceExtensions.has(extname(file))
      ? [...readFileSync(file, "utf8").matchAll(/\bbi-[a-z0-9-]+\b/g)].map(m => m[0])
      : [];
  });
}
function woffTable(font, tag) {
  assert.equal(font.toString("ascii", 0, 4), "wOFF");
  const count = font.readUInt16BE(12);
  for (let i = 0; i < count; i++) {
    const at = 44 + 20 * i;
    if (font.toString("ascii", at, at + 4) !== tag) continue;
    const offset = font.readUInt32BE(at + 4), compressed = font.readUInt32BE(at + 8), raw = font.readUInt32BE(at + 12);
    const bytes = font.subarray(offset, offset + compressed);
    const result = compressed === raw ? bytes : inflateSync(bytes);
    assert.equal(result.length, raw);
    return result;
  }
  throw Error("Missing WOFF table: " + tag);
}
function hasGlyph(cmap, codepoint) {
  const count = cmap.readUInt16BE(2);
  for (let i = 0; i < count; i++) {
    const off = cmap.readUInt32BE(4 + i * 8 + 4);
    if (cmap.readUInt16BE(off) !== 4) continue;
    const segments = cmap.readUInt16BE(off + 6) / 2, ends = off + 14;
    const starts = ends + 2 * segments + 2, deltas = starts + 2 * segments, ranges = deltas + 2 * segments;
    for (let j = 0; j < segments; j++) {
      const first = cmap.readUInt16BE(starts + 2 * j), last = cmap.readUInt16BE(ends + 2 * j);
      if (codepoint < first || codepoint > last) continue;
      const delta = cmap.readInt16BE(deltas + 2 * j), rangeAddress = ranges + 2 * j;
      const range = cmap.readUInt16BE(rangeAddress);
      if (!range) return Boolean((codepoint + delta) & 0xffff);
      const glyph = cmap.readUInt16BE(rangeAddress + range + 2 * (codepoint - first));
      return Boolean(glyph && ((glyph + delta) & 0xffff));
    }
  }
  return false;
}

test("core icon face covers actual interface icons and retains the full fallback", () => {
  const used = [...new Set(sourceIcons(join(root, "src")))].sort();
  assert.deepEqual(Object.keys(manifest).sort(), used, "Regenerate with scripts/build-core-icons.py when adding icons");
  const points = [...new Set(Object.values(manifest))].sort((a,b)=>a-b);
  const declared = [...css.matchAll(/U\+([A-F0-9]+)/g)].map(m=>parseInt(m[1],16));
  assert.deepEqual(declared, points);
  const cmap = woffTable(read("src/assets/fonts/weektodo-core-icons.woff"), "cmap");
  for (const cp of points) assert.ok(hasGlyph(cmap, cp), "Missing glyph U+" + cp.toString(16));
  const main = read("src/main.js").toString();
  assert.ok(main.indexOf('import "bootstrap-icons/font/bootstrap-icons.css"') >= 0);
  assert.ok(main.indexOf('import "./assets/style/coreIcons.css"') > main.indexOf('import "bootstrap-icons/font/bootstrap-icons.css"'));
  assert.ok(read("public/fonts/Bootstrap-Icons-MIT.txt").toString().includes("MIT License"));
  const vendorPath=join(root,"node_modules/bootstrap-icons/font/bootstrap-icons.css");
  if(existsSync(vendorPath)){
    const vendor=readFileSync(vendorPath,"utf8");
    const mapping=Object.fromEntries([...vendor.matchAll(/\.(bi-[a-z0-9-]+)::before\s*\{\s*content:\s*"\\([a-f0-9]+)"/g)].map(m=>[m[1],parseInt(m[2],16)]));
    for(const name of used)assert.equal(manifest[name],mapping[name],"Vendor glyph mapping changed");
  }
});
