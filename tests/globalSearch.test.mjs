import assert from "node:assert/strict";
import test from "node:test";
import { indexedDB } from "fake-indexeddb";
import { findSearchTaskIndex, mobileSearchTarget, isSearchDay, makeSearchIndex, makeSearchIndexIncremental, plannerShortcut, readStoredTaskLists, readStoredTaskList, searchWorkspace, rankWorkspace, createWorkspaceRanker, filterWorkspaceRanked, workspaceSearchPage, searchContextLabels } from "../src/helpers/globalSearch.mjs";

const fixture = [
  ["20261216", [{ text: "Ship résumé", desc: "Check with Casey", checked: true }, { text: "Send plan", desc: "Invoice" }]],
  ["20370109", [{ text: "Update address", desc: "Use this new contact" }]],
  ["project", [{ text: "Review draft", desc: "Legal feedback on contract" }]],
  ["removed", [{ text: "Must not be searchable" }]],
];
const lists = [{ listId: "project", listName: "Project" }, { listId: "empty", listName: "Empty list" }];

test("workspace search reads case-insensitive titles, notes, dates and empty lists", () => {
  const index = makeSearchIndex(fixture, lists);
  const pick = text => searchWorkspace(index, text).results;
  assert.equal(pick("ＲÉＳＵＭÉ")[0].checked, true);
  assert.equal(pick("casey")[0].teaser, "Check with Casey");
  assert.equal(pick("2037-01-09")[0].title, "Update address");
  assert.equal(pick("project contract")[0].title, "Review draft");
  assert.equal(pick("empty list")[0].kind, "list");
  assert.equal(pick("must not")[0], undefined);
  assert.equal(isSearchDay("20260229"), false);
});

test("jump resolves the exact row after a known order changes and rejects ambiguous copies", () => {
  const result = searchWorkspace(makeSearchIndex(fixture, lists), "resume").results[0];
  const tasks = fixture[0][1];
  assert.equal(findSearchTaskIndex(tasks, result), 0);
  assert.equal(findSearchTaskIndex([...tasks].reverse(), result), 1);
  assert.equal(findSearchTaskIndex([tasks[1], tasks[0], tasks[0]], result), -1);
  assert.equal(findSearchTaskIndex([{ ...tasks[0], text: "Changed" }], result), -1);
});

test("the read-only cursor sees off-screen records but never opens another workspace", async () => {
  const open = id => new Promise((resolve, reject) => {
    const req = indexedDB.open(id, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("todo_lists");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const fill = (db, records) => new Promise((resolve, reject) => {
    const tx = db.transaction("todo_lists", "readwrite");
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    for (const [id, list] of records) tx.objectStore("todo_lists").put(list, id);
  });
  const real = await open("workspace-search-real");
  const demo = await open("workspace-search-demo");
  try {
    await fill(real, fixture);
    await fill(demo, [["20261216", [{ text: "Sample fixture only" }]]]);
    const results = makeSearchIndex(await readStoredTaskLists(real), lists);
    assert.equal(searchWorkspace(results, "update address").total, 1);
    assert.equal(searchWorkspace(results, "sample fixture").total, 0);
  } finally { real.close(); demo.close(); }
});

test("refreshing a selected result reads the exact current list without recreating a missing list", async () => {
  const db = await new Promise((resolve,reject) => {
    const request = indexedDB.open("workspace-search-refresh",1);
    request.onupgradeneeded = () => request.result.createObjectStore("todo_lists");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const prior = {text:"Earlier"}, fresh = {text:"Added in another tab"};
    await new Promise((resolve,reject)=>{
      const tx=db.transaction("todo_lists","readwrite");
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      tx.objectStore("todo_lists").put([prior,fresh],"project");
    });
    const snapshot=makeSearchIndex(await readStoredTaskLists(db),lists);
    const result=searchWorkspace(snapshot,"Added in another tab").results[0];
    assert.equal(findSearchTaskIndex([prior],result),-1);
    assert.equal(findSearchTaskIndex(await readStoredTaskList(db,"project"),result),1);
    assert.equal(await readStoredTaskList(db,"deleted"),null);
    assert.deepEqual((await readStoredTaskLists(db)).map(([id])=>id),["project"]);
  } finally { db.close(); }
});

test("shortcuts are deliberate and do not interfere while editing", () => {
  const search = { key: "k", ctrlKey: true, metaKey: false, target: { closest: () => null } };
  assert.equal(plannerShortcut(search), "search");
  assert.equal(plannerShortcut({ ...search, key: "Enter", ctrlKey: false, metaKey: true, shiftKey: true }), "quickAdd");
  for (const props of [
    { repeat: true }, { altKey: true }, { isComposing: true }, { ctrlKey: true, metaKey: true },
    { shiftKey: true }, { target: { closest: () => ({}) } },
  ]) assert.equal(plannerShortcut({ ...search, ...props }), null);
});

test("mobile search opens today, the actual week date, and a custom list directly", () => {
  const lists = [{ listId: "project", listName: "Project" }];
  assert.deepEqual(mobileSearchTarget({ kind: "task", id: "20261227" }, "20261227", lists), { view: "today", id: "20261227" });
  assert.deepEqual(mobileSearchTarget({ kind: "task", id: "20370109" }, "20261227", lists), { view: "week", id: "20370109" });
  assert.deepEqual(mobileSearchTarget({ kind: "list", id: "project" }, "20261227", lists), { view: "lists", id: "project" });
  assert.deepEqual(mobileSearchTarget({ kind: "task", id: "project" }, "20261227", lists), { view: "lists", id: "project" });
  assert.equal(mobileSearchTarget({ kind: "task", id: "removed" }, "20261227", lists), null);
});

test("search filters count all matches before slicing ranked results",()=>{
 const records=makeSearchIndex([["20261216",[
  ...Array.from({length:72},(_,i)=>({text:"Shared pending "+i,checked:false})),
  ...Array.from({length:64},(_,i)=>({text:"Shared completed "+i,checked:true})),
 ]]], [{listId:"shared-list",listName:"Shared list"}]);
 const all=searchWorkspace(records,"shared");
 assert.deepEqual(all.counts,{all:137,pending:72,completed:64,lists:1});
 assert.equal(all.total,137);assert.equal(all.results.length,60);
 const completed=searchWorkspace(records,"shared",undefined,"completed");
 assert.deepEqual(completed.counts,all.counts);
 assert.equal(completed.total,64);assert.ok(completed.results.every(row=>row.checked&&row.kind==="task"));
 assert.equal(completed.results.length,60);
 const list=searchWorkspace(records,"shared",undefined,"lists");
 assert.equal(list.total,1);assert.equal(list.results[0].kind,"list");
 const empty=searchWorkspace(records,"missing",undefined,"pending");
 assert.deepEqual(empty.counts,{all:0,pending:0,completed:0,lists:0});
});

test("subtask matches resolve their parent, preserve title ranking and completion filters", () => {
  const stored = [["20261216", [
    { text: "Draft proposal", subTaskList: [{ text: "Review budget sheet", checked: true }, { text: "Send attachments" }, { text: "Review budget draft" }] },
    { text: "Review budget", subTaskList: [] },
    { text: "Another task", checked: true, subTaskList: [{ text: "Review budget" }] },
    { text: "Unrelated", subTaskList: [{ text: "" }, null] },
  ]], ["deleted", [{ text: "Removed parent", subTaskList: [{ text: "Review budget" }] }]]];
  const index = makeSearchIndex(stored, []);
  const result = searchWorkspace(index, "review budget");
  assert.deepEqual(result.counts, {all: 3, pending: 2, completed: 1, lists: 0});
  assert.equal(result.results[0].title, "Review budget");
  const parent = result.results.find(row => row.title === "Draft proposal");
  assert.equal(parent.subtaskTeaser, "Review budget sheet");
  assert.equal(parent.subtaskChecked, true);
  assert.equal(findSearchTaskIndex(stored[0][1], parent), 0);
  assert.equal(searchWorkspace(index, "proposal attachments").results[0].subtaskTeaser, "Send attachments");
  assert.equal(searchWorkspace(index, "budget attachments").total, 1);
  assert.equal(searchWorkspace(index, "review budget", undefined, "completed").results[0].title, "Another task");
  assert.equal(searchWorkspace(index, "removed parent").total, 0);
});

test("large ranked queries can page through every match without reranking or rendering more than 60", () => {
 const stored = [["20300101", Array.from({length: 20000}, (_,i) => ({
   text: i % 4 === 0 ? "Budget entry " + i : "Archive " + i,
   checked: i % 3 === 0, desc: "notes " + i, subTaskList: [{text: "Review " + i}],
 }))]];
 const index = makeSearchIndex(stored,[{listId:"budget",listName:"Budget"}]);
 const ranked = rankWorkspace(index, "budget");
 assert.equal(ranked.total,5001);
 assert.equal(ranked.counts.all,5001);
 const first = workspaceSearchPage(ranked);
 assert.equal(first.results[0].kind,"list");
 assert.equal(first.results.length,60);
 const last = workspaceSearchPage(ranked,9999);
 assert.equal(last.page,83);assert.equal(last.offset,4980);assert.equal(last.results.length,21);
 const keys=[];for(let p=0;p<first.pages;p++) {
  const page=workspaceSearchPage(ranked,p);
  assert.ok(page.results.length<=60);
  keys.push(...page.results.map(row=>row.kind+":"+row.id+":"+row.index));
  assert.deepEqual(page.counts,ranked.counts);
 }
 assert.equal(new Set(keys).size,5001);
 assert.equal(keys.length,5001);
 const completed = rankWorkspace(index,"budget","completed");
 assert.equal(completed.counts.all,5001);
 assert.ok(workspaceSearchPage(completed,1).results.every(row=>row.checked));
 assert.equal(workspaceSearchPage(rankWorkspace(index,"missing"),99).page,0);
});

test("an optional task scope ranks and counts only the exact selected day or list before pagination", () => {
  const stored = [
    ["20261216", Array.from({length:65},(_,i)=>({text:"Shared task "+i,checked:i%2===0}))],
    ["20261217", [{text:"Shared task 0"}]],
    ["project", [{text:"Shared task 0"},{text:"Shared task 1",checked:true}]],
    ["other", [{text:"Shared task 0"}]],
  ];
  const index=makeSearchIndex(stored,[{listId:"project",listName:"Shared"},{listId:"other",listName:"Shared"}]);
  const dated=rankWorkspace(index,"shared","all","20261216");
  assert.deepEqual(dated.counts,{all:65,pending:32,completed:33,lists:0});
  assert.equal(workspaceSearchPage(dated,1).results.length,5);
  assert.ok(dated.rows.every(row=>row.id==="20261216"&&row.kind==="task"));
  const custom=rankWorkspace(index,"shared","completed","project");
  assert.deepEqual(custom.counts,{all:2,pending:1,completed:1,lists:0});
  assert.equal(custom.total,1);assert.equal(custom.rows[0].id,"project");
  assert.equal(rankWorkspace(index,"shared","all","missing").total,0);
  assert.equal(rankWorkspace(index,"shared").total,71);
  assert.equal(rankWorkspace(index,"shared").counts.lists,2);
});


test("search context labels format each distinct date only once and retain localised status and time", () => {
  const results = [
    { kind: "task", dated: true, context: "2032-01-03", time: "09:00" },
    { kind: "task", dated: true, context: "2032-01-03", checked: true },
    { kind: "task", dated: true, context: "2032-01-04" },
    { kind: "task", context: "收件箱", checked: true },
    { kind: "list" },
  ];
  const calls = [];
  const labels = searchContextLabels(results, date => {
    assert.equal(date.getHours(), 12);
    calls.push(date.getDate());
    return `1月${date.getDate()}日`;
  }, { list: "清单", pending: "待办", completed: "已完成" });
  assert.deepEqual(labels, ["1月3日 · 09:00 · 待办", "1月3日 · 已完成", "1月4日 · 待办", "收件箱 · 已完成", "清单"]);
  assert.deepEqual(calls, [3, 4]);
});


test("incremental indexing preserves result order and yields between bounded slices, with cancellation", async()=>{
  const stored=[["20261216",Array.from({length:1000},(_,i)=>({text:i%13===0?"":"Task "+i,desc:"notes",checked:i%2===0,subTaskList:[{text:"Child "+i}]}))],...fixture];
  let yields=0;
  const result=await makeSearchIndexIncremental(stored,lists,{maxRows:100,now:()=>0,yieldControl:async()=>{yields++}});
  assert.deepEqual(result,makeSearchIndex(stored,lists));assert.ok(yields>=10);
  let cancelled=false,steps=0;
  const stopped=await makeSearchIndexIncremental(stored,lists,{maxRows:20,now:()=>0,cancelled:()=>cancelled,yieldControl:async()=>{steps++;cancelled=true}});
  assert.equal(stopped,null);assert.equal(steps,1);
  let tinyYields=0;
  assert.deepEqual(await makeSearchIndexIncremental(fixture,lists,{now:()=>0,yieldControl:async()=>{tinyYields++}}),makeSearchIndex(fixture,lists));
  assert.equal(tinyYields,0);
});

test("default search scheduler preserves records and permits a timer cancellation", async()=>{
  const stored=[["20261216",Array.from({length:200},(_,i)=>({text:"Task "+i}))]];
  assert.deepEqual(await makeSearchIndexIncremental(stored,[],{maxRows:20}),makeSearchIndex(stored,[]));
  let cancelled=false;
  setTimeout(()=>{cancelled=true},0);
  assert.equal(await makeSearchIndexIncremental(stored,[],{maxRows:20,cancelled:()=>cancelled}),null);
  const original=globalThis.MessageChannel;
  try {
    globalThis.MessageChannel=undefined;
    assert.deepEqual(await makeSearchIndexIncremental(stored,[],{maxRows:20}),makeSearchIndex(stored,[]));
  } finally { globalThis.MessageChannel=original; }
});

test("completion filtering reuses the full ranked set without examining archive text again", ()=>{
  const stored=[["20261216",Array.from({length:1000},(_,i)=>({
    text:i%4===0?"Shared "+i:"Archive "+i,checked:i%3===0,desc:"notes",
    subTaskList:[{text:i%11===0?"Shared child":"Other"}]
  }))],...fixture];
  const index=makeSearchIndex(stored,[...lists,{listId:"shared-list",listName:"Shared"}]);
  for(const scope of [null,"20261216","project"])for(const query of ["shared","Shared child","missing",""]){
    const ranked=rankWorkspace(index,query,"all",scope);
    for(const filter of ["pending","completed","lists"]){
      const expected=ranked.rows.filter(row=>(row.kind==="list"?"lists":row.checked?"completed":"pending")===filter);
      const filtered=filterWorkspaceRanked(ranked,filter);
      assert.deepEqual(filtered.rows,expected);
      assert.equal(filtered.total,ranked.counts[filter]);
      assert.equal(filtered.counts,ranked.counts);
      assert.deepEqual(workspaceSearchPage(filtered),workspaceSearchPage(rankWorkspace(index,query,filter,scope)));
    }
    assert.equal(filterWorkspaceRanked(ranked,"all"),ranked);
    assert.equal(filterWorkspaceRanked(ranked,"unknown"),ranked);
  }
});

test("incremental query narrowing matches fresh ranking across edits, scope, Unicode, and index replacement", ()=>{
  const words=["Résumé alpha","alpha résumé","beta budget","预算复核","ＡＢＣ","ab,c","alpha","beta","budget","review"];
  let seed=723;const random=n=>{seed=(1664525*seed+1013904223)>>>0;return seed%n};
  const stored=[["20261216",Array.from({length:500},(_,i)=>({
    text:words[random(words.length)]+" "+i,desc:words[random(words.length)],
    checked:!!random(2),subTaskList:[{text:words[random(words.length)]}]
  }))],["project",Array.from({length:60},(_,i)=>({text:words[random(words.length)]+" "+i}))]];
  const index=makeSearchIndex(stored,[{listId:"project",listName:"alpha"}]);
  const ranker=createWorkspaceRanker();
  const queries=["","a","al","alp","alpha","alpha r","alpha ré","résumé alpha","alpha","beta","预算","预算复","预","Ａ","ＡＢ","ABC","ab,","ab,c","review budget","budget review","review","no match","no matching"];
  let query="",scope=null;
  for(let i=0;i<1000;i++){
    if(i%3===0) query=queries[random(queries.length)];
    else if(i%3===1)query+=words[random(words.length)].slice(0,random(4));
    else query=query.slice(0,-1);
    if(i%11===0)scope=[null,"20261216","project"][random(3)];
    const activeIndex=i%17===0?index.slice():index;
    if(i%23===0)ranker.clear();
    const actual=ranker.rank(activeIndex,query,scope);
    assert.deepEqual(actual,rankWorkspace(activeIndex,query,"all",scope));
  }
});

test("a stale identical search result cannot resolve to a different surviving duplicate",()=>{
 const same={text:"Identical task",checked:false},anchor={text:"Anchor"},tasks=[same,anchor,{...same}];
 const results=searchWorkspace(makeSearchIndex([["project",tasks]],lists),"Identical task").results;
 assert.equal(results.length,2);
 assert.equal(results[0].listSignatures,results[1].listSignatures,"one shared ordered proof");
 assert.equal(findSearchTaskIndex(tasks,results[0]),0);
 assert.equal(findSearchTaskIndex(tasks,results[1]),2);
 assert.equal(findSearchTaskIndex([anchor,{...same}],results[0]),-1);
 assert.equal(findSearchTaskIndex([same,{text:"Changed anchor"},{...same}],results[1]),-1);
 const fresh=searchWorkspace(makeSearchIndex([["project",[anchor,same]]],lists),"Identical task").results[0];
 assert.equal(findSearchTaskIndex([anchor,same],fresh),1);
 assert.equal(findSearchTaskIndex([same,anchor],fresh),0);
 assert.equal(findSearchTaskIndex([anchor,same,{...same}],fresh),-1);
});

test("quick capture link identifies the exact saved occurrence from an immutable snapshot",()=>{
 const twin={text:"Same",checked:false},anchor={text:"Between",checked:false};
 const snapshot=[twin,anchor,{...twin}];
 const result={kind:"task",captureIndex:2,captureRow:{...twin},captureSnapshot:JSON.stringify(snapshot)};
 assert.equal(findSearchTaskIndex(snapshot,result),2);
 assert.equal(findSearchTaskIndex([twin,anchor],result),-1);
 const unique={text:"Unique",checked:false},proof={kind:"task",captureIndex:1,captureRow:unique,captureSnapshot:JSON.stringify([anchor,unique])};
 assert.equal(findSearchTaskIndex([unique,anchor],proof),0);
 assert.equal(findSearchTaskIndex([anchor],proof),-1);
});
