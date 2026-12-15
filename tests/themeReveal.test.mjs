import test from "node:test";
import assert from "node:assert/strict";
import { revealGeometry } from "../src/helpers/themeReveal.mjs";

test("circle originates at the theme card center and covers every viewport corner", () => {
  const {x,y,radius} = revealGeometry({left:35, top:92, width:68, height:44}, 1400, 860);
  assert.deepEqual([x,y], [69,114]);
  for (const [a,b] of [[0,0],[0,860],[1400,0],[1400,860]]) {
    assert.ok(Math.hypot(x-a, y-b) <= radius);
  }
});

test("a partly scrolled card is clipped to the visible viewport", () => {
  const {x,y} = revealGeometry({left:-44, top:910, width:62, height:44}, 390, 844);
  assert.deepEqual([x,y],[0,844]);
});
