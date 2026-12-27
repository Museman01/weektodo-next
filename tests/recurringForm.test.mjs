import test from "node:test";
import assert from "node:assert/strict";
import {recurrenceFormError,monthDayValues} from "../src/helpers/recurringForm.mjs";
const base={frequency:"5",interval:1,weekdays:{tue:true},monthDays:"1,15",endType:"",startDate:"2026-12-27"};
test("custom recurrence rejects missing or invalid settings",()=>{
 assert.equal(recurrenceFormError(base),null);
 for(const interval of ["",0,-1,1.5,"not a number"]) assert.equal(recurrenceFormError({...base,interval}),"repeatIntervalError");
 assert.equal(recurrenceFormError({...base,weekdays:{tue:false}}),"repeatWeekdayError");
 assert.equal(recurrenceFormError({...base,frequency:"6",monthDays:"1,32"}),"repeatMonthDayError");
 assert.equal(recurrenceFormError({...base,endType:"ocurrences",count:0}),"repeatCountError");
 assert.equal(recurrenceFormError({...base,endType:"untilDate",untilDate:"2026-12-26"}),"repeatEndDateError");
 assert.equal(recurrenceFormError({...base,endType:"untilDate",untilDate:"2027-02-30"}),"repeatEndDateError");
 assert.equal(recurrenceFormError({...base,endType:"untilDate",untilDate:"2027-02-28"}),null);
 assert.equal(recurrenceFormError({...base,frequency:"",interval:0}),null);
});
test("month days retain valid end-of-month values and deduplicate",()=>{
 assert.deepEqual(monthDayValues("1, 2, -1, 1"),[1,2,-1]);
 for(const value of ["", "1,,3","0","-32","1.5","2abc"]) assert.equal(monthDayValues(value),null);
});
