import {useEffect,useRef,useState} from 'react';
import type {Dispatch,SetStateAction} from 'react';
import {buildTournamentTreeRequest,buildTournamentSolveRequest} from '@river-poker-lab/core';
import type {SolverDraft,TournamentTreeContext,FixedResponsePolicy,ResponseProfile} from '@river-poker-lab/core';
import {apiClient} from '@river-poker-lab/web-kit';
import {RESPONSE_ACTIONS,uniform,passive,tournamentExample} from '../lib/tournamentTree';
import type {TournamentWorkspace,TournamentForm} from '../lib/tournamentTree';
import {Card} from './Card';
const num=(v:number|null|undefined)=>v==null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:4}).format(v);
const pct=(v:number|null|undefined)=>v==null?'—':`${(v*100).toFixed(2)}%`;
export function TournamentTreePanel({street,draft,onSource,state,setState,blocked}:{street:'flop'|'turn'|'river';draft:SolverDraft;onSource:(draft:SolverDraft)=>void;state:TournamentWorkspace;setState:Dispatch<SetStateAction<TournamentWorkspace>>;blocked:boolean}){
  const {form}=state,solving=form.mode==='solve',key=JSON.stringify({street,draft,form}),analysis=state.result?.key===key?state.result.analysis:null;
  const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),request=useRef<AbortController|null>(null),currentKey=useRef(key);
  currentKey.current=key;
  useEffect(()=>{request.current?.abort();setBusy(false);setError(null);return()=>request.current?.abort();},[key]);
  function update(change:Partial<TournamentForm>){request.current?.abort();setState(s=>({...s,form:{...s.form,...change},result:null,selected:0}));}
  function profile(p:number,change:Partial<ResponseProfile>){update({profiles:form.profiles.map((v,i)=>i===p?{...v,...change}:v)});}
  async function compare(){
    request.current?.abort();const controller=new AbortController();request.current=controller;setError(null);setBusy(true);
    try{
      const tournament:TournamentTreeContext={fieldConfirmed:form.fieldConfirmed as true,handStartStacks:form.starting.map(s=>s.trim()?Number(s):NaN),otherPlayers:form.outside.map(p=>({name:p.name,stack:p.stack.trim()?Number(p.stack):NaN})),payouts:form.payouts.split(',').map(s=>s.trim()?Number(s):NaN),eliminationRule:'starting-stack-split'};
      const started=Date.now();
      let data;
      if(solving){
        data=await apiClient.solveTournamentTree(buildTournamentSolveRequest(draft,tournament,form.iterations,street),{signal:controller.signal});
      }else{
      const policy:FixedResponsePolicy={confirmed:form.policyConfirmed as true,players:form.profiles.map((p,i)=>({...p,combos:JSON.parse(form.overrides[i])}))};
      const input=buildTournamentTreeRequest(draft,tournament,policy,street);
      data=await apiClient.compareTournamentTree(input,{signal:controller.signal});
      }
      // Give quick calculations the same visible half-second feedback as other workspaces.
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,500-(Date.now()-started))));
      if(!controller.signal.aborted&&currentKey.current===key)setState(s=>({...s,result:{key,analysis:data.analysis},selected:0}));
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Cannot compare tournament actions.');}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  const node=analysis?.tree[state.selected]||analysis?.tree[0],value=analysis?.nodes[node?.id??0];
  const path=[];if(analysis&&node){let current=node;while(true){path.unshift(current);if(current.parentId===null)break;current=analysis.tree[current.parentId];}}
  const choose=(id:number)=>setState(s=>({...s,selected:id}));
  return <details className="tournament-comparison river-node" open={state.open} onToggle={e=>{const open=e.currentTarget.open;setState(s=>s.open===open?s:{...s,open});}}>
    <summary>Tournament decisions · ICM · {street}</summary>
    <p>Use the cards, ranges, pot, stacks behind and bet sizes above. Choose between solving an ICM strategy and comparing actions against fixed responses.</p>
    <button className="secondary-button" onClick={()=>{request.current?.abort();const example=tournamentExample(street);onSource(example.draft);setState(example.workspace);}}>Load ICM bubble example</button>
    <p className="field-help">The example replaces the worksheet above. {street==='flop'?'Explore the flop and turn on a three-player bubble.':'Compare a profitable chip call with its expected prize value on a three-player bubble.'}</p>
    <h3>Remaining tournament field</h3>
    <div className="river-settings">{form.starting.map((s,i)=><label className="field-label" key={i}>{draft.players[i]?.name||`Player ${i+1}`} · HAND-START STACK<input aria-label={`ICM player ${i+1} hand-start stack`} value={s} onChange={e=>update({starting:form.starting.map((v,j)=>i===j?e.target.value:v)})}/></label>)}<label className="field-label">REMAINING PRIZES · DESCENDING<input aria-label="ICM remaining prizes" placeholder="50, 30, 20, 0" value={form.payouts} onChange={e=>update({payouts:e.target.value})}/></label></div>
    <p className="field-help">Use actual stacks at the start of the hand. Hand-start minus current behind, summed for the two players, must equal the starting pot. Only these two players may have funded this pot. Add every other remaining player below; their stacks stay fixed. Up to nine players total. No bounties or rake.</p>
    {form.outside.map((p,i)=><div className="icm-outside-row" key={i}><label className="field-label">OUTSIDE PLAYER<input aria-label={`Outside player ${i+1} name`} value={p.name} onChange={e=>update({outside:form.outside.map((v,j)=>i===j?{...v,name:e.target.value}:v)})}/></label><label className="field-label">STACK<input aria-label={`Outside player ${i+1} stack`} value={p.stack} onChange={e=>update({outside:form.outside.map((v,j)=>i===j?{...v,stack:e.target.value}:v)})}/></label><button className="text-button" aria-label={`Remove outside player ${i+1}`} onClick={()=>update({outside:form.outside.filter((_,j)=>i!==j)})}>Remove</button></div>)}
    <button className="secondary-button" disabled={form.outside.length>=7} onClick={()=>update({outside:[...form.outside,{name:`Outside ${form.outside.length+1}`,stack:''}]})}>Add outside player</button>
    <label className="icm-confirm"><input type="checkbox" checked={form.fieldConfirmed} onChange={e=>update({fieldConfirmed:e.target.checked})}/>I included the entire remaining field, actual hand-start stacks and remaining payouts.</label>
    <label className="field-label">Tournament analysis<select value={form.mode} onChange={e=>update({mode:e.target.value==='solve'?'solve':'compare'})}>
      <option value="compare">Compare fixed responses</option><option value="solve">Solve ICM strategy</option>
    </select></label>
    {solving?<label className="field-label">ICM strategy iterations<input type="number" min="10" max="100" value={form.iterations} onChange={e=>update({iterations:e.target.value})}/></label>:<>
    <h3>Fixed response assumptions</h3><p className="field-help">Weights from 0 to 100 normalize over legal actions at each decision, separately for each configured size. Zero excludes an action. All-in weights apply to effective all-in bets/raises; calling an all-in uses Call. The response model uses the street and private combo.</p>
    {form.profiles.map((p,i)=><details key={i}><summary>{draft.players[i]?.name} · response weights</summary><button className="text-button" onClick={()=>profile(i,{flop:uniform(),turn:uniform(),river:uniform()})}>Uniform test weights</button><button className="text-button" onClick={()=>profile(i,{flop:passive(),turn:passive(),river:passive()})}>Check / call only</button>{(['flop','turn','river'] as const).slice(['flop','turn','river'].indexOf(street)).map(s=><fieldset key={s}><legend>{s} weights</legend><div className="icm-weight-grid">{RESPONSE_ACTIONS.map(action=><label className="field-label" key={action}>{action}<input aria-label={`${i===0?'OOP':'IP'} ${s} ${action} weight`} type="number" min="0" max="100" value={p[s]?.[action]??0} onChange={e=>profile(i,{[s]:{...p[s],[action]:e.target.value===''?0:Number(e.target.value)}})}/></label>)}</div></fieldset>)}<details><summary>Advanced · physical-combo overrides</summary><p className="field-help">JSON array, e.g. [{`{"cards":["Ah","Ac"],"river":{"check":1,"call":1}}`}]. An override replaces all weights on that street for the matching compatible combo.</p><textarea aria-label={`Player ${i+1} combo response overrides`} rows={4} value={form.overrides[i]} onChange={e=>update({overrides:form.overrides.map((v,j)=>i===j?e.target.value:v)})}/></details></details>)}
    <label className="icm-confirm"><input type="checkbox" checked={form.policyConfirmed} onChange={e=>update({policyConfirmed:e.target.checked})}/>I accept these fixed responses as assumptions for this comparison.</label></>}
    <button className="primary-button" disabled={busy||blocked||!form.fieldConfirmed||(!solving&&!form.policyConfirmed)} onClick={compare}>{busy?'Evaluating ICM outcomes…':solving?'Solve tournament strategy':'Compare tournament actions'}</button>
    {busy&&<p role="status" className="icm-computing"><span className="icm-spinner" aria-hidden="true"/>Evaluating terminal stacks and expected prizes…</p>}{blocked&&<p className="inline-note">Finish or cancel the active cash calculation first.</p>}{error&&<p role="alert" className="validation-note">{error}</p>}
    {analysis&&node&&value&&<section className="solver-report" aria-label="ICM comparison result"><h3>{analysis.strategy?'Iterative ICM strategy':'Fixed-policy ICM comparison'}</h3><p>{analysis.privateDeals} private pairs · {analysis.scenarios} exact scenarios · {analysis.uniqueOutcomes} terminal stack vectors · {analysis.runtimeMs} ms</p><p className="inline-note">{analysis.strategy?'Strategy frequencies are approximate. Best-response gains show how much each player could improve independently within this tree.':'Preferred actions maximize expected prizes under the supplied responses.'}</p>
      {analysis.strategy&&<div className="river-outcome-wrap"><table className="river-outcome">
        <caption>{analysis.strategy.iterations} iterations · unilateral best responses · prize units</caption>
        <thead><tr><th>Player</th><th>Strategy EV</th><th>Best response</th><th>Gain</th></tr></thead>
        <tbody>{analysis.strategy.unilateralResponses.map(r=><tr key={r.player}><th>{analysis.field.players[r.player].name}</th><td>{num(r.profilePrize)}</td><td>{num(r.bestResponsePrize)}</td><td>{num(r.gain)}</td></tr>)}</tbody>
      </table></div>}
      <div className="river-toolbar"><button className="secondary-button" onClick={()=>choose(0)}>ICM root</button><button className="secondary-button" disabled={!analysis.tree.some(n=>n.street===street&&n.actor===0&&(n.toCall??0)>0)} onClick={()=>{const n=analysis.tree.find(n=>n.street===street&&n.actor===0&&(n.toCall??0)>0);if(n)choose(n.id);}}>Inspect OOP facing a bet</button></div>
      <section className="river-node" aria-label="Selected ICM node"><nav className="river-breadcrumb" aria-label="ICM action path">{path.map(n=><button className="text-button" key={n.id} onClick={()=>choose(n.id)}>{n.parentId===null?'ICM start':n.incoming}</button>)}</nav><h4>{node.street} · {node.kind==='decision'?`${analysis.field.players[node.actor!].name} to act`:node.kind==='chance'?`Reveal ${node.dealStreet??"river"}`:'Terminal award'}</h4><div className="river-board">{node.board.map((c,i)=><Card key={i} value={c} small/>)}</div><p>Pot {num(node.pot)} · reached {pct(value.reachProbability)} · to call {num(node.toCall??0)}</p>
      {value.reachProbability===0&&<p className="validation-note">Zero-reach path: no observed aggregate EV or preferred action. Available combo values are counterfactual.</p>}
      {value.actions&&<><p>Reference: {value.actions[value.referenceAction!].label}. Chip EV is net from {street} start; prize EV is absolute expected prize value.</p><div className="river-outcome-wrap"><table className="river-outcome"><caption>Actions · prize units and chips are different measures</caption><thead><tr><th>Action</th><th>Policy mix</th><th>ICM EV</th><th>Δ prize</th><th>Chip EV</th><th>Δ chips</th><th>Under these responses</th></tr></thead><tbody>{value.actions.map((a,i)=><tr key={i}><th><button className="text-button" onClick={()=>choose(node.actions[i].nodeId)}>{a.label}</button></th><td>{pct(a.frequency)}</td><td>{num(a.prizeEv)}</td><td>{num(a.deltaPrize)}</td><td>{num(a.chipNet)}</td><td>{num(a.deltaChips)}</td><td>{value.preferredActions?.includes(i)?'Preferred':''}</td></tr>)}</tbody></table></div>
      <details><summary>Own-combo values and reached range</summary><div className="river-outcome-wrap"><table className="river-outcome"><thead><tr><th>Combo</th><th>Reached range</th><th>Status</th>{value.actions.map((a,i)=><th key={i}>{a.label} · mix / prize EV / chip EV</th>)}</tr></thead><tbody>{value.combos?.map(c=><tr key={c.cards.join('')}><th>{c.cards.join(' ')}</th><td>{pct(c.conditionalProbability)}</td><td>{c.valueKind}</td>{c.frequencies.map((f,i)=><td key={i}>{pct(f)} / {num(c.prizeEv[i])} / {num(c.chipNet[i])}</td>)}</tr>)}</tbody></table></div></details></>}
      {node.kind==='chance'&&<div className="turn-runouts">{node.actions.map(a=><div key={a.nodeId}><Card small value={a.card!} label={`ICM inspect ${node.dealStreet??"river"} ${a.card}`} onClick={()=>choose(a.nodeId)}/><small>{pct((node.dealStreet==="turn"?value.turnProbabilities:value.riverProbabilities)?.find(r=>r.card===a.card)?.probability)}</small></div>)}</div>}
      <details><summary>Expected prizes · entire field</summary><div className="river-outcome-wrap"><table className="river-outcome"><thead><tr><th>Player</th><th>Profile EV</th>{value.actions?.map((a,i)=><th key={i}>{a.label} forced</th>)}</tr></thead><tbody>{analysis.field.players.map((p,i)=><tr key={i}><th>{p.name}</th><td>{num(value.expectedPrizes[i])}</td>{value.actions?.map((a,j)=><td key={j}>{num(a.expectedPrizes[i])}</td>)}</tr>)}</tbody></table></div><p>Total prizes: {num(analysis.field.totalPrize)}. Outside chip stacks stay fixed, but their expected prizes can change.</p></details></section>
      <details><summary>Model and limits</summary><ul>{analysis.notes.map(n=><li key={n}>{n}</li>)}</ul></details></section>}
    <p className="field-help">Completed worksheets stay available while navigating this session. Leaving this page cancels a pending ICM comparison. Changing inputs invalidates its result.</p>
  </details>;
}
