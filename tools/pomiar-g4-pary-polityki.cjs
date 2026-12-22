'use strict';
const ABI='g4r-public/2-W-Rplus';
const cmp=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]<b[i]?-1:1;return 0;};
const risk=v=>[new Set(v.down.map(x=>x.split('/')[1])).size,v.down.length,v.blows.length];
const rank=(x,v)=>[-x.rescue.length,-x.family.length,Number(x.conditional),...risk(x.risk),x.spent,Number(x.id!==v.p4),x.key];
function decision(v,name){
  const rows=v.actions.filter(x=>x.risk!==null);
  const best=pool=>pool.sort((a,b)=>cmp(rank(a,v),rank(b,v)))[0]?.id??v.p4;
  const improve=x=>v.risk!==null&&cmp(risk(x.risk),risk(v.risk))<0;
  if(name==='R+')return best(rows.filter(improve).map(x=>({...x,rescue:[],family:[]})));
  const rescue=rows.filter(x=>x.rescue.some(id=>v.uniqueRescue.includes(id)));
  if(rescue.length)return best(rescue.map(x=>({...x,family:[]})));
  const family=rows.filter(x=>x.earns.some(id=>v.uniqueFamily.includes(id)));
  if(family.length){
    const safe=family.filter(x=>x.risk.down.every(k=>v.risk.down.includes(k)));
    if(safe.length)return best(safe);
    const alternative=rows.filter(x=>x.actualRescue&&x.risk.down.filter(k=>!v.risk.down.includes(k)).length<
      Math.min(...family.map(y=>y.risk.down.filter(k=>!v.risk.down.includes(k)).length)));
    return best(alternative.length?alternative:family);
  }
  return best(rows.filter(x=>improve(x)&&x.keepRescue&&x.keepFamily));
}
function copy(board,changes={}){
  return {...Object.fromEntries(Object.keys(board).filter(k=>k!=='seed').map(k=>[k,board[k]])),
    units:board.units.map(u=>({...u,equipment:{...u.equipment}})),...changes};
}
function position(e,b,c){
  const g=copy(b),u=g.units.find(x=>x.id===c.actor);
  if(!u)return null;
  const p=e.A.preview(b,c);
  switch(c.type){
    case 'move':case 'pasteMove':case 'return':
      if(c.type!=='return')Object.assign(u,p.after);
      u.at=c.to;g.active=c.actor;
      if(c.type!=='return'&&p.breakAway&&e.C.moving(g))g.fordWithdrawal=true;
      return {g,spent:0};
    case 'disengage':Object.assign(u,p.after);u.at=c.to;break;
    case 'guard':Object.assign(u,p.after);u.guarding=true;u.escortRound=g.round;break;
    case 'relieve':{
      const t=g.units.find(x=>x.id===c.target);
      [u.at,t.at]=[t.at,u.at];Object.assign(u,p.after);u.guarding=true;t.guarding=false;break;
    }
    case 'rescue':{
      const t=g.units.find(x=>x.id===c.target);t.at=null;t.saved=true;t.hp=1;t.injury='wound';break;
    }
    case 'attack':
      // The target's wound/position after an attack is not public before rolling.
      return null;
    default:return null;
  }
  u.ready=false;g.active=null;delete g.fordWithdrawal;
  return {g,spent:1};
}
function threat(e,b){
  const g=copy(b,{side:'enemy',active:null,fordWithdrawal:false});
  const down=new Set(),blows=new Set();
  const add=(q,c)=>{
    const p=e.A.preview(q,c),id=c.actor+'/'+c.target;
    blows.add(id);if(['full','graze'].some(k=>p.odds[k]>0&&p.effects[k].down))down.add(id);
  };
  for(const c of e.A.legal(g)){
    if(c.type==='attack')add(g,c);
    else if(['move','pasteMove','return'].includes(c.type)){
      const {g:q}=position(e,g,c);
      for(const a of e.A.legal(q))if(a.type==='attack')add(q,a);
    }
  }
  return {down:[...down].sort(),blows:[...blows].sort()};
}
function projection(e,b,view,legal){
  const g=copy(b);
  const limit=e.field.mission(g).limit,risk=threat(e,g);
  const terminal=g.round===limit?e.C.preview(g).flatMap(f=>{
    const x=f.choices.find(z=>!z.reason)||f.choices.find(z=>z.reason==='escort'||z.reason==='enemy');
    return x&&e.C.bank.includes(x.at)?[{id:f.no+'/'+x.at,at:x.at,foe:x.foe??null,reason:x.reason??null}]:[];
  }):[];
  const rescues=legal.filter(c=>c.type==='rescue');
  const key=c=>[c.type,c.actor??'',c.target??'',c.to??''].join('/');
  const candidates=[];
  function assess(first,after,last,id){
    const g=after?.g, rescue=last.type==='rescue'?[last.target]:[];
    const family=g?e.C.preview(g).flatMap(f=>{
      const x=f.choices.find(z=>!z.reason);
      return x&&terminal.some(t=>t.id===f.no+'/'+x.at)?[f.no+'/'+x.at]:[];
    }):[];
    // A legal strike at a real blocker is a conditional crossing only. Keep
    // ward status separate, and never remove the blocker from the risk board.
    if(last.type==='attack'){
      const state=first===last?b:position(e,b,first)?.g;
      if(state){const p=e.A.preview(state,last), covered=e.C.explain(state);
        if(['full','graze'].some(k=>p.odds[k]>0&&p.effects[k].down))
          for(const f of terminal)if(f.foe===last.target&&covered[f.at]?.covered)family.push(f.id);
      }
    }
    const kept=g?e.A.legal(g).filter(c=>c.type==='rescue'&&(g.active===c.actor||rescues.some(r=>r.actor===c.actor&&r.target===c.target))).map(c=>c.target):[];
    const keepRescue=rescues.every(c=>rescue.includes(c.target)||kept.includes(c.target));
    const keepFamily=terminal.every(t=>family.includes(t.id));
    const riskAfter=g?threat(e,g):(last.type==='attack'?risk:null);
    candidates.push({id,actor:first.actor,key:key(first)+'/'+key(last)+'/'+id,immediate:first===last,
      family,earns:family.filter(id=>terminal.some(t=>t.id===id&&t.reason)),conditional:last.type==='attack',rescue,actualRescue:rescue.length>0||rescues.some(c=>kept.includes(c.target)),keepRescue,keepFamily,spent:after?.spent??1,risk:riskAfter});
  }
  for(let i=0;i<legal.length;i++){
    const c=legal[i],after=position(e,g,c),id=view.options[i].id;
    if(after?.spent===0){
      for(const next of e.A.legal(after.g))if(next.actor===c.actor)
        assess(c,position(e,after.g,next),next,id);
    }else assess(c,after,c,id);
  }
  const uniq=(id,rs,k)=>new Set(rs.filter(x=>x[k].includes(id)).map(x=>x.actor)).size===1;
  return {api:ABI,p4:view.p4,risk,actions:candidates,
    uniqueRescue:[...new Set(candidates.flatMap(c=>c.rescue))].filter(id=>uniq(id,candidates,'rescue')),
    uniqueFamily:terminal.map(t=>t.id).filter(id=>uniq(id,candidates,'earns'))};
}
module.exports={ABI,projection,decision,position,threat};
