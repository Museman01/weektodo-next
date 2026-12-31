import test from "node:test";
import assert from "node:assert/strict";
import { revealGeometry, localRevealGeometry } from "../src/helpers/themeReveal.mjs";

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

test("an off-center click is the shared origin for every direction", () => {
  const width = 800, height = 600, point = { x: 21, y: 80 };
  const { x, y, radius } = revealGeometry({ left: 12, top: 72, width: 90, height: 55 }, width, height, point);
  assert.deepEqual({ x, y }, point);
  assert.equal(radius, Math.ceil(Math.hypot(width - x, height - y)) + 2);
  assert.ok(x < y && y < height - y && height - y < width - x);
});


test("a scoped reveal accounts for its location and CSS zoom", () => {
  const result = localRevealGeometry({ x: 220, y: 160, radius: 1000 },
    { left: 20, top: 40, width: 400, height: 300 }, 800, 600);
  assert.deepEqual([result.x, result.y], [400, 240]);
  for (const [x,y] of [[0,0],[800,0],[0,600],[800,600]]) {
    assert.ok(Math.hypot(x-result.x, y-result.y) <= result.radius);
  }
});
