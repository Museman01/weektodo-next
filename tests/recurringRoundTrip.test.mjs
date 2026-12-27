import test from "node:test";
import assert from "node:assert/strict";
import rrule from "rrule";
import {recurrenceRuleFields, recurrenceUntilDate, displayRecurrenceUntil, monthDayValues} from "../src/helpers/recurringForm.mjs";
const {RRule,rrulestr}=rrule;
const keys=rule=>rule.all().map(date=>date.toISOString().slice(0,10));
test("explicit mixed and last monthly days survive serialization and form reopening",()=>{
 const start=new Date("2027-01-15T00:00:00Z");
 for(const [bymonthday, expected] of [
  [[15,-1],["2027-01-15","2027-01-31","2027-02-15","2027-02-28"]],
  [[-1],["2027-01-31","2027-02-28","2027-03-31","2027-04-30"]],
 ]) {
   const r=new RRule({freq:RRule.MONTHLY,dtstart:start,bymonthday,count:4});
   const decoded=recurrenceRuleFields(rrulestr(r.toString()),"6");
   assert.equal(decoded.frequency,"6");
   assert.deepEqual(monthDayValues(decoded.monthDays),bymonthday);
   const rebuilt=new RRule({freq:RRule.MONTHLY,dtstart:start,bymonthday:monthDayValues(decoded.monthDays),count:4});
   assert.deepEqual(keys(rebuilt),expected);
 }
 for(const freq of [RRule.MONTHLY,RRule.YEARLY,RRule.WEEKLY]) {
   const r=new RRule({freq,dtstart:start,count:4});
   assert.equal(recurrenceRuleFields(rrulestr(r.toString())).frequency,String(freq));
 }
 const weekdayRule=new RRule({freq:RRule.WEEKLY,dtstart:start,byweekday:[RRule.MO,RRule.TU,RRule.WE,RRule.TH,RRule.FR],count:4});
 assert.equal(recurrenceRuleFields(rrulestr(weekdayRule.toString()),"4").frequency,"4");
 assert.equal(recurrenceRuleFields(rrulestr(weekdayRule.toString()),"5").frequency,"5");
});
test("date-only bounds include the last day and reopen independently of local timezone",()=>{
 const oldTZ=process.env.TZ;
 try {
  for(const tz of ["Asia/Shanghai","UTC","America/Los_Angeles"]) {
   process.env.TZ=tz;
   const start=new Date("2026-12-31T00:00:00Z"),until=recurrenceUntilDate("2027-01-02");
   const rule=new RRule({freq:RRule.DAILY,dtstart:start,until});
   const decoded=rrulestr(rule.toString());
   assert.deepEqual(keys(decoded),["2026-12-31","2027-01-01","2027-01-02"]);
   assert.equal(displayRecurrenceUntil(decoded.options.until),"2027-01-02");
   const legacy=new Date(2027,0,2);
   assert.equal(displayRecurrenceUntil(legacy),"2027-01-02");
  }
 } finally { if(oldTZ===undefined)delete process.env.TZ;else process.env.TZ=oldTZ; }
});
