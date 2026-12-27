import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const src=fileURLToPath(new URL("../src",import.meta.url));
function files(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name)]);
}
test("app-owned popup choices do not fall back to browser-native menus or confirm prompts",()=>{
  const patterns=[/<select(?:\s|>)/i,/<datalist(?:\s|>)/i,/<input\b[^>]*\btype\s*=\s*["'](?:date|time|datetime-local|month|week|color)["']/i,/\bwindow\.(?:confirm|alert|prompt)\s*\(/];
  const violations=[];
  for(const file of files(src).filter(f=>/\.(vue|js|mjs)$/.test(f))) {
    const code=readFileSync(file,"utf8");
    for(const pattern of patterns) if(pattern.test(code)) violations.push(file.slice(src.length+1)+": "+pattern);
  }
  assert.deepEqual(violations,[]);
});
