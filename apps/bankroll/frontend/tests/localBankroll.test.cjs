const test = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {createLocalBankrollHandler} = require("../src/lib/localBankroll.cjs");
function storage() { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) }; }
async function call(handler,path="/bankroll",method="GET",body={}) {
  const r = await handler(path,{method,body:JSON.stringify(body)});
  return [r.status, await r.json()];
}
test("separate browsers, persistence across reload, editing and removal",async()=>{
  const first=storage(), second=storage();
  let a=createLocalBankrollHandler(first); const b=createLocalBankrollHandler(second);
  assert.equal((await call(a))[1].bankroll,null);
  assert.equal((await call(a,"/bankroll","PUT",{currency:"ILS",openingBalance:10000}))[0],200);
  const id=randomUUID(), entry={id,kind:"cash",date:"2026-12-22",buyIn:2000,cashOut:3000};
  assert.equal((await call(a,"/bankroll/entries","POST",entry))[1].bankroll.balance,11000);
  assert.equal((await call(a,"/bankroll/entries","POST",entry))[1].bankroll.entries.length,1);
  a=createLocalBankrollHandler(first);
  assert.equal((await call(a))[1].bankroll.balance,11000);
  assert.equal((await call(b))[1].bankroll,null);
  assert.equal((await call(a,"/bankroll/entries/"+id,"PUT",{...entry,cashOut:4000}))[1].bankroll.balance,12000);
  assert.equal((await call(a,"/bankroll/entries/"+id,"DELETE"))[1].bankroll.balance,10000);
  assert.equal((await call(a,"/bankroll","PUT",{currency:"USD",openingBalance:0}))[0],409);
});
test("failed storage does not report saved",async()=>{
  const a=createLocalBankrollHandler({getItem:()=>null,setItem:()=>{throw Error("quota");}});
  assert.equal((await call(a,"/bankroll","PUT",{currency:"ILS",openingBalance:10000}))[0],503);
});
