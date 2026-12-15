import assert from "node:assert/strict";
import { test } from "node:test";
import { backgroundTokens, getBackgroundFamily } from "../src/helpers/backgroundThemes.mjs";

function luminance(color) {
  const rgb = color.slice(1).match(/../g).map(n => parseInt(n, 16) / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
const themes = ["brass", "rosewood", "pineFog", "walnut"];
test("new Material themes keep text contrast in both modes after desaturation", () => {
  for (const theme of themes) {
    assert.equal(getBackgroundFamily(theme), "m3e");
    for (const dark of [false, true]) {
      const roles = backgroundTokens(theme, dark);
      for (const [a, b] of [["ink","surface"], ["muted","canvas"], ["muted","raised"], ["primary","onPrimary"],
        ["bloom","onBloom"], ["petal","onPetal"], ["accent","onAccent"]]) {
        const values = [a, b].map(k => luminance(roles["--week-" + k])).sort((x, y) => x - y);
        assert.ok((values[1] + .05) / (values[0] + .05) >= 4.5, [theme, dark, a, b].join(" "));
      }
    }
  }
});
