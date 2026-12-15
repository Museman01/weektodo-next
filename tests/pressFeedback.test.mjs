import assert from "node:assert/strict";
import { test } from "node:test";
import { pressGeometry } from "../src/helpers/pressFeedback.mjs";
test("feedback travels from the pointer to the farthest corner even with view scaling", () => {
  const pos = pressGeometry({left:10, top:20, width:400, height:100}, 200, 50, {x:50, y:40});
  assert.equal(pos.x,20);
  assert.equal(pos.y,10);
  assert.equal(pos.radius,Math.hypot(180,40));
});
test("keyboard feedback originates at the center and edges are clamped", () => {
  const rect={left:20,top:10,width:200,height:50};
  assert.deepEqual(pressGeometry(rect,200,50),{x:100,y:25,radius:Math.hypot(100,25)});
  assert.equal(pressGeometry(rect,200,50,{x:-150,y:20}).x,0);
});
