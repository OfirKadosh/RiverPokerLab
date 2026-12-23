const test=require("node:test");
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {createLocalHomeCashHandler}=require("../src/lib/localHomeCash.cjs");
function storage(){const map=new Map();return{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}}
async function call(handler,path="/home-cash",method="GET",body={}){const r=await handler(path,{method,body:JSON.stringify(body)});return[r.status,await r.json()]}
test("local game persists after reload, settles and remains invisible to another browser",async()=>{
 const first=storage(),second=storage();let a=createLocalHomeCashHandler(first);const b=createLocalHomeCashHandler(second);
 const id=randomUUID(), setup={id,name:"Test game",buyIn:5000,chipsPerBuyIn:100};
 assert.equal((await call(a,"/home-cash","POST",setup))[0],201);
 assert.equal((await call(b))[1].active,null);
 const path="/home-cash/"+id+"/actions";
 let version=0;
 async function action(type,fields={}){const body={id:randomUUID(),version,type,...fields};const [status,data]=await call(a,path,"POST",body);assert.equal(status,200,JSON.stringify(data));version=data.game.version;return data.game;}
 const p1=(await action("add-player",{name:"One"})).players[0].id;
 const p2=(await action("add-player",{name:"Two"})).players[1].id;
 await action("entry",{playerId:p1});
 await action("entry",{playerId:p2});
 a=createLocalHomeCashHandler(first);
 assert.equal((await call(a))[1].active.version,version);
 assert.equal((await call(b,path,"POST",{id:randomUUID(),version,type:"cancel-empty"}))[0],404);
 const closed=await action("close",{stacks:{[p1]:150,[p2]:50}});
 assert.equal(closed.settlement.collected,10000);
 assert.equal(closed.settlement.players[0].payout,7500);
 const history=(await call(a,"/home-cash/history"))[1];
 assert.equal(history.games[0].id,id);
 assert.equal((await call(b,"/home-cash/history"))[1].games.length,0);
 assert.equal((await call(b,"/home-cash/history/"+id))[0],404);
});
test("storage failure stays explicit",async()=>{
 const a=createLocalHomeCashHandler({getItem:()=>null,setItem:()=>{throw Error("quota");}});
 assert.equal((await call(a,"/home-cash","POST",{id:randomUUID(),name:"test",buyIn:100,chipsPerBuyIn:1}))[0],503);
});
