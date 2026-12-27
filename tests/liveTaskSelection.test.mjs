import {test} from "node:test";
import assert from "node:assert/strict";
import {findLiveTaskIndex} from "../src/helpers/liveTaskSelection.mjs";
test("live drawer task selection only rebinds a unique exact record and rejects missing or ambiguous rows",()=>{
 const a={text:"A",listId:"x",checked:false},b={text:"B",listId:"x",checked:false};
 const prior=[a];
 assert.equal(findLiveTaskIndex([b,a],prior,a),1);
 assert.equal(findLiveTaskIndex([b,{...a}],prior,a),1);
 assert.equal(findLiveTaskIndex([],prior,a),-1);
 assert.equal(findLiveTaskIndex(undefined,prior,a),-1);
 assert.equal(findLiveTaskIndex([{...a},{...a}],prior,a),-1);
 assert.equal(findLiveTaskIndex([{...a}],[a,{...a}],a),-1);
 assert.equal(findLiveTaskIndex([{...a,text:"Edited elsewhere"}],prior,a),-1);
});
