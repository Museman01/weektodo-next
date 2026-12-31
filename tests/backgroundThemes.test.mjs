import test from "node:test";
import assert from "node:assert/strict";
import { backgroundNames, backgroundGroups, backgroundTokens, getBackgroundName, getBackgroundFamily } from "../src/helpers/backgroundThemes.mjs";

function luminance(hex) {
  return hex.slice(1).match(/../g).map((pair) => {
    const s = parseInt(pair, 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, component, index) => sum + component * [0.2126, 0.7152, 0.0722][index], 0);
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("legacy backups and invalid theme values leave original styles intact", () => {
  for (const value of [undefined, null, "not-a-theme", "classic", {}]) {
    assert.equal(getBackgroundName(value), "classic");
    assert.deepEqual(backgroundTokens(value, true), {});
  }
});

test("modern palettes define distinct light and dark backgrounds", () => {
  const optional = backgroundNames.filter((name) => getBackgroundFamily(name) === "m3e");
  assert.equal(optional.length, 20);
  for (const darkMode of [false, true]) {
    assert.equal(new Set(optional.map((name) => JSON.stringify(backgroundTokens(name, darkMode)))).size, 20);
    for (const name of optional) {
      const tokens = backgroundTokens(name, darkMode);
      for (const [a, b] of [["surface", "ink"], ["surface", "muted"], ["primary", "onPrimary"],
        ["bloom", "onBloom"], ["petal", "onPetal"], ["accent", "onAccent"]]) {
        assert.ok(contrast(tokens["--week-" + a], tokens["--week-" + b]) >= 4.5,
          name + " " + (darkMode ? "dark" : "light") + " " + a + "/" + b);
      }
    }
  }
  for (const name of optional) assert.notDeepEqual(backgroundTokens(name), backgroundTokens(name, true));
});

test("modern and traditional each keep one coherent set of selectable choices", () => {
  assert.deepEqual(backgroundGroups.map((group) => group.id), ["modern", "traditional"]);
  assert.equal(new Set(backgroundNames).size, 34);
  assert.equal(getBackgroundFamily("glassFrost"), "glass");
  assert.equal(getBackgroundFamily("paper"), "flat");
  assert.equal(getBackgroundFamily("classic"), "flat");
  assert.match(backgroundTokens("glassFrost", true)["--glass-surface"], /^rgba\(/);
  assert.notDeepEqual(backgroundTokens("glassFrost"), backgroundTokens("glassFrost", true));
  assert.equal(backgroundTokens("paper")["--glass-surface"], undefined);
});

test("white and beige paper are different flat palettes with readable text", () => {
  assert.equal(getBackgroundFamily("white"), "flat");
  assert.equal(getBackgroundFamily("paper"), "flat");
  assert.equal(backgroundTokens("white")["--week-canvas"], "#ffffff");
  const darkWhite = backgroundTokens("white", true);
  assert.equal(darkWhite["--week-canvas"], "#000000");
  assert.notEqual(darkWhite["--week-surface"], darkWhite["--week-canvas"]);
  assert.match(backgroundTokens("paper")["--week-canvas"], /^#[a-f0-9]{6}$/);
  assert.notEqual(backgroundTokens("paper")["--week-canvas"], backgroundTokens("white")["--week-canvas"]);
  for (const name of ["white", "paper"]) for (const dark of [false, true]) {
    const tokens = backgroundTokens(name, dark);
    assert.ok(contrast(tokens["--week-canvas"], tokens["--week-ink"]) >= 4.5);
    assert.ok(contrast(tokens["--week-surface"], tokens["--week-muted"]) >= 4.5);
  }
});

test("the first four glass finishes are visually distinct while remaining translucent", () => {
  const ids = ["glassClear", "glassSilk", "glassPrism", "glassFrost"];
  const rgb = hex => hex.slice(1).match(/../g).map(p => parseInt(p, 16));
  const distance = (a,b) => Math.hypot(...rgb(a).map((v,i)=>v-rgb(b)[i]));
  for (const darkMode of [false, true]) {
    const set = ids.map(name => backgroundTokens(name, darkMode));
    for (const key of ["--glass-filter", "--glass-surface", "--week-canvas", "--glass-content", "--glass-reflection"]) {
      assert.equal(new Set(set.map(x => x[key])).size, 4, key);
    }
    for (let i=0;i<set.length;i++) for(let j=i+1;j<set.length;j++) {
      assert.ok(distance(set[i]["--week-canvas"],set[j]["--week-canvas"]) >= 9, ids[i]+" / "+ids[j]);
      assert.ok(distance(set[i]["--week-surface"],set[j]["--week-surface"]) >= 12, ids[i]+" / "+ids[j]);
    }
    const surfaceAlpha = t => Number(t["--glass-surface"].match(/, ([.0-9]+)\)$/)[1]);
    assert.ok(surfaceAlpha(set[0]) < surfaceAlpha(set[1]));
    assert.match(set[2]["--glass-coat"], /123deg/);
    assert.match(set[3]["--glass-coat"], /155deg/);
    for (const t of set) for (const [a,b] of [["surface","ink"],["surface","muted"],["canvas","ink"],["primary","onPrimary"],["raised","ink"],["floor","ink"]]) {
      assert.ok(contrast(t["--week-"+a],t["--week-"+b]) >= 4.5, a+"/"+b);
    }
  }
});

test("mobile glass samples a smaller blur radius while preserving all finishes", () => {
  const glass = backgroundNames.filter(name => getBackgroundFamily(name) === "glass");
  for (const dark of [false, true]) {
    const seen = new Set();
    for (const name of glass) {
      const tokens=backgroundTokens(name,dark);
      const desktop=tokens["--glass-filter"],mobile=tokens["--glass-mobile-filter"];
      const radius=s=>Number(s.match(/blur\(([.0-9]+)px\)/)[1]);
      assert.ok(radius(mobile)>0&&radius(mobile)<=radius(desktop)*0.46);
      assert.equal(mobile.split("saturate(")[1],desktop.split("saturate(")[1]);
      seen.add(mobile);
    }
    assert.equal(seen.size,new Set(glass.map(name=>backgroundTokens(name,dark)["--glass-filter"])).size);
  }
});

test("glass color roles retain contrast in both modes", () => {
  for (const dark of [false, true]) for (const name of backgroundNames.filter(id => getBackgroundFamily(id) === "glass")) {
    const tokens = backgroundTokens(name,dark);
    for (const [a,b] of [["surface","ink"],["surface","muted"],["primary","onPrimary"],["bloom","onBloom"],["petal","onPetal"],["accent","onAccent"]]) {
      assert.ok(contrast(tokens["--week-"+a],tokens["--week-"+b]) >= 4.5,name+" "+a+"/"+b);
    }
  }
});


test("expressive accents remain crisp on calm backgrounds in both modes", () => {
  const ids = ["limeSlate", "amberNight", "coralAsh", "violetIce"];
  const spread = (hex) => {
    const channels = hex.slice(1).match(/../g).map((n) => parseInt(n, 16));
    return Math.max(...channels) - Math.min(...channels);
  };
  for (const id of ids) for (const dark of [false, true]) {
    const t = backgroundTokens(id, dark);
    assert.ok(contrast(t["--week-spark"], t["--week-onSpark"]) >= 4.5, id);
    assert.ok(contrast(t["--week-primary"], t["--week-raised"]) >= 4.5, id);
    assert.ok(spread(t["--week-canvas"]) <= 22, id);
    assert.ok(spread(t["--week-spark"]) >= 55, id);
  }
});

test("five additional glass finishes retain legibility and distinct material signatures", () => {
  const ids = ["glassPearl", "glassJade", "glassAmber", "glassSmoke", "glassRose"];
  for (const dark of [false, true]) {
    const glassIds = backgroundNames.filter(name => getBackgroundFamily(name) === "glass");
    assert.equal(glassIds.length, 10);
    const all = glassIds.map(id => backgroundTokens(id, dark));
    assert.equal(new Set(all.map(t => t["--glass-filter"])).size, 9); // Frost and Dusk share glass geometry.
    const finishes = ids.map(id => backgroundTokens(id, dark));
    assert.equal(new Set(finishes.map(t => t["--glass-coat"])).size, 5);
    assert.equal(new Set(finishes.map(t => t["--glass-surface"])).size, 5);
    for (const [i,t] of finishes.entries()) {
      assert.match(t["--glass-coat"], /gradient/);
      for (const [a,b] of [["surface","ink"],["canvas","ink"],["surface","muted"],["primary","onPrimary"],["bloom","onBloom"],["petal","onPetal"]]) {
        assert.ok(contrast(t["--week-"+a],t["--week-"+b]) >= 4.5, ids[i]+" "+a+"/"+b+" "+dark);
      }
    }
    assert.equal(backgroundTokens("lagoon",dark)["--glass-coat"],undefined);
    assert.equal(backgroundTokens("glassClear",dark)["--glass-coat"],undefined);
  }
});

test("all glass finishes use restrained sheen and rim opacity in both modes", () => {
  const alpha = value => Number(value.match(/, ([.0-9]+)\)$/)[1]);
  for (const name of backgroundNames.filter(name => getBackgroundFamily(name) === "glass")) {
    for (const dark of [false,true]) {
      const tokens=backgroundTokens(name,dark);
      assert.ok(alpha(tokens["--glass-reflection"]) <= (dark ? 0.10 : 0.19), name);
      assert.ok(alpha(tokens["--glass-edge"]) <= (dark ? 0.19 : 0.50), name);
      assert.ok(alpha(tokens["--glass-reflection"]) < alpha(tokens["--glass-edge"]), name);
    }
  }
});


test("Graphite retains readable selected-day and secondary text on actual role backgrounds", () => {
  for (const dark of [false,true]) {
    const t=backgroundTokens("graphite",dark);
    for (const [a,b] of [["bloom","onBloom"],["bloom","primary"],["surface","muted"],["raised","muted"],["highest","ink"],["canvas","muted"],["petal","onPetal"]]) {
      assert.ok(contrast(t["--week-"+a],t["--week-"+b]) >= 7, `${a}/${b} ${dark}`);
    }
    assert.ok(contrast(t["--week-surface"],t["--week-outline"]) >= 3);
    assert.ok(Math.abs(luminance(t["--week-bloom"])-luminance(t["--week-canvas"])) < .22);
  }
});
