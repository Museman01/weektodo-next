import assert from "node:assert/strict";
import test from "node:test";
import { createMobileDateLabeler } from "../src/helpers/mobileDateLabels.mjs";
import { dayAt } from "../src/helpers/calendarGrid.mjs";

const styles = { long: { weekday: "long", month: "long", day: "numeric" }, short: { weekday: "short" }, date: { year: "numeric", month: "short", day: "numeric" } };
test("mobile date label cache preserves civil-day formats in both locales, even across years and leap days", () => {
  for (const locale of ["en", "zh-CN"]) {
    const label = createMobileDateLabeler(locale);
    for (const [id,y,m,d] of [["20261231",2026,11,31],["20270101",2027,0,1],["20280229",2028,1,29],["20280301",2028,2,1],["00990102",99,0,2]]) {
      for (const [style,opts] of Object.entries(styles)) {
        const expected = new Intl.DateTimeFormat(locale,opts).format(dayAt(y,m,d));
        assert.equal(label(id,style),expected);
        assert.equal(label(id,style),expected);
      }
    }
    // More than the bounded capacity, then revisit a date.
    for(let i=0;i<100;i++){
      const date=dayAt(2030,0,i+1);
      const key=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("");
      assert.equal(label(key),new Intl.DateTimeFormat(locale,styles.long).format(date));
    }
    assert.equal(label("20261231"),new Intl.DateTimeFormat(locale,styles.long).format(dayAt(2026,11,31)));
  }
  assert.notEqual(createMobileDateLabeler("en")("20261231"),createMobileDateLabeler("zh-CN")("20261231"));
});
