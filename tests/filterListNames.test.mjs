import { test } from "node:test";
import assert from "node:assert/strict";
import { filterListNames } from "../src/helpers/filterListNames.mjs";

test("list name filter preserves manual order and matches multi-term Latin, full-width and Chinese names", () => {
  const lists = [
    {listId:"1",listName:"Ｒｅｓｅａｒｃｈ 北部"},
    {listId:"2",listName:"Café"},
    {listId:"3",listName:"Research 南部"},
    {listId:"4",listName:"北部 Research"},
    {listId:"5",listName:""},
  ];
  assert.equal(filterListNames(lists,"  "),lists);
  assert.deepEqual(filterListNames(lists,"research 北部").map(l=>l.listId),["1","4"]);
  assert.deepEqual(filterListNames(lists,"CAFE").map(l=>l.listId),["2"]);
  assert.deepEqual(filterListNames(lists,"未命名","未命名清单").map(l=>l.listId),["5"]);
  assert.deepEqual(filterListNames(lists,"no match"),[]);
  assert.deepEqual(lists.map(l=>l.listId),["1","2","3","4","5"]);
});
