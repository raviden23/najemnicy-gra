'use strict';

const {deployment,wheelPath,countOpposition,oppositionLimit}=require('../battle/core.cjs');
const rules = require('../shared/rules.cjs');
const gear = require('../battle/data/gear.json');
const skills = require('../shared/skills.json');
const region = require('./data/region.json');
const company = require('./data/company.json');
const origins = require('./data/origins.json');
const contracts = require('./data/contracts.json');
const market = require('./data/market.json');
const pl = require('./pl.json');
const relief = require('./rescue.cjs');
const enlist = require('./recruit.cjs');
const platform = require('./home.cjs');

const FORMAT = 'najemnicy.campaign';
const VERSION = 11;
const Quay=require('./quay.cjs');
const growthData=require('./data/growth.json');
const learned=u=>growthData.skills.find(id=>u.skills.includes(id));
const skillOf=cmd=>cmd.skill===undefined?'relay':cmd.skill;
const wards=require('./wards.cjs');
const layout=require('../platform/layout.cjs');
const workshop={armorId:'shell',gold:3,brine:2};
const RULESET = 1;
const DATASET = 11;
const stats = ['skill', 'alert', 'endurance', 'resolve'];
const fields = ['face', 'hair', 'skin', 'tint'];
const lookLimits = [5, 7, 4, 5];
const marks = ['carried', 'rescued', 'returned', 'handed', 'hurt', 'held', 'fought'];
const lootIds = ['buckle', 'salvage', 'rations'];
const own = (o,k) => Object.hasOwn(o,k);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const int = (value,min,max) => Number.isSafeInteger(value) && value >= min && value <= max;
const uint = x => int(x,0,0xffffffff);
const copy = value => JSON.parse(JSON.stringify(value));
const keyBy = list => Object.fromEntries(list.map(x => [x.id,x]));
const contractById = keyBy(contracts);
const inList = (items,list) => Array.isArray(items) && items.length <= list.length &&
  new Set(items).size === items.length && items.every(x => list.includes(x));
const sum = list => list.reduce((total,x) => total + x,0);

function fail(code) {
  const err = new Error(pl.errors[code] || pl.errors.INVALID_RESULT);
  err.code = code;
  throw err;
}
const requireWhen = (condition,code) => {if (!condition) fail(code);};

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (!object(value)) return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}
function battleKey(state,draft) {
  const payload = canonical([state.name, state.serials.battle, state.completed.map(x => x.battleId), draft]);
  const key = [rules.derive(state.seed,payload),rules.derive((state.seed ^ 0x9e3779b9) >>> 0,payload)]
    .map(x => x.toString(16).padStart(8,'0')).join('');
  return 'bt-' + state.serials.battle + '-' + key;
}

function person(id, seed) {
  const source = enlist.source(id);
  const base = source.stats || Object.fromEntries(
    stats.map(k => {
      return [k,enlist.roll(source,id,k,seed)];
    })
  );
  return {
    id, name:source.name, origin:source.origin, look:copy(source.look),
    hp:rules.maxHp(base), injury:null, dead:false, stats:copy(base),
    equipment:{...source.equipment,durability:gear.armors[source.equipment.armorId].durability},
    wage:source.wage, skills:[], startSlot:source.slot, xp:0
  };
}
function neatName(value) {
  requireWhen(typeof value === 'string', 'INVALID_NAME');
  const name = value.trim().replace(/\s+/gu,' ').normalize('NFC');
  requireWhen(name.length >= 1 && name.length <= 48 && !/[\u0000-\u001f\u007f]/u.test(name),'INVALID_NAME');
  return name;
}
const Jobs=()=>require('../platform/jobs.cjs');
function create({name,seed,homeMode='mobile',stewardship=false,growth='history',settlement='crew'}={}) {
  requireWhen(settlement==='legacy'||settlement==='crew','HOUSE_MODE');
  requireWhen(settlement!=='crew'||growth==='history','GROWTH_MODE');
  requireWhen(platform.validMode(homeMode),'HOUSE_MODE');
  requireWhen(growthData.modes.includes(growth),'GROWTH_MODE');
  requireWhen(typeof stewardship==='boolean','WARD_AGREEMENT');
  name = neatName(name);
  requireWhen(uint(seed),'INVALID_SEED');
  return {
    name, seed, growth, format:VERSION, hour:company.startHour, quay:Quay.initial(1),
    fordFromBattle:settlement==='crew'?1:null,
    fordGroupsFromBattle:settlement==='crew'?1:null,maryna:null,
    serials:{battle:0}, companyId:company.id, partyId:company.partyId, homeId:company.homeId,
    home:platform.initial(region.home,homeMode,settlement), h2:wards.initial(stewardship), place:region.home, gold:company.gold, rations:company.rations, arrears:0, renown:0,
    roster:keyBy(company.starting.map(id => person(id,seed))),
    trials:{}, rescue:{attempts:0,introduced:0,localRecruits:null,dynamic:[],grantPending:false},
    cargo:{buckle:0,salvage:0},
    dispositions:{sold:{buckle:0,salvage:0},lessons:[],training:[],crafted:0,abandonedLessons:0},
    travel:null, paused:true, undertaking:null, pending:null, completed:[], report:null
  };
}

function allLiving(state) {
  return Object.values(state.roster).filter(unit => !unit.dead && unit.hp > 0)
    .sort((a,b) => a.startSlot - b.startSlot || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
function living(state){return allLiving(state).filter(u=>!state.home?.crew.includes(u.id)&&Quay.outside(state)!==u.id);}
function latest(state) {return state.completed.at(-1) || null;}
function record(state,id) {return state.completed.find(entry => entry.offerId === id);}
function reserveRecruits(state) {return enlist.candidateList(state);}
function inCrisis(state) {
  const normal=contracts.filter(o=>!record(state,o.id)&&(!o.after||record(state,o.after)));
  if(!normal.length)return false;
  const squad=living(state).length;
  // A patient can cover the last missing place only here and now, never
  // the forecast arrival of somebody still in care or a distant traveller.
  const ready=Quay.canCollect(state)&&squad===company.minimumSquad-1;
  const need=Math.max(0,company.minimumSquad-squad-Number(ready));
  const currentMealSize=allLiving(state).length+Number(state.maryna==='joined');
  // An obliterated company can ask for a local crew immediately even when
  // the empty roster could technically travel home without provisions.
  if(squad===0&&!platform.dockedAt(state,state.place)&&state.rescue.localRecruits!==state.place)return true;
  const cargo=state.cargo.buckle*market.items.buckle.price+state.cargo.salvage*market.items.salvage.price;
  const canPlan=(location,hour,gold,rations,saleValue=cargo)=>{
    const town=platform.dockedAt(state,location), local=town||state.rescue.localRecruits===location;
    if(need&&!local)return false;
    const prices=reserveRecruits(state).filter(id=>town||company.candidateWaves.relief.includes(id)||enlist.dynamicMatch(id))
      .map(id=>enlist.source(id).cost).sort((a,b)=>a-b);
    if(prices.length<need)return false;
    const rent=sum(prices.slice(0,need)), unitPrice=town?market.items.rations.price:market.roadRationPrice;
    const available=gold+(local?saleValue:0)-rent;
    if(available<0)return false;
    return normal.some(o=>{
      const step=route(location,o.location);
      const meals=Math.floor((hour+step.hours)/company.rationsEveryHours)-Math.floor(hour/company.rationsEveryHours);
      return Math.max(0,meals*(currentMealSize+need)-rations)*unitPrice<=available;
    });
  };
  if(canPlan(state.place,state.hour,state.gold,state.rations))return false;
  if(!state.home.travel&&state.place!==state.home.place){
    const path=route(state.place,state.home.place), bill=upkeep(state,path.hours);
    const price=Math.max(0,bill.rations-state.rations)*market.roadRationPrice;
    const proceeds=state.rescue.localRecruits===state.place?cargo:0;
    // Pay with coins if possible. If the local recruiter buys an item, sell
    // whole items before departure and don't count those items again at home.
    const alternatives=proceeds?[0,Math.min(1,state.cargo.buckle)*market.items.buckle.price,
      Math.min(1,state.cargo.salvage)*market.items.salvage.price,proceeds]:[0];
    if(alternatives.some(sale=>price<=state.gold+sale && canPlan(state.home.place,state.hour+path.hours,
      Math.max(0,state.gold+sale-price-bill.gold),Math.max(0,state.rations-bill.rations),cargo-sale)))return false;
  }
  return true;
}
function offer(state,id) {
  if (relief.isRescueId(id)){
    const assistance=relief.job(state,inCrisis(state)||state.undertaking?.offerId===id);
    return assistance?.id===id ? assistance:null;
  }
  if (typeof id !== 'string' || !own(contractById,id)) return null;
  const item = contractById[id];
  if (record(state,id)) return null;
  const source = item.after ? record(state,item.after) : null;
  if (item.after && !source) return null;
  return {...item,earlyUntil:item.earlyBonus ? (source?.hour ?? company.startHour) + item.earlyHours : null};
}
function offers(state) {return [...contracts.map(item => offer(state,item.id)).filter(Boolean),...(inCrisis(state)?[relief.job(state,true)]:[])];}

// Fixed map edges; time can be walked in a single call but all upkeep crossings still apply.
function route(from,to) {
  if (!own(region.locations,from) || !own(region.locations,to)) return null;
  if (from === to) return {hours:0,path:[from]};
  const best = new Map([[from,{hours:0,path:[from]}]]);
  const open = new Set([from]);
  while (open.size) {
    const current = [...open].sort((a,b) => best.get(a).hours - best.get(b).hours ||
      (a<b?-1:a>b?1:0))[0];
    open.delete(current);
    if (current === to) return best.get(current);
    const prev = best.get(current);
    for (const edge of region.roads) {
      const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null;
      if (!next) continue;
      const hours = prev.hours + edge.hours;
      if (!best.has(next) || hours < best.get(next).hours) {
        best.set(next,{hours,path:[...prev.path,next]});
        open.add(next);
      }
    }
  }
  return null;
}
function upkeep(state,hours) {
  const end = state.hour + hours;
  const crossings = per => Math.floor(end/per) - Math.floor(state.hour/per);
  const squad = allLiving(state);
  return {
    gold:crossings(company.wagesEveryHours) * sum(squad.map(u=>u.wage)),
    rations:crossings(company.rationsEveryHours) * (squad.length+Number(state.maryna==='joined'))
  };
}
function hoursForBattle(rounds,rescue=false){
  return Math.max(rescue?company.rescue.stepHours:1,Math.ceil(rounds/3));
}
function advance(state,hours) {
  const bill = upkeep(state,hours);
  const paid = Math.min(state.gold,bill.gold);
  const foodCredit = Math.max(0,bill.rations-state.rations);
  state.gold -= paid;
  state.rations = Math.max(0,state.rations - bill.rations);
  state.arrears += bill.gold - paid + foodCredit * market.foodCreditPerRation;
  state.hour += hours;
  Quay.advance(state,hours);
  platform.advance(state,hours,(id,skill)=>learn(state,id,skill,"paid"),route);
  return {gold:paid,rations:bill.rations,unpaid:bill.gold-paid,...(foodCredit?{foodCredit}:{})};
}
function journey(state,to) {
  const way = state.travel?.to===to ? {hours:state.travel.duration-state.travel.elapsed,path:[state.travel.from,to]} : route(state.place,to);
  requireWhen(way,'NO_ROUTE');
  return {...way,...upkeep(state,way.hours)};
}
function available(state,id) {
  const next = offer(state,id);
  requireWhen(next,'NO_OFFER');
  return next;
}
function startJourney(state,to,way) {
  // Wage shortfalls accrue as transparent arrears rather than blocking an escape route.
  requireWhen(state.rations >= way.rations,'INSUFFICIENT_RATIONS');
  if (way.hours) {
    state.travel = {from:state.place,to,path:way.path,duration:way.hours,elapsed:0};
    state.paused = false;
  } else {
    state.travel = null;
    state.paused = true;
  }
}
function atHome(state) {
  return platform.meet(state);
}
// A brief reunion while a regular job is accepted is a muster only.
// Do not widen platform.meet: it unlocks paid repairs, trade, lessons and stores.
function canMuster(s) {
  return !!(s.home.jobs && s.undertaking && own(contractById,s.undertaking.offerId) &&
    !s.pending && !s.travel && platform.dockedAt(s,s.place) &&
    contractById[s.undertaking.offerId].location===s.place);
}
function assertCrewHere(s){requireWhen(atHome(s)||canMuster(s),'NOT_HERE');}
function assertHome(state) {requireWhen(atHome(state),'NOT_HERE');}
function canHireHere(state) {
  return !state.travel && !state.undertaking && !state.pending &&
    (atHome(state)||state.rescue.localRecruits===state.place);
}
function hirePrice(id) {return enlist.source(id).cost;}
function availableRecruitIds(state){return reserveRecruits(state).filter(id=>atHome(state)||(company.candidateWaves.relief.includes(id)||enlist.dynamicMatch(id)));}
function obtainSlot(state,preferred) {
  const taken=new Set(living(state).map(u=>u.startSlot));
  if(!taken.has(preferred))return preferred;
  return Array.from({length:8},(_,i)=>i).find(i=>!taken.has(i));
}
function getUnit(state,id) {
  requireWhen(typeof id==='string' && own(state.roster,id) && !state.roster[id].dead,'BAD_UNIT');
  requireWhen(Quay.outside(state)!==id,'IN_BOAT');
  return state.roster[id];
}
function experienced(state,id,skill){
 return state.completed.some(entry=>{
   const job=contractById[entry.offerId],unit=entry.units.find(u=>u.id===id&&!u.dead);
   if(!job||!unit||entry.progress.done<1)return false;
   return skill==='relay'?job.missionId==='ford'&&entry.units.filter(u=>!u.dead).length>=2:
     (job.missionId==='ford'||job.missionId==='toll')&&unit.marks.includes('held');
 });
}
function learners(state){
 return state.growth==='promotion'?[]:allLiving(state).filter(unit=>unit.id!==Quay.outside(state)&&!learned(unit)&&growthData.skills.some(skill=>state.growth==='practice'||experienced(state,unit.id,skill)));
}
function skillReason(state,unit,skill){
 if(!growthData.skills.includes(skill))return 'BAD_SKILL';
 if(state.home.work.lesson?.id===unit.id)return 'DECK_BUSY';
 if(learned(unit))return 'ALREADY_LEARNED';
 return null;
}
function actionable(state,jobId,service) {
  const job=offer(state,jobId);
  if(!job) return null;
  const viaHome=!!service;
  if(viaHome&&state.home.travel)return null;
  const outward=route(viaHome?state.home.place:state.place,job.location);
  const inbound=viaHome?route(state.place, state.home.place):{hours:0};
  if(!outward||!inbound)return null;
  const hours=inbound.hours+(service?.hours||0)+outward.hours;
  const when=state.hour+hours;
  const base=route(state.place,job.location);
  const earned=job.earlyUntil!==null && when<=job.earlyUntil;
  const baseline=job.earlyUntil!==null && state.hour+base.hours<=job.earlyUntil;
  return {offerId:jobId,name:job.name,hours,when,viaHome,...upkeep(state,hours),
    bonus:earned?job.earlyBonus:0,lost:baseline&&!earned?job.earlyBonus:0};
}
function nextSteps(state) {
  const open=offers(state), injured=living(state).filter(p=>p.hp<10||p.injury);
  const candidates=learners(state);
  return {
    atHome:atHome(state),
    candidates:copy(candidates),
    injured:copy(injured),
    train:open.map(o=>actionable(state,o.id,company.lesson)),
    heal:open.map(o=>actionable(state,o.id,company.clinic)),
    direct:open.map(o=>actionable(state,o.id,null)),
    buckle:state.cargo.buckle,
    cargo:copy(state.cargo),
    canTrain:state.cargo.buckle>0&&candidates.length>0,
    lesson:copy(company.lesson), clinic:copy(company.clinic)
  };
}
function adviceFor(state,cmd) {
  const lesson=cmd.type==='train';
  const service=lesson ? company.lesson : company.clinic;
  const unit=getUnit(state,cmd.id);
  const amount = upkeep(state,service.hours),skill=skillOf(cmd);
  const reason = !atHome(state) ? 'NOT_HERE' :
    lesson && state.growth==='promotion' ? 'GROWTH_MODE' :
    lesson && skillReason(state,unit,skill) ? skillReason(state,unit,skill) :
    lesson && state.growth==='history' && !experienced(state,unit.id,skill) ? (skill==='relieve'?'NO_HOLD':'NOT_LEARNER') :
    lesson && !state.cargo.buckle ? 'NO_BUCKLE' :
    !lesson && unit.hp>=10 && !unit.injury ? 'NO_HEAL' :
    state.gold<service.cost+amount.gold ? 'INSUFFICIENT_FUNDS' :
    state.rations<amount.rations ? 'INSUFFICIENT_RATIONS' : null;
  return {
    unitId:unit.id, skill, cost:service.cost,hours:service.hours,...amount,reason,
    value:lesson?market.items.buckle.price:0,
    terms:offers(state).map(o=>actionable(state,o.id,service))
  };
}
function learn(state,id,skill,method,teacher){
  state.dispositions.lessons.push(id);
  state.dispositions.training.push({id,skill,method,...(teacher?{teacher}:{})});
  state.roster[id].skills.push(skill);
}
function growthQuote(state,cmd){
 const unit=getUnit(state,cmd.id),skill=skillOf(cmd);
 const finish=why=>({skill,hours:cmd.type==='mentor'?growthData.mentorHours:0,gold:0,upkeep:cmd.type==='mentor'?upkeep(state,growthData.mentorHours):{gold:0,rations:0},reason:why});
 if(cmd.type==='promote')return finish(state.growth!=='promotion'?'GROWTH_MODE':state.travel||state.undertaking?'DEPARTED':
   skillReason(state,unit,skill)||(unit.xp<1?'NO_XP':null));
 if(state.growth!=='history'||state.home.jobs)return finish('GROWTH_MODE');
 if(!platform.meet(state))return finish('NOT_HOME');
 const teacher=getUnit(state,cmd.teacher);
 if(!platform.status(state).active.includes('yard')||state.home.work.lesson)return finish('DECK_BUSY');
 if(unit.id===teacher.id||state.home.crew.includes(unit.id)===state.home.crew.includes(teacher.id)||learned(teacher)!==skill)return finish('NO_MENTOR');
 const bill=upkeep(state,growthData.mentorHours);
 return finish(skillReason(state,unit,skill)||(state.gold<bill.gold?'INSUFFICIENT_FUNDS':state.rations<bill.rations?'INSUFFICIENT_RATIONS':null));
}
function deckQuote(state,cmd){
  const base={gold:0,hours:0,upkeep:{gold:0,rations:0}};
  if(!platform.meet(state))return {...base,reason:'NOT_HOME'};
  if(cmd.kind==='yard'&&cmd.op==='remove'&&state.home.work.lesson)return {...base,reason:'DECK_BUSY'};
  try {
    const proposal=layout.propose(state.home.deck,cmd), {gold,hours}=proposal.cost;
    const bill=upkeep(state,hours);
    return {gold,hours,upkeep:bill,reason:state.gold<gold+bill.gold?'INSUFFICIENT_FUNDS':
      state.rations<bill.rations?'INSUFFICIENT_RATIONS':null};
  }catch(error){return {...base,reason:error.code??'DECK_LAYOUT'};}
}
function productQuote(state,cmd){
  const m=platform.status(state), h=state.home;
  if(!m.meeting)return {reason:'NOT_HOME'};
  if(h.jobs&&(cmd.type==='forgeArmor'||cmd.type==='assignPaste'||cmd.type==='housePolicy'))return {reason:'HOUSE_JOBS'};
  if(cmd.type==='yardTrain'){
    if(!m.active.includes('yard')||h.work.lesson||!h.crew.includes(cmd.id))return {reason:'DECK_BUSY'};
    const lesson=adviceFor(state,{type:'train',id:cmd.id,skill:cmd.skill});
    // Paid once now; provisions and wages are then paid on the shared timeline.
    return {gold:lesson.cost,hours:lesson.hours,reason:lesson.reason==='INSUFFICIENT_RATIONS'?null:
      lesson.reason==='INSUFFICIENT_FUNDS'&&state.gold>=lesson.cost?null:lesson.reason};
  }
  if(cmd.type==='forgeArmor'){
    const unit=getUnit(state,cmd.id);
    const old=unit.equipment.armorId, before=gear.armors[old];
    const allowance=Math.floor((market.armors[old]??8)*market.armorResalePct*unit.equipment.durability/(100*before.durability));
    return {...workshop,allowance,reason:!m.active.includes('forge')?'DECK_BUSY':
      !state.cargo.salvage||h.stock.brine<workshop.brine?'NO_MATERIALS':state.gold<workshop.gold?'INSUFFICIENT_FUNDS':null};
  }
  return {reason:null};
}
function repairCost(unit){
  return (gear.armors[unit.equipment.armorId].durability-unit.equipment.durability)*market.repairPerPoint;
}
function repairSquadQuote(state){
  const repairs=living(state).map(u=>({id:u.id,cost:repairCost(u)})).filter(r=>r.cost>0);
  const cost=sum(repairs.map(r=>r.cost));
  return {repairs,cost,reason:!atHome(state)?'NOT_HERE':repairs.length<2?'NO_REPAIR_SQUAD':state.gold<cost?'INSUFFICIENT_FUNDS':null};
}
function gearKind(kind) {
  requireWhen(kind==='armor'||kind==='weapon','BAD_EQUIPMENT');
  return kind==='armor'?{stock:gear.armors,pre:'armorId',prices:market.armors,pct:market.armorResalePct}:
    {stock:gear.weapons,pre:'weaponId',prices:market.weapons,pct:market.weaponResalePct};
}
function gearQuote(state,cmd) {
  const unit=getUnit(state,cmd.id), set=gearKind(cmd.kind), before=unit.equipment[set.pre];
  requireWhen(typeof cmd.gearId==='string' && own(set.prices,cmd.gearId),'BAD_EQUIPMENT');
  const def=set.stock[before];
  const condition=cmd.kind==='armor'?unit.equipment.durability:def.durability??1;
  const full=def.durability??1;
  const allowance=Math.floor((set.prices[before]??(before==='shell'?8:0))*set.pct*condition/(100*full));
  return {cost: Math.max(0,set.prices[cmd.gearId]-allowance),allowance,price:set.prices[cmd.gearId],unchanged:before===cmd.gearId};
}
function swapSlots(state, unit, slot) {
  requireWhen(int(slot,0,7),'BAD_SLOT');
  const previous=living(state).find(other=>other.id!==unit.id&&other.startSlot===slot);
  if(previous)previous.startSlot=unit.startSlot;
  unit.startSlot=slot;
}
function watchPost(s,job){
  return !!(s.home.jobs&&s.home.mode==='mobile'&&platform.dockedAt(s,job.location));
}
function scout(s,job,input){
  if(!s.home.jobs||job.rescue)return null;
  const house=watchPost(s,job);
  const available=u=>u&&!u.dead&&!u.injury&&u.skills.includes('keen');
  const spotter=input.units.find(available);
  // A co-located scout may brief the company from camp. No slot shuffle,
  // invisible promotion or long-distance report. A paid lesson or protected
  // medical progress locks the person, even with that work temporarily off.
  const present=atHome(s)||canMuster(s);
  const local=present&&s.home.crew.find(id=>available(s.roster[id])&&
    s.home.work.lesson?.id!==id&&!s.home.jobs.care[id]);
  const inReach=s.place===job.location || region.roads.some(r=>
    r.from===s.place&&r.to===job.location||r.to===s.place&&r.from===job.location);
  const observer=house?'home':!s.travel&&inReach?(spotter?.id||local||null):null;
  const track=wheelPath(job.id);
  if(!observer&&(!track||s.home.mode!=='mobile'))return null;
  // A moving household can't serve as a post en route. Its schedule is a
  // forecast, never an entitlement to use a later battlefield entrance.
  const dest=s.home.travel?.to;
  const eta=dest===job.location?s.hour+s.home.travel.duration-s.home.travel.elapsed:null;
  const trip=track&&s.home.mode==='mobile'&&!house&&!dest?platform.quote(s,job.location,route):null;
  const travelCost=trip?{hours:trip.hours,fuel:trip.fuel,onHand:s.home.fuel}:null;
  return {observer,house,enemyId:input.enemyId,formation:observer?deployment(input):[],travelCost,
    wheel:s.home.mode==='mobile'?track:null,eta};
}
function begin(state,withHouse=false) {
  const duty = state.undertaking;
  requireWhen(duty && !state.travel,'NO_ARRIVAL');
  const job = available(state,duty.offerId);
  requireWhen(job.location === state.place,'NO_ARRIVAL');
  const squad = job.rescue ? relief.crew(job.id) : living(state);
  requireWhen(job.rescue||squad.length >= company.minimumSquad,'NEED_RECRUIT');
  duty.early=job.earlyUntil!==null&&state.hour<=job.earlyUntil;
  const input = {
    offerId:job.id, battleSeed:rules.derive(state.seed,'offer:'+job.id),
    missionId:job.missionId, terrainId:job.terrainId, enemyId:job.enemyId,
    units:squad.map(({id,look,name,hp,injury,stats,equipment,skills,startSlot}) =>
      ({id,look,name,hp,injury,stats,equipment,skills,startSlot}))
  };
  if(withHouse!==false){
    requireWhen(withHouse===true&&canMuster(state)&&watchPost(state,job)&&wheelPath(job.id),'NO_HOUSE_PATH');
    input.houseTrace=true;
  }
  if(!job.rescue&&state.home.work.pasteCarrierId&&squad.some(u=>u.id===state.home.work.pasteCarrierId))
    input.supply={pasteCarrierId:state.home.work.pasteCarrierId};
  state.serials.battle += 1;
  // The classic flag is not part of the historical battle identity.
  state.pending = {...input, battleId:battleKey(state,input),
    ...(!state.home.jobs&&input.missionId==='ford'?{classicFord:true}:{})};
  state.paused = true;
}

function validUnitResult(item,start) {
  return object(item) && typeof item.dead === 'boolean' &&
    int(item.hp,item.dead?0:1,item.dead?0:start.hp) &&
    int(item.armorLeft,0,start.equipment.durability) &&
    (item.injury === null || item.injury === 'wound') &&
    (item.dead || item.hp > 4 || item.injury === 'wound') &&
    (item.dead || start.injury !== 'wound' || item.injury === 'wound') &&
    inList(item.marks, marks);
}
function recordRescue(state,pending,result) {
  const succeeded=result.outcome==='win'&&result.progress.done===1;
  requireWhen(!result.loot.length,'INVALID_RESULT');
  const spent=advance(state,hoursForBattle(result.rounds,true));
  const previous=state.gold, priorRations=state.rations;
  if(succeeded){
    // Necessary hiring and the first journey, not a bonus that stacks when a
    // company brings a full squad and healthy finances into the same offer.
    const livingCount=living(state).length;
    const need=Math.max(0,company.minimumSquad-livingCount);
    if(need>0){
      let introduced=state.rescue.introduced;
      const current=company.candidateWaves.relief;
      const reachable=()=>current.slice(0,introduced).filter(id=>!own(state.roster,id)).length;
      while(reachable()<need && introduced<current.length)introduced++;
      state.rescue.introduced=introduced;
      const extra=Math.max(0,need-reachable()-state.rescue.dynamic.filter(id=>!own(state.roster,id)).length);
      for(let i=1;i<=extra;i++)state.rescue.dynamic.push('local-'+(state.rescue.attempts+1)+'-'+i);
      state.rescue.localRecruits=state.place;
    }
    state.gold=Math.max(state.gold,need?company.rescue.minimumGoldReserve:4);
    state.rations=Math.max(state.rations,company.rescue.minimumRations);
    state.rescue.grantPending=true;
  }
  state.rescue.attempts++;
  const names=relief.names(pending.offerId);
  const entry={
    battleId:pending.battleId,offerId:pending.offerId,outcome:result.outcome,rounds:result.rounds,
    relief:true,rescued:succeeded,location:state.place,progress:copy(result.progress),loot:[],
    units:result.units.map(u=>({ ...copy(u),name:names[u.id].name,look:names[u.id].look,beforeHp:names[u.id].hp,
      beforeArmor:names[u.id].equipment.durability,xp:0,loaned:true})),
    hour:state.hour,payout:state.gold-previous,punctual:0,debtPaid:0,renown:0,
    gold:state.gold,rations:state.rations,contributedRations:state.rations-priorRations,upkeep:spent
  };
  state.pending=null;state.undertaking=null;state.paused=true;state.completed.push(entry);state.report=entry.battleId;
}
function marynaProof(s){
  const first=s.completed.find(e=>e.offerId==='first-ford');
  return !!s.home?.jobs&&first?.fordSummary?.groups?.includes(2);
}
function marynaQuote(s){
  const joined=s.maryna==='joined',eligible=marynaProof(s),hasRoom=s.home.crew.length<3;
  return {eligible, status:s.maryna??(eligible?'available':'unavailable'), canJoin:eligible&&!s.maryna&&hasRoom&&atHome(s),
    canRelease:joined&&atHome(s),hasRoom};
}
function validFordResult(result,modern,identity=false){
  const f=result.fordSummary, cleared=f?.enemyCleared;
  if(own(result,'convoyReason')){
    const r=result.convoyReason, hex=x=>typeof x==='string'&&/^[A-I][1-7]$/.test(x);
    if(!modern||result.offerId!=='first-ford'||!object(r)||!['completed','dusk','withdraw','noEscort'].includes(r.kind)||
      r.round!==result.rounds||!Array.isArray(r.remaining)||r.remaining.length!==f?.stranded||
      new Set(r.remaining.map(x=>x?.no)).size!==r.remaining.length||
      !r.remaining.every(x=>object(x)&&int(x.no,1,3)&&hex(x.at)&&['time','way','enemy','escort'].includes(x.reason)&&
        (!own(x,'step')||hex(x.step))&&(!own(x,'foe')||typeof x.foe==='string'&&x.foe.length>0&&x.foe.length<=60)))return false;
  }
  if(!modern)return !own(result,'fordSummary');
  const p=result.progress,g=f?.groups;
  const validGroups=identity?Array.isArray(g)&&g.length===p.done&&
    Array.from(g).every((id,i)=>int(id,1,p.total)&&(!i||g[i-1]<id)):!own(f??{},'groups');
  return object(f)&&validGroups&&Object.keys(f).length===(identity?6:5)&&['lastRound','clocked','cleared','stranded','enemyCleared'].every(k=>own(f,k))&&
    int(result.rounds,1,8)&&p.total===3&&typeof cleared==='boolean'&&
    int(f.lastRound,1,result.rounds)&&int(f.clocked,0,3)&&int(f.cleared,0,3)&&int(f.stranded,0,3)&&
    f.clocked+f.cleared===p.done&&f.stranded+p.done===p.total&&
    (cleared||(!f.cleared&&f.lastRound===result.rounds))&&
    (result.outcome==='retreat'?!cleared:
      result.outcome===(p.done===p.total?'win':p.done>0?'partial':'loss'));
}
const paidToCompany=(payout,punctual,debtPaid)=>payout+punctual-debtPaid;
function settle(state,result) {
  requireWhen(object(result) && typeof result.battleId === 'string','INVALID_RESULT');
  requireWhen(!state.completed.some(entry=>entry.battleId === result.battleId),'DUPLICATE_RESULT');
  const pending = state.pending;
  requireWhen(pending,'NO_BATTLE');
  requireWhen(result.battleId === pending.battleId && result.offerId === pending.offerId,'WRONG_BATTLE');
  const job = available(state,pending.offerId);
  const outcome = result.outcome, progress = result.progress;
  requireWhen(['win','partial','loss','retreat'].includes(outcome) && int(result.rounds,1,1000) && object(progress)
    && int(progress.total,1,32) && int(progress.done,0,progress.total),'INVALID_RESULT');
  requireWhen(progress.total === job.total,'INVALID_RESULT');
  requireWhen(validFordResult(result,pending.missionId==='ford'&&pending.classicFord!==true,true),'INVALID_RESULT');
  requireWhen(outcome !== 'win' || progress.done === progress.total,'INVALID_RESULT');
  requireWhen(outcome !== 'partial' || (progress.done > 0 && progress.done < progress.total),'INVALID_RESULT');
  requireWhen(outcome !== 'loss' || progress.done===0,'INVALID_RESULT');
  requireWhen(Quay.validManifest(result,job.missionId),'INVALID_RESULT');
  const sources = keyBy(pending.units);
  requireWhen(Array.isArray(result.units) && result.units.length === pending.units.length &&
    new Set(result.units.map(item=>item?.id)).size === pending.units.length &&
    result.units.every(item=>object(item) && typeof item.id === 'string' && own(sources,item.id) &&
      validUnitResult(item,sources[item.id])),'INVALID_RESULT');
  requireWhen(Array.isArray(result.loot) &&
    new Set(result.loot.map(item=>item?.itemId)).size === result.loot.length &&
    result.loot.every(item=>object(item) && lootIds.includes(item.itemId) &&
      int(item.qty,1,item.itemId==='rations'?2:1)),'INVALID_RESULT');
  requireWhen(pending.supply?object(result.supply)&&typeof result.supply.pasteUsed==='boolean':result.supply===undefined,'INVALID_RESULT');
  if(pending.supply){
    const carrier=result.units.find(u=>u.id===pending.supply.pasteCarrierId);
    if(result.supply.pasteUsed||carrier.dead){state.home.stock.compound--;state.home.work.pasteCarrierId=null;}
  }
  if (job.rescue) {recordRescue(state,pending,result);return;}
  state.rescue.grantPending=false;
  const byId = keyBy(result.units);
  const changes = pending.units.map(entry => {
    const after = byId[entry.id];
    const durable = state.roster[entry.id];
    durable.hp = after.hp;
    durable.injury = after.injury;
    durable.dead = after.dead;
    durable.equipment.durability = after.armorLeft;
    const earned = after.dead ? 0 : (after.marks.includes('fought') ? 1 : 0) +
      (outcome === 'win' ? 1 : 0);
    durable.xp += earned;
    const gainedSkills=enlist.earned(state,durable,after);
    durable.skills.push(...gainedSkills);
    return {
      id:durable.id, hp:after.hp, beforeHp:entry.hp, armorLeft:after.armorLeft,
      beforeArmor:entry.equipment.durability, injury:after.injury, dead:after.dead,
      marks:[...after.marks], xp:earned,gainedSkills
    };
  });

  // Preserve the clock after a battle, but do not charge in the middle of combat.
  const spent = advance(state, hoursForBattle(result.rounds));
  const payout = progress.done * job.rate + (outcome === 'win' ? job.fullBonus : 0);
  const punctual = state.undertaking.early && progress.done > 0 ? job.earlyBonus : 0;
  const debtPaid = Math.min(state.arrears,payout+punctual);
  const renown = ({win:2,partial:1,loss:-1,retreat:progress.done>0?1:0})[outcome];
  state.arrears -= debtPaid;
  state.gold += paidToCompany(payout,punctual,debtPaid);
  state.renown += renown;
  const agreement=wards.settlement(state,result);
  for (const {itemId,qty} of result.loot) {
    if(itemId==='salvage'&&agreement?.wardGiven)continue;
    if (itemId === 'rations') state.rations += qty;
    else state.cargo[itemId] += qty;
  }
  const entry = {
    battleId:pending.battleId, offerId:pending.offerId, outcome, rounds:result.rounds,
    progress:copy(progress), units:changes, loot:copy(result.loot), hour:state.hour, location:state.place,payout, punctual,
    debtPaid, renown, gold:state.gold, rations:state.rations, upkeep:spent,...agreement,
    ...(result.manifest?{manifest:copy(result.manifest)}:{}),
    ...(result.fordSummary?{fordSummary:copy(result.fordSummary)}:{}),
    ...(result.convoyReason?{convoyReason:copy(result.convoyReason)}:{}),
    ...(Array.isArray(result.reckoning)?{reckoning:copy(result.reckoning)}:{})
  };
  state.pending = null;
  state.undertaking = null;
  state.paused = true;
  state.completed.push(entry);
  state.report = entry.battleId;
}

function quayQuote(s){return Quay.quote(s,living(s),upkeep,route,offer(s,'late-toll'));}
function dispatch(state,cmd) {
  requireWhen(object(cmd) && typeof cmd.type === 'string','UNKNOWN_COMMAND');
  if (cmd.type === 'tick') {
    requireWhen(int(cmd.hours,1,24),'INVALID_TIME');
    if (state.paused || state.pending) return state;
  }
  if (state.pending && cmd.type !== 'settle') fail('PENDING_BATTLE');
  const next = copy(state);
  switch(cmd.type) {
  case 'hire': {
    requireWhen(canHireHere(next),'NOT_HOME');
    requireWhen(availableRecruitIds(next).includes(cmd.id),'NO_CANDIDATE');
    const recruit = person(cmd.id,next.seed);
    const price = hirePrice(cmd.id);
    requireWhen(next.gold >= price,'INSUFFICIENT_FUNDS');
    const slot=obtainSlot(next,recruit.startSlot);
    requireWhen(slot!==undefined,'FULL_ROSTER');
    next.gold -= price;
    recruit.startSlot=slot;
    next.roster[recruit.id] = recruit;
    break;
  }
  case 'trial': {
    requireWhen(canHireHere(next),'NOT_HOME');
    requireWhen(availableRecruitIds(next).includes(cmd.id),'NO_CANDIDATE');
    requireWhen(!own(next.trials,cmd.id),'ALREADY_TRIED');
    requireWhen(enlist.worthTesting(cmd.id),'NO_INFORMATION');
    const method=company.trial,bill=upkeep(next,method.hours);
    requireWhen(next.gold>=method.cost+bill.gold,'INSUFFICIENT_FUNDS');
    requireWhen(next.rations>=bill.rations,'INSUFFICIENT_RATIONS');
    next.gold-=method.cost;
    advance(next,method.hours);
    const recruit=card(next,cmd.id);
    next.trials[cmd.id]=enlist.inspect(next,recruit);
    break;
  }
  case 'sell': {
    requireWhen(atHome(next)||canHireHere(next),'NOT_HERE');
    requireWhen((cmd.itemId==='buckle'||cmd.itemId==='salvage') && next.cargo[cmd.itemId]>0,'NOT_IN_STOCK');
    next.cargo[cmd.itemId]-=1;
    next.dispositions.sold[cmd.itemId]+=1;
    next.gold+=market.items[cmd.itemId].price;
    break;
  }
  case 'buyRation': {
    requireWhen(!next.travel && !next.undertaking,'DEPARTED');
    const qty=cmd.qty??1;
    requireWhen(int(qty,1,12),'NOT_IN_STOCK');
    const fee=(atHome(next)?market.items.rations.price:market.roadRationPrice)*qty;
    requireWhen(next.gold>=fee,'INSUFFICIENT_FUNDS');
    next.gold-=fee;
    next.rations+=qty;
    break;
  }
  case 'heal':
  case 'train': {
    const quote=adviceFor(next,cmd), unit=next.roster[cmd.id];
    requireWhen(!quote.reason,quote.reason);
    next.gold-=quote.cost;
    // Paid treatment and a paid lesson both occupy the person. Keep their
    // upkeep, but don't let them work, heal or study in two places at once.
    const crew=next.home.jobs&&next.home.crew.includes(unit.id)?next.home.crew:null;
    const priorCare=crew&&next.home.jobs.care[unit.id];
    if(crew)next.home.crew=crew.filter(id=>id!==unit.id);
    advance(next,quote.hours);
    if(crew){
      next.home.crew=crew;
      if(cmd.type==='train'&&priorCare)next.home.jobs.care[unit.id]=priorCare;
    }
    next.report=null;
    if(cmd.type==='heal'){
      unit.hp=rules.maxHp(unit.stats);
      unit.injury=null;
      if(crew)Jobs().sync(next);
    }else{
      next.cargo.buckle-=1;
      learn(next,unit.id,quote.skill,"paid");
    }
    break;
  }
  case 'place': {
    requireWhen(!next.travel,'DEPARTED');
    requireWhen(!next.home.jobs||!next.home.crew.includes(cmd.id),'HOUSE_CREW');
    swapSlots(next,getUnit(next,cmd.id),cmd.slot);
    break;
  }
  case 'swap': {
    requireWhen(!next.travel,'DEPARTED');
    const u=getUnit(next,cmd.id),v=getUnit(next,cmd.other), set=gearKind(cmd.kind);
    if(next.home.jobs&&next.home.crew.includes(u.id)!==next.home.crew.includes(v.id))assertHome(next);
    requireWhen(u.id!==v.id,'NOTHING_TO_SWAP');
    [u.equipment[set.pre],v.equipment[set.pre]]=[v.equipment[set.pre],u.equipment[set.pre]];
    if(cmd.kind==='armor')
      [u.equipment.durability,v.equipment.durability]=[v.equipment.durability,u.equipment.durability];
    break;
  }
  case 'trade': {
    assertHome(next);
    const unit=getUnit(next,cmd.id), quote=gearQuote(next,cmd), set=gearKind(cmd.kind);
    requireWhen(!quote.unchanged,'BAD_EQUIPMENT');
    requireWhen(next.gold>=quote.cost,'INSUFFICIENT_FUNDS');
    next.gold-=quote.cost;
    unit.equipment[set.pre]=cmd.gearId;
    if(cmd.kind==='armor')unit.equipment.durability=set.stock[cmd.gearId].durability;
    break;
  }
  case 'repairSquad': {
    const quote=repairSquadQuote(next);
    requireWhen(!quote.reason,quote.reason);
    requireWhen(cmd.cost===quote.cost,'REPAIR_CONFIRM');
    return quote.repairs.reduce((s,{id})=>dispatch(s,{type:'repair',id}),next);
  }
  case 'repair': {
    assertHome(next);
    const unit=getUnit(next,cmd.id), max=gear.armors[unit.equipment.armorId].durability;
    const fee=repairCost(unit);
    requireWhen(fee>0,'NO_REPAIR');
    requireWhen(next.gold>=fee,'INSUFFICIENT_FUNDS');
    next.gold-=fee;
    unit.equipment.durability=max;
    break;
  }
  case 'wardPay': {
    const site=next.h2.sites[next.home.place];
    requireWhen(next.h2.active&&platform.meet(next)&&site&&!site.right,'WARD_AGREEMENT');
    requireWhen(next.gold>=wards.data.price,'INSUFFICIENT_FUNDS');
    next.gold-=wards.data.price;
    site.right='paid';
    if(next.h2.pledge?.place===next.home.place)next.h2.pledge=null;
    break;
  }
  case 'wardPledge': {
    requireWhen(next.h2.active,'WARD_AGREEMENT');
    if(cmd.place===null){next.h2.pledge=null;break;}
    requireWhen(offer(next,cmd.offerId)&&wards.viable(next,cmd.offerId).includes(cmd.place),'WARD_AGREEMENT');
    next.h2.pledge={place:cmd.place,offerId:cmd.offerId};
    break;
  }
  case 'wardRun': {
    requireWhen(next.h2.active&&platform.meet(next)&&typeof cmd.operating==='boolean','WARD_AGREEMENT');
    next.h2.operating=cmd.operating;
    break;
  }
  case 'promote':
  case 'mentor': {
    const quote=growthQuote(next,cmd);
    requireWhen(!quote.reason,quote.reason);
    if(quote.hours)advance(next,quote.hours);
    learn(next,cmd.id,quote.skill,cmd.type,cmd.type==='mentor'?cmd.teacher:null);
    next.report=null;next.paused=true;
    break;
  }
  case 'priority': {
    requireWhen(next.home.jobs,'HOUSE_JOBS');
    Jobs().set(next,cmd,route);
    break;
  }
  case 'joinMaryna': {
    assertHome(next);const q=marynaQuote(next);
    requireWhen(q.eligible&&next.maryna===null,'MARYNA_UNAVAILABLE');
    requireWhen(q.hasRoom,'HOUSE_CREW');
    next.maryna='joined';
    break;
  }
  case 'releaseMaryna': {
    assertHome(next);requireWhen(next.maryna==='joined'&&cmd.confirm===true,'MARYNA_UNAVAILABLE');
    next.maryna='released';
    break;
  }
  case 'deck': {
    const quote=deckQuote(next,cmd);
    requireWhen(!quote.reason,quote.reason);
    const proposal=layout.propose(next.home.deck,cmd);
    next.gold-=quote.gold;
    advance(next,quote.hours);
    next.home.deck=proposal.deck;
    next.home.mass=layout.evaluate(proposal.deck).mass;
    if(cmd.kind==='still'&&cmd.op==='remove')next.home.work.elapsed=0;
    if(next.home.jobs)Jobs().sync(next);
    break;
  }
  case 'housePolicy':
  case 'houseCollect':
  case 'houseRefuel':
  case 'yardTrain':
  case 'yardCancel':
  case 'forgeArmor':
  case 'assignPaste': {
    const h=next.home, q=productQuote(next,cmd);
    requireWhen(!q.reason,q.reason);
    if(cmd.type==='housePolicy'){
      requireWhen(platform.data.policy.includes(cmd.policy),'HOUSE_POLICY');
      h.work.policy=cmd.policy;
    }else if(cmd.type==='houseCollect'){
      requireWhen(h.stock.food>0,'NO_MATERIALS');
      next.rations+=h.stock.food;h.stock.food=0;
    }else if(cmd.type==='houseRefuel'){
      requireWhen(h.mode==='mobile'&&h.fuel<platform.data.fuelCap,'HOUSE_MOVE');
      requireWhen(next.gold>=5,'INSUFFICIENT_FUNDS');
      next.gold-=5;h.fuel=Math.min(platform.data.fuelCap,h.fuel+5);
    }else if(cmd.type==='yardTrain'){
      next.gold-=q.gold;next.cargo.buckle--;h.work.lesson={id:cmd.id,elapsed:0,skill:skillOf(cmd)};
    }else if(cmd.type==='yardCancel'){
      requireWhen(h.work.lesson,'DECK_BUSY');
      h.work.lesson=null;next.dispositions.abandonedLessons++;
    }else if(cmd.type==='forgeArmor'){
      requireWhen(q.armorId===cmd.armorId&&q.allowance===cmd.allowance,'FORGE_CONFIRM');
      next.gold+=q.allowance-q.gold;next.cargo.salvage--;next.dispositions.crafted++;h.stock.brine-=q.brine;
      const unit=getUnit(next,cmd.id);
      unit.equipment.armorId=q.armorId;unit.equipment.durability=gear.armors[q.armorId].durability;
    }else{
      requireWhen(cmd.id===null||h.stock.compound>0&&living(next).some(u=>u.id===cmd.id),'NO_MATERIALS');
      h.work.pasteCarrierId=cmd.id;
    }
    break;
  }
  case 'reserveFuel': {
    requireWhen(platform.meet(next)&&next.home.mode==='mobile','NOT_HOME');
    if(cmd.to!==null){
      const quote=platform.reservation(next,cmd.to,route);
      requireWhen(quote,'HOME_RESERVE_TARGET');
      requireWhen(!quote.overCapacity,'HOME_RESERVE_CAPACITY');
    }
    next.home.work.reserveFuelTo=cmd.to;
    break;
  }
  case 'moveHome': {
    const plan=platform.quote(next,cmd.to,route);
    requireWhen(plan?.canMove,'HOUSE_MOVE');
    if(next.home.jobs)Jobs().depart(next);
    next.home.fuel-=plan.fuel;next.home.work.reserveFuelTo=null;
    next.home.travel={from:plan.from,to:plan.to,path:plan.path,duration:plan.hours,elapsed:0,fuel:plan.fuel};
    next.paused=cmd.pause===true;
    next.report=null;
    break;
  }
  case 'swapHome': {
    assertCrewHere(next);
    if(next.home.jobs){
      const ids=next.home.crew, unit=getUnit(next,cmd.stay), join=cmd.join??null;
      requireWhen(!ids.includes(unit.id)&&(join===null?ids.length+Number(next.maryna==='joined')<3:ids.includes(join)),'HOUSE_CREW');
      requireWhen(join===null||next.home.work.lesson?.id!==join,'DECK_BUSY');
      if(join===null){
        requireWhen(!next.undertaking||living(next).length>company.minimumSquad,'NEED_RECRUIT');
        ids.push(unit.id);
      }
      else {
        const other=getUnit(next,join), at=ids.indexOf(join), slot=other.startSlot;
        other.startSlot=unit.startSlot;unit.startSlot=slot;ids[at]=unit.id;
      }
      Jobs().sync(next);
      if(join!==null)Jobs().note(next,'join',join);
      Jobs().note(next,unit.injury||unit.hp<10?'wounded':'stay',unit.id);
      break;
    }
    const a=getUnit(next,cmd.stay), reserve=next.home.crew[0]??null;
    requireWhen(a.id!==reserve&&(cmd.join??null)===reserve,'HOUSE_CREW');
    requireWhen(!next.home.work.lesson,'DECK_BUSY');
    if(next.home.work.pasteCarrierId===a.id)next.home.work.pasteCarrierId=null;
    if(reserve){
      const b=getUnit(next,reserve), before=b.startSlot;
      b.startSlot=a.startSlot;a.startSlot=before;
    }
    next.home.crew=[a.id];
    break;
  }
  case 'fieldJoin': {
    assertCrewHere(next);
    const ids=next.home.crew, reserve=next.home.jobs?cmd.id:ids[0];
    requireWhen(reserve&&ids.includes(reserve),'HOUSE_CREW');
    requireWhen(next.home.jobs?next.home.work.lesson?.id!==reserve:!next.home.work.lesson,'DECK_BUSY');
    const person=getUnit(next,reserve), slot=obtainSlot(next,person.startSlot);
    requireWhen(slot!==undefined,'FULL_ROSTER');
    person.startSlot=slot;next.home.crew=ids.filter(id=>id!==reserve);
    if(next.home.jobs){Jobs().sync(next);Jobs().note(next,'join',reserve);}
    break;
  }
  case 'boatCare': {
    const q=quayQuote(next);
    requireWhen(q?.usable&&q.bed&&q.depart>1&&q.candidates.some(u=>u.id===cmd.id),'NO_BERTH');
    const u=next.roster[cmd.id];
    if(next.home.work.pasteCarrierId===u.id)next.home.work.pasteCarrierId=null;
    next.quay.boat={kind:'bed',source:q.source,at:next.hour,id:u.id,hp:u.hp,injury:u.injury,returned:null};
    next.report=null;next.paused=true;
    break;
  }
  case 'boatJoin': {
    const q=quayQuote(next);
    requireWhen(q?.here&&q.patient&&!q.patient.left&&q.patient.id===cmd.id&&(!next.undertaking||own(contractById,next.undertaking.offerId)),'NO_BERTH');
    const u=next.roster[cmd.id],slot=obtainSlot(next,u.startSlot);
    requireWhen(slot!==undefined,'FULL_ROSTER');
    u.startSlot=slot;next.quay.boat.returned=next.hour;
    next.report=null;next.paused=true;
    break;
  }
  case 'boatTrip': {
    const q=quayQuote(next);
    requireWhen(q?.usable&&q.ferry&&q.depart>0,'NO_BERTH');
    startJourney(next,q.route.to,q.route);
    next.travel.ferry=true;
    next.quay.boat={kind:'ferry',source:q.source,at:next.hour};
    next.report=null;
    break;
  }
  case 'accept': {
    requireWhen(!next.travel && !next.undertaking,'DEPARTED');
    const job=available(next,cmd.offerId);
    requireWhen(job.rescue||living(next).length>=company.minimumSquad,'NEED_RECRUIT');
    const way=journey(next,job.location);
    next.undertaking={offerId:job.id,acceptedAt:next.hour,early:job.earlyUntil!==null && next.hour+way.hours<=job.earlyUntil};
    next.report=null;
    startJourney(next,job.location,way);
    break;
  }
  case 'travel': {
    requireWhen(!next.travel && !next.undertaking,'DEPARTED');
    const way=journey(next,cmd.to);
    next.report=null;
    startJourney(next,cmd.to,way);
    break;
  }
  case 'tick': {
    const travel = next.travel, houseTravel=next.home.travel;
    const interval=company.rationsEveryHours, squad=allLiving(next).length+Number(next.maryna==='joined');
    const uncovered=squad?interval-next.hour%interval+Math.floor(next.rations/squad)*interval:Infinity;
    const atQuay=Quay.dueHere(next);
    const used=Math.min(cmd.hours,uncovered,atQuay,travel?travel.duration-travel.elapsed:Infinity,
      houseTravel?houseTravel.duration-houseTravel.elapsed:Infinity);
    const bill=advance(next,used);
    if(bill.foodCredit||atQuay===used)next.paused=true;
    if(travel){
      travel.elapsed += used;
      if (travel.elapsed === travel.duration) {
        next.place=travel.to;
        next.travel=null;
        next.paused=true;
      }
    }
    break;
  }
  case 'pause': {
    next.paused=typeof cmd.paused === 'boolean' ? cmd.paused : !next.paused;
    break;
  }
  case 'leaveOffer':
    requireWhen(!next.travel&&!!next.undertaking,'NO_ARRIVAL');
    next.undertaking=null;
    next.paused=true;
    break;
  case 'begin':
    begin(next,cmd.houseTrace);
    break;
  case 'settle':
    settle(next,cmd.result);
    break;
  case 'closeReport':
    next.report=null;
    break;
  case 'showReport':
    next.report=latest(next)?.battleId ?? null;
    break;
  default:
    fail('UNKNOWN_COMMAND');
  }
  return next;
}

function card(state,id) {
  if(!availableRecruitIds(state).includes(id)) return null;
  const source=enlist.source(id), trial=state.trials[id]||null, ranges=copy(source.ranges);
  if(trial)ranges[trial.stat]=[...trial.revealed];
  return {id,name:source.name,origin:source.origin,look:copy(source.look),ranges,trial:copy(trial),trialFocus:source.trialFocus,trialUseful:enlist.worthTesting(id),
    equipment:{...source.equipment,durability:gear.armors[source.equipment.armorId].durability},
    wage:source.wage,cost:hirePrice(id)};
}
function preview(state,cmd={type:'board'}) {
  if (cmd.type === 'board') return {
    recruits:availableRecruitIds(state).map(id=>card(state,id)),
    canHire:canHireHere(state),
    recovery:inCrisis(state),
    people:copy(living(state)), mealSize:allLiving(state).length+Number(state.maryna==='joined'),
    planning:nextSteps(state),
    home:copy(state.home), reserve:state.home.crew.map(id=>copy(state.roster[id])),
    offers:offers(state).map(job=>preview(state,{type:'accept',offerId:job.id})),
    report:copy(state.completed.find(item=>item.battleId===state.report) || null),
    lastReport:latest(state)?.battleId ?? null
  };
  if(cmd.type==='repairSquad')return repairSquadQuote(state);
  if(cmd.type==='quay')return quayQuote(state);
  if(cmd.type==='manifest')return Quay.lines(state,record(state,cmd.id));
  if(cmd.type==='maryna')return marynaQuote(state);
  if(cmd.type==='jobs')return state.home.jobs?Jobs().view(state,route):null;
  if(cmd.type==='deck')return deckQuote(state,cmd);
  if(cmd.type==='houseWork')return platform.status(state,route);
  if(cmd.type==='reserveFuel')return platform.reservation(state,cmd.to,route);
  if(cmd.type==='promote'||cmd.type==='mentor')return growthQuote(state,cmd);
  if(cmd.type==='yardTrain'||cmd.type==='forgeArmor')return productQuote(state,cmd);
  if (cmd.type === 'hire') return card(state,cmd.id);
  if (cmd.type === 'heal' || cmd.type === 'train') return adviceFor(state,cmd);
  if (cmd.type === 'trade') return gearQuote(state,cmd);
  if (cmd.type === 'report') return own(contractById,cmd.id) ? copy(contractById[cmd.id]) : relief.booklet(cmd.id);
  if (cmd.type==='moveHome') return platform.quote(state,cmd.to,route);
  if (cmd.type==='trial') return card(state,cmd.id)?{...company.trial,...upkeep(state,company.trial.hours),fee:company.trial.cost+upkeep(state,company.trial.hours).gold}:null;
  if (cmd.type === 'accept') {
    const job=available(state,cmd.offerId), way=journey(state,job.location);
    const input={offerId:job.id,missionId:job.missionId,terrainId:job.terrainId,enemyId:job.enemyId,
      units:job.rescue?relief.crew(job.id):living(state),...(!state.home.jobs&&job.missionId==='ford'?{classicFord:true}:{})};
    const earnsEarly=job.earlyUntil!==null && state.hour+way.hours<=job.earlyUntil;
    const intelligence=scout(state,job,input);
    return {...job,journey:way,reachable:state.rations>=way.rations,earnsEarly,
      ...(intelligence?{intelligence}:{}),
      brief:{enemies:countOpposition(input),cap:oppositionLimit(input),loaned:!!job.rescue,
        goals:job.total,complete:job.rescue?null:job.rate*job.total+job.fullBonus,
        punctualNow:earnsEarly?job.earlyBonus:0},
      ...(state.h2.active?{wards:wards.viable(state,job.id)}:{})};
  }
  if (cmd.type === 'travel') return journey(state,cmd.to);
  if (cmd.type==='nextMeal') {
    const until=company.rationsEveryHours-(state.hour%company.rationsEveryHours);
    return {at:state.hour+until,...upkeep(state,until)};
  }
  if (cmd.type==='wages') return {wages:sum(allLiving(state).map(p=>p.wage)),until:company.wagesEveryHours-(state.hour%company.wagesEveryHours)};
  return null;
}

function validRoster(unit,id,state) {
  const source=enlist.source(id);
  return object(unit) && !!source && unit.id===id && unit.name===source.name &&
    unit.origin===source.origin && int(unit.wage,1,20) &&
    object(unit.stats) && stats.every(k=>int(unit.stats[k],1,10)) &&
    canonical(unit.stats)===canonical(person(id,state.seed).stats) &&
    object(unit.look) && fields.every((k,i)=>int(unit.look[k],0,lookLimits[i])) &&
    object(unit.equipment) && own(gear.weapons,unit.equipment.weaponId) &&
    own(gear.armors,unit.equipment.armorId) &&
    int(unit.equipment.durability,0,gear.armors[unit.equipment.armorId].durability) &&
    int(unit.startSlot,0,7) && typeof unit.dead==='boolean' &&
    int(unit.hp,unit.dead ? 0 : 1,unit.dead ? 0 : rules.maxHp(unit.stats)) &&
    (unit.injury===null || unit.injury==='wound') &&
    int(unit.xp,0,10000000) && inList(unit.skills,Object.keys(skills));
}
function validateState(s) {
  const safe = 'SAVE_FORMAT';
  requireWhen(object(s) && s.format===VERSION && growthData.modes.includes(s.growth) && uint(s.seed) && s.name===neatName(s.name),safe);
  requireWhen(s.companyId===company.id && s.partyId===company.partyId && s.homeId===company.homeId &&
    own(region.locations,s.place) && int(s.hour,company.startHour,1e9) && s.pending===null &&
    typeof s.paused==='boolean' && object(s.serials) && int(s.serials.battle,0,1e6) &&
    int(s.gold,0,1e9) && int(s.rations,0,1e9) && int(s.arrears,0,1e9) && int(s.renown,-1e9,1e9),safe);
  requireWhen(Quay.validRegistry(s),safe);
  requireWhen(s.home?.jobs?int(s.fordFromBattle,1,s.serials.battle+1):s.fordFromBattle===null,safe);
  requireWhen(s.home?.jobs?int(s.fordGroupsFromBattle,s.fordFromBattle,s.serials.battle+1):s.fordGroupsFromBattle===null,safe);
  requireWhen(s.maryna===null||(['joined','released'].includes(s.maryna)&&Array.isArray(s.completed)&&marynaProof(s)),safe);
  requireWhen(object(s.rescue)&&int(s.rescue.attempts,0,100000)&&int(s.rescue.introduced,0,company.candidateWaves.relief.length)&&typeof s.rescue.grantPending==='boolean'&&
    (s.rescue.localRecruits===null||(typeof s.rescue.localRecruits==='string'&&own(region.locations,s.rescue.localRecruits)))&&
    Array.isArray(s.rescue.dynamic)&&s.rescue.dynamic.length<=s.rescue.attempts*3&&
    new Set(s.rescue.dynamic).size===s.rescue.dynamic.length&&s.rescue.dynamic.every(id=>enlist.dynamicMatch(id)&&Number(id.split('-')[1])<=s.rescue.attempts),safe);
  requireWhen(object(s.roster) && company.starting.every(id=>own(s.roster,id)) &&
    Object.keys(s.roster).length<=10000 && Object.entries(s.roster).every(([id,u])=>validRoster(u,id,s)) &&
    living(s).length<=8 && new Set(living(s).map(unit=>unit.startSlot)).size===living(s).length &&
    object(s.trials) && Object.entries(s.trials).every(([id,value])=>{
      return !!enlist.source(id)&&(!enlist.dynamicMatch(id)||s.rescue.dynamic.includes(id))&&!company.starting.includes(id)&&canonical(value)===canonical(enlist.inspect(s,{id}));
    }) && object(s.cargo) && Object.keys(s.cargo).length===2 &&
    int(s.cargo.buckle,0,1e6) && int(s.cargo.salvage,0,1e6),safe);
  requireWhen(Array.isArray(s.completed) && s.completed.length===s.serials.battle &&
    s.completed.length<=contracts.length+s.rescue.attempts && s.completed.filter(e=>e?.relief).length===s.rescue.attempts &&
    new Set(s.completed.map(x=>x?.offerId)).size===s.completed.length &&
    s.completed.every((e,i)=>object(e) && typeof e.battleId==='string' && /^bt-\d+-[0-9a-f]{16}$/u.test(e.battleId) &&
      e.battleId.startsWith('bt-'+(i+1)+'-') && int(e.hour,0,s.hour) &&
      (e.relief===true ? relief.isRescueId(e.offerId)&&Number(e.offerId.slice(7))===s.completed.slice(0,i+1).filter(u=>u.relief).length&&
        typeof e.rescued==='boolean'&&object(e.progress)&&e.rescued===(e.outcome==='win'&&e.progress.done===1)&&
        int(e.contributedRations,0,company.rescue.minimumRations)&&Array.isArray(e.loot)&&e.loot.length===0 :
        own(contractById,e.offerId)&&(!contractById[e.offerId].after||s.completed.slice(0,i).some(x=>x?.offerId===contractById[e.offerId].after)))&&
      (e.location===undefined || (typeof e.location==='string'&&own(region.locations,e.location)))&&
      (!i || s.completed[i-1].hour<=e.hour) &&
      ['win','partial','loss','retreat'].includes(e.outcome) && int(e.rounds,1,1000) &&
      object(e.progress) && int(e.progress.total,1,32) && int(e.progress.done,0,e.progress.total) &&
      Quay.validManifest(e,i+1<s.quay.from?null:contractById[e.offerId]?.missionId)&&
      validFordResult(e,contractById[e.offerId]?.missionId==='ford'&&s.fordFromBattle!==null&&i+1>=s.fordFromBattle,s.fordGroupsFromBattle!==null&&i+1>=s.fordGroupsFromBattle)&&
      int(e.payout,0,1e9) && int(e.punctual,0,1e9) && int(e.debtPaid,0,1e9) &&
      int(e.gold,0,1e9) && int(e.rations,0,1e9) && int(e.renown,-3,3) &&
      Array.isArray(e.loot) && e.loot.every(l=>object(l) && lootIds.includes(l.itemId) && int(l.qty,1,2)) &&
      Array.isArray(e.units) && e.units.length <= 8 && new Set(e.units.map(u=>u?.id)).size===e.units.length &&
      e.units.every(u=>object(u) && (e.relief ? u.loaned===true&&own(relief.names(e.offerId),u.id) : own(s.roster,u.id)) && typeof u.dead==='boolean' &&
        int(u.hp,u.dead?0:1,u.dead?0:10) && int(u.beforeHp,1,10) && int(u.armorLeft,0,8) &&
        int(u.beforeArmor,0,8) && int(u.xp,0,2) && inList(u.marks,marks) &&
        (u.injury===null || u.injury==='wound')&&(!u.gainedSkills||inList(u.gainedSkills,['steady','keen','lungs']))) &&
      object(e.upkeep) && ['gold','unpaid','rations'].every(k=>int(e.upkeep[k],0,1e9)) &&
      (e.upkeep.foodCredit===undefined||int(e.upkeep.foodCredit,1,e.upkeep.rations))),safe);
  requireWhen(platform.validate(s,region.locations,route,int,(a,b)=>canonical(a)===canonical(b)),safe);
  if(s.home.work.lesson){
    const {id,skill}=s.home.work.lesson;
    requireWhen(s.growth!=='promotion'&&(s.growth==='practice'||experienced(s,id,skill)),safe);
  }
  requireWhen(wards.validate(s,int),safe);
  const current=latest(s);
  requireWhen(s.report===null || s.report===current?.battleId,safe);
  requireWhen(Quay.validate(s),safe);
  if (!s.travel) requireWhen(s.travel===null,safe);
  if (s.travel) {
    const t=s.travel;
    requireWhen(object(t) && t.from===s.place && own(region.locations,t.to) &&
      int(t.duration,1,1e6) && int(t.elapsed,0,t.duration-1),safe);
    const way=route(t.from,t.to);
    requireWhen(t.ferry===true||way && way.hours===t.duration && canonical(way.path)===canonical(t.path),safe);
  }
  if (s.undertaking!==null) {
    const t=s.undertaking;
    const job=object(t) && offer(s,t.offerId);
    requireWhen(job && int(t.acceptedAt,0,s.hour) && typeof t.early==='boolean' &&
      job.location===(s.travel?.to ?? s.place) && (!s.travel || s.hour-t.acceptedAt===s.travel.elapsed),safe);
  }
  const d=s.dispositions;
  requireWhen(object(d)&&object(d.sold)&&int(d.sold.buckle,0,1e6)&&int(d.sold.salvage,0,1e6)&&
    int(d.crafted,0,1e6)&&int(d.abandonedLessons,0,1e6)&&inList(d.lessons,Object.keys(s.roster)),safe);
  const everTaught=Object.values(s.roster).filter(unit=>learned(unit)).map(unit=>unit.id);
  requireWhen(everTaught.length===d.lessons.length&&everTaught.every(id=>d.lessons.includes(id))&&
    Object.values(s.roster).every(u=>u.skills.filter(x=>growthData.skills.includes(x)).length<=1)&&
    Array.isArray(d.training)&&d.training.length===d.lessons.length&&d.training.every((r,i)=>{
      if(!r||r.id!==d.lessons[i]||r.skill!==learned(s.roster[r.id]))return false;
      if(r.method==='paid')return s.growth==='practice'||s.growth==='history'&&experienced(s,r.id,r.skill);
      if(r.method==='promote')return s.growth==='promotion'&&s.roster[r.id].xp>=1;
      return r.method==='mentor'&&s.growth==='history'&&d.training.slice(0,i).some(m=>m.id===r.teacher&&m.skill===r.skill);
    }),safe);
  const obtained=(id)=>sum(s.completed.flatMap(entry=>entry.loot).filter(l=>l.itemId===id).map(l=>l.qty));
  requireWhen(obtained('buckle')===s.cargo.buckle+d.sold.buckle+d.training.filter(x=>x.method==="paid").length+d.abandonedLessons+Number(!!s.home.work.lesson) &&
    obtained('salvage')===s.cargo.salvage+d.sold.salvage+d.crafted+s.completed.filter(e=>e.wardGiven).length*wards.data.iron,safe);
  const survivingGain={steady:new Set(),lungs:new Set(),keen:new Set()};
  for (const entry of s.completed) {
    if(entry.relief){
      requireWhen(entry.units.length===company.loanees.length && entry.punctual===0 && entry.renown===0 &&
        (entry.rescued || (entry.payout===0&&entry.contributedRations===0)) &&
        entry.payout<=company.rescue.minimumGoldReserve,safe);
      continue;
    }
    for(const unit of entry.units)for(const talent of unit.gainedSkills||[])survivingGain[talent].add(unit.id);
  }
  for(const unit of Object.values(s.roster))for(const talent of unit.skills.filter(x=>!growthData.skills.includes(x)))
    requireWhen(enlist.source(unit.id).potential===talent&&survivingGain[talent].has(unit.id),safe);
  const localProof=s.completed.filter(e=>e.relief&&e.rescued);
  requireWhen(!s.rescue.grantPending||latest(s)?.rescued===true,safe);
  requireWhen(!s.rescue.localRecruits||localProof.some(e=>e.location===s.rescue.localRecruits),safe);
  requireWhen(s.rescue.introduced===0||localProof.length>0,safe);
  requireWhen(s.rescue.dynamic.every(id=>localProof.some(e=>e.offerId==='relief-'+id.split('-')[1])),safe);
  return s;
}
function exportSave(state) {
  requireWhen(!state.pending,'SAVE_PHASE');
  validateState(state);
  return JSON.stringify({format:FORMAT,version:VERSION,rules:RULESET,data:DATASET,state});
}
function importSave(value) {
  requireWhen(typeof value==='string' && value.length<=2_000_000,'SAVE_FORMAT');
  let file;
  try {file=JSON.parse(value);} catch {fail('SAVE_FORMAT');}
  requireWhen(object(file) && file.format===FORMAT,'SAVE_FORMAT');
  const oldV10=file.version===10&&file.rules===1&&file.data===10;
  const oldV9=file.version===9&&file.rules===1&&file.data===9;
  const oldV8=file.version===8&&file.rules===1&&file.data===8;
  const oldV7=file.version===7&&file.rules===1&&file.data===7;
  const oldV6=file.version===6&&file.rules===1&&file.data===6;
  const oldV5=file.version===5&&file.rules===1&&file.data===5;
  const oldV4=file.version===4&&file.rules===1&&file.data===4;
  const oldV3=file.version===3&&file.rules===1&&file.data===3;
  const old=(file.version===1&&file.rules===1&&file.data===1)||(file.version===2&&file.rules===1&&file.data===2);
  requireWhen(old || oldV3 || oldV4 || oldV5 || oldV6 || oldV7 || oldV8 || oldV9 || oldV10 || (file.version===VERSION && file.rules===RULESET && file.data===DATASET),'SAVE_VERSION');
  try {
    const state=file.state;
    if(old) {
      requireWhen(object(state)&&state.format===file.version&&object(state.roster)&&object(state.roster.lena)&&
        Array.isArray(state.recruits)&&new Set(state.recruits).size===state.recruits.length&&state.recruits.every(id=>['ira','olin'].includes(id))&&
        ['ira','olin'].every(id=>state.recruits.includes(id)!==own(state.roster,id)),'SAVE_FORMAT');
      state.format=VERSION;
      state.roster.lena.look.face=company.people.lena.look.face;
      if(file.version===1)state.dispositions={sold:{buckle:0,salvage:0},lessons:[]};
      state.trials={};
      state.rescue={attempts:0,introduced:0,localRecruits:null,dynamic:[],grantPending:false};
      delete state.recruits;
    }
    if(old||oldV3){
      requireWhen(state.format===(old?VERSION:3),'SAVE_FORMAT');
      state.format=VERSION;state.home=platform.initial(region.home);
    }
    if(oldV4){
      requireWhen(state.format===4&&state.home.deck?.schema===1&&Array.isArray(state.home.deck.modules)&&
        !state.home.deck.modules.length&&state.home.stock?.brine===0&&state.home.stock?.compound===0,'SAVE_FORMAT');
      const start=platform.initial(region.home,state.home.mode);
      Object.assign(state.home,{deck:start.deck,work:start.work,stock:start.stock});state.format=VERSION;
    }
    if(old||oldV3||oldV4)Object.assign(state.dispositions,{crafted:0,abandonedLessons:0});
    if(old||oldV3||oldV4||oldV5){state.h2=wards.initial();state.format=VERSION;}
    if(old||oldV3||oldV4||oldV5||oldV6){
      if(oldV6)requireWhen(state.format===6,'SAVE_FORMAT');
      state.format=VERSION;state.growth='history';
      state.dispositions.training=state.dispositions.lessons.map(id=>({id,skill:'relay',method:'paid'}));
      if(state.home.work.lesson)state.home.work.lesson.skill='relay';
    }
    if(file.version<8)requireWhen(!state.home?.jobs,'SAVE_FORMAT');
    if(oldV7){requireWhen(state.format===7&&!own(state.home,'jobs'),'SAVE_FORMAT');state.format=VERSION;}
    if(state.home?.work?.reserveFuelTo===undefined&&state.home?.work)state.home.work.reserveFuelTo=null;
    if(oldV8){
      requireWhen(state.format===8,'SAVE_FORMAT');
      state.format=VERSION;
    }
    if(file.version<9){
      requireWhen(!own(state,'fordFromBattle'),'SAVE_FORMAT');
      state.fordFromBattle=state.home.jobs?state.serials.battle+1:null;
    }
    if(oldV9){requireWhen(state.format===9,'SAVE_FORMAT');state.format=VERSION;}
    if(file.version<10){
      requireWhen(!own(state,'fordGroupsFromBattle')&&!own(state,'maryna'),'SAVE_FORMAT');
      state.fordGroupsFromBattle=state.home.jobs?state.serials.battle+1:null;state.maryna=null;
    }
    if(oldV10){requireWhen(state.format===10,'SAVE_FORMAT');state.format=VERSION;}
    if(file.version<11){
      requireWhen(!own(state,'quay'),'SAVE_FORMAT');
      state.quay=Quay.initial(state.serials.battle+1);
    }
    validateState(state);
  } catch {fail('SAVE_FORMAT');}
  return {...file.state,paused:true};
}

function retreatSettlement(state,result){
  requireWhen(result.outcome==='retreat','INVALID_RESULT');
  const next=dispatch(state,{type:'settle',result});
  const entry=next.completed.at(-1);
  return {relief:!!entry.relief,payout:entry.payout,punctual:entry.punctual,debtPaid:entry.debtPaid,
    cash:paidToCompany(entry.payout,entry.punctual,entry.debtPaid),upkeep:entry.upkeep.gold,finalGold:next.gold,
    retained:entry.loot.filter(item=>item.itemId!=='salvage'||!entry.wardGiven)};
}
module.exports={route,canMuster,hoursForBattle,retreatSettlement,create,dispatch,preview,exportSave,importSave,region,gear,origins,market,living,company,wards:wards.data,growth:growthData};
