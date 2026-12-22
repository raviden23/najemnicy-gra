'use strict';

const {armorAt}=require('../battle/gear.cjs');
const core=require('./core.cjs');
const landing=require('./landing.cjs');
const intel=require('./scout.cjs');
const roads=require('../platform/crossroads.cjs');
const FuelJobs=require('../platform/fuel-plan.cjs');
const pl=require('./pl.json'), dk=pl.deck, wk=pl.ward;
const {mission}=require('../battle/field.cjs');
const ford=require('../battle/ford-screen.cjs');
const skills=require('../shared/skills.json');
const {region,gear,origins,market,company,wards}=core;

function fordReason(reason){
  const ending={completed:'Wszystkie rodziny dotarły na drugi brzeg.',dusk:'Zapadł zmrok.',withdraw:'Kompania się wycofała.',noEscort:'Nie było już komu eskortować rodzin.'};
  return [ending[reason.kind],...(reason.remaining||[]).map(row=>{
    const why={escort:'brak osłony',enemy:'przejście zagradza '+(row.foe||'rabuś'),time:reason.kind==='withdraw'?'nie przeszła przed odwrotem':'nie wystarczyło czasu',water:'drogę zagradza woda',way:'brak dostępnego kroku'}[row.reason]||'nie dotarła na brzeg';
    return 'Grupa '+row.no+' została na '+row.at+': '+why+(row.step?' przy '+row.step:'')+'.';
  })].filter(Boolean).join(' ');
}
function render(el,state,api){
  const h=api.h;
  const icon=(name,size=18)=>api.icon(name,size);
  const a=(key,id=null)=>'data-cp-action="'+h(key)+'"'+(id===null?'':' data-cp-id="'+h(id)+'"');
  const btn=(action,body,id=null,primary=false,disabled=false,title='')=>
    '<button type="button" class="cp-button'+(primary?' cp-button-gold':'')+'" '+a(action,id)+
    (disabled?' disabled':'')+(title?' title="'+h(title)+'"':'')+'>'+body+'</button>';
  const badge=(image,label,value,title='')=>'<span class="cp-badge"'+(title?' title="'+h(title)+'"':'')+
    '>'+icon(image,16)+'<span>'+h(label)+'</span><b>'+h(value)+'</b></span>';
  const img=(id, cls, label='')=>'<img class="'+cls+'" src="'+h(api.art(id))+'" alt="'+h(label)+'">';
  const focused=el.ownerDocument.activeElement;
  const keepFocus=focused && el.contains(focused) && focused.dataset?.cpAction
    ? [focused.dataset.cpAction,focused.dataset.cpId] : null;
  const board=core.preview(state,{type:'board'});
  const berth=landing.build({state,api,h,icon,btn,dock:core.preview(state,{type:'quay'}),board,company,region});
  const selected=board.offers.find(offer=>offer.id===state.undertaking?.offerId) ||
    board.offers.find(offer=>offer.id===api.ui.contract) ||
    (board.recovery&&!board.canHire?board.offers.find(o=>o.rescue):null) ||
    board.offers.find(o=>o.id==='first-recover') || board.offers[0];
  const target=state.travel && region.locations[state.travel.to];
  const atHome=board.planning.atHome;
  const scene=board.report?'report':(board.canHire&&
    (api.ui.scene==='hire'||(atHome&&api.ui.scene==='services')||(!api.ui.scene&&!berth.openOnLoad&&board.people.length<company.minimumSquad))
    ?(api.ui.scene==='services'?'services':'hire'):(api.ui.scene==='deck'||api.ui.scene==='homebound'&&atHome)?'deck':api.ui.scene==='prep'&&!state.travel?'prep':'map');
  const place=region.locations[state.place];
  const section=(overline,title)=>'<header class="cp-section-title">'+(overline?'<div class="cp-eyebrow">'+h(overline)+'</div>':'')+'<h2>'+h(title)+'</h2></header>';
  const stats=(list,ranges)=>Object.keys(pl.skillNames).map(key=>{
    const value=ranges?list[key].join('–'):list[key];
    return '<div><dt>'+h(pl.skillNames[key])+'</dt><dd>'+h(value)+'</dd></div>';
  }).join('');
  const loadout=(unit, caps=false)=>{
    const weapon=gear.weapons[unit.equipment.weaponId];
    const armor=armorAt(unit.equipment.armorId,unit.equipment.durability);
    return '<div class="cp-loadout'+(caps?' cp-loadout-compact':'')+'">'+
      '<span title="'+h(weapon.name)+'">'+icon(weapon.icon,17)+'<span>'+h(weapon.name)+'</span></span>'+
      '<span title="'+h(armor.name)+'">'+icon(armor.icon,17)+'<span>'+h(armor.name)+'</span><b>'+h(armor.mass)+'</b></span>'+
      '</div>';
  };

  function roster(){
    // Expertise travels with the person. Showing it here must not offer an
    // action at a distance or imply that the worker is already on the wagon.
    const skilled=state.home.jobs&&state.home.mode==='mobile'?
      core.preview(state,{type:'jobs'}).onRoad.known:[];
    const mobileRole=u=>!u.injury&&skilled.includes(u.id)?
      '<span class="cp-duty-mark" data-road-role title="'+h(pl.roadCareTip)+'" aria-label="'+h(pl.roadCare)+'">'+
         icon('HeartPulse',14)+(board.people.length<=4?h(pl.roadRole):'')+'</span>':'';
    return '<section class="cp-roster">'+
      '<header><div><div class="cp-eyebrow">'+h(pl.crewEyebrow)+'</div><h2>'+h(pl.rosterTitle)+'</h2></div>'+
      '<div class="cp-controls">'+(state.travel||scene==='prep'||scene==='services'?'':btn('prepare',icon('UsersRound',15)+h(pl.prep)))+
      '<b>'+board.people.length+' / 8</b></div></header>'+
      '<div class="cp-roster-grid">'+board.people.map(unit=>
        '<article class="cp-mini" data-cp-unit="'+h(unit.id)+'">'+api.portrait(unit,56)+
        '<div class="cp-mini-copy"><h3>'+h(unit.name)+mobileRole(unit)+'</h3>'+
          '<div class="cp-mini-status">'+
            '<span class="'+(unit.injury?'cp-consequence':'')+'" title="'+h(pl.hp)+'">'+icon('Heart',14)+h(unit.hp)+' / 10'+(unit.injury?' · '+h(pl.wound):'')+'</span>'+
            '<span title="'+h(pl.armor)+'">'+icon('Shield',14)+h(unit.equipment.durability)+'</span>'+
          '</div>'+
        '</div>'+loadout(unit,true)+'</article>').join('')+
      '</div></section>';
  }
  function reserveHint(link){
    if(board.people.length>=company.minimumSquad||!board.reserve.length)return '';
    return '<div class="cp-controls cp-hint" data-cp-reserve-note><span>'+h(pl.reserveHint.replace('{count}',board.reserve.length))+'</span>'+
      (link?btn('deck',icon('House',15)+h(state.home.jobs?pl.settlementTitle:dk.title)):'')+'</div>';
  }
  function timeBill(offer,travel){
    const arrived=state.hour+travel;
    const limit=mission({missionId:offer.missionId,offerId:offer.id,convoy:!!state.home.jobs}).limit;
    const min=core.hoursForBattle(1,!!offer.rescue),max=core.hoursForBattle(limit,!!offer.rescue);
    const roundHours=min===max?String(min):min+'–'+max;
    const next=period=>arrived-arrived%period+period;
    const hasWages=[...board.people,...board.reserve].some(u=>u.wage>0);
    const wage=hasWages?next(company.wagesEveryHours):Infinity,meal=next(company.rationsEveryHours);
    const costAt=Math.min(wage,meal),cost=wage===meal?pl.clockBoth:wage<meal?pl.clockPay:pl.clockMeal;
    const wording=arrived+max<costAt?pl.clockAfter:arrived+min>=costAt?pl.clockCertain:pl.clockMay;
    const span=pl.clockSpan.replace('{arrival}',arrived).replace('{time}',roundHours).replace('{rounds}',limit);
    const bill=board.mealSize?wording.replace('{cost}',cost).replace('{hour}',costAt):'';
    const wageAfterMeal=board.mealSize&&hasWages&&wage!==meal?' '+pl.clockPayLater.replace('{hour}',wage):'';
    const onRoad=(period,start=state.hour)=>start-start%period+period;
    const roadWage=hasWages?onRoad(company.wagesEveryHours):Infinity,roadMeal=onRoad(company.rationsEveryHours);
    const roadCosts=roadWage<=arrived?pl.clockBefore.replace('{cost}',roadWage===roadMeal?pl.clockBoth:pl.clockPay).replace('{hour}',roadWage):
      board.mealSize&&roadMeal<=arrived?pl.clockBefore.replace('{cost}',pl.clockMeal).replace('{hour}',roadMeal):'';
    return '<p class="cp-hint" data-cp-time-bill>'+h(span+(roadCosts?' '+roadCosts:'')+' '+bill+wageAfterMeal)+'</p>';
  }
  function home(){
    const local=!atHome;
    return '<section class="cp-home">'+
      '<div class="cp-home-hero">'+img('home','cp-cover','')+
        '<div class="cp-hero-text"><div class="cp-eyebrow">'+h(pl.homeEyebrow)+'</div><h2>'+h(place.name)+'</h2></div>'+
      '</div>'+
      '<div class="cp-recruit-head">'+section(pl.recruitEyebrow,local?pl.localRecruits:pl.recruitTitle)+
        '<div class="cp-controls">'+
        badge('Coins',pl.wageCurrent,board.people.reduce((a,u)=>a+u.wage,0))+
        btn('map',icon('Map',16)+h(pl.backMap),null,board.people.length>=company.minimumSquad)+'</div></div>'+
      reserveHint(true)+
      (local?'<p class="cp-hint">'+h(pl.enlistFound)+'</p><div class="cp-controls">'+['buckle','salvage'].filter(id=>state.cargo[id]>0).map(id=>btn('sell',h(pl.sell)+' '+h(market.items[id].name)+' · +'+market.items[id].price,id)).join('')+'</div>':'')+
      '<div class="cp-recruit-grid">'+board.recruits.map(recruit=>
        '<article class="cp-recruit" data-cp-recruit="'+h(recruit.id)+'">'+
          '<div class="cp-recruit-overview">'+api.portrait(recruit,80)+
            '<div><p class="cp-eyebrow">'+h(origins[recruit.origin].name)+'</p><h3>'+h(recruit.name)+'</h3></div></div>'+
          '<p class="cp-origin-note">'+h(origins[recruit.origin].role)+'</p>'+
          '<dl class="cp-stats">'+stats(recruit.ranges,true)+'</dl>'+
          loadout(recruit)+
          (recruit.trial?'<p class="cp-trial-info '+(recruit.trial.useful?'cp-gain':'')+'" data-cp-revealed="'+h(recruit.id)+'">'+
            h(pl.tested)+': '+h(pl.skillNames[recruit.trial.stat])+' '+h(recruit.trial.revealed.join('–'))+' · '+
            h((recruit.trial.useful?pl.trialGood:pl.trialLow)[recruit.trial.stat])+'</p>':'')+
          '<div class="cp-recruit-foot"><span>'+h(pl.wage)+': <b>'+h(recruit.wage)+'</b></span>'+
            '<div class="cp-controls">'+
            (!recruit.trial?btn('trial',icon('Search',15)+h(pl.tryRecruit)+' '+h(pl.skillNames[recruit.trialFocus].toLowerCase())+
              ' · '+company.trial.cost,recruit.id,false,!recruit.trialUseful||core.preview(state,{type:'trial',id:recruit.id}).fee>state.gold,
              recruit.trialUseful?pl.trialDuration+' · '+pl.trialEffects[recruit.trialFocus]:recruit.trialFocus==='skill'?pl.trialSameWhy:pl.trialKnownWhy):'')+
            (!recruit.trialUseful&&!recruit.trial?'<small class="cp-trial-known" title="'+h(recruit.trialFocus==='skill'?pl.trialSameWhy:pl.trialKnownWhy)+'">'+h(recruit.trialFocus==='skill'?pl.trialSame:pl.trialKnown)+'</small>':'')+
            btn('hire',icon('UserRoundPlus',16)+h(pl.hire)+' · '+h(recruit.cost),recruit.id,true,
              recruit.cost>state.gold||board.people.length>=8,pl.hireCost+': '+recruit.cost+' '+pl.money)+'</div></div>'+
        '</article>').join('')+'</div>'+
      (board.people.length<company.minimumSquad?'<p class="cp-hint">'+icon('Info',16)+h(pl.needRecruit)+'</p>':'')+
      (board.people.length>=company.minimumSquad&&atHome?btn('services',icon('House',16)+h(pl.homeServices)):'')+
      '</section>';
  }
  function onPath(move) {
    if(!move)return null;
    let clock=move.elapsed, scale=move.fuel===undefined?1:2;
    for(let i=1;i<move.path.length;i++){
      const start=move.path[i-1],stop=move.path[i];
      const way=region.roads.find(x=>(x.from===start&&x.to===stop)||(x.from===stop&&x.to===start));
      const length=way.hours*scale;
      if(clock>length){clock-=length;continue;}
      const a=region.locations[start],b=region.locations[stop],t=clock/length;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
    }
    return region.locations[move.to];
  }
  function houseOrders() {
    const house=state.home, moving=house.travel;
    const destination=api.ui.houseTarget&&region.locations[api.ui.houseTarget];
    const quote=destination?core.preview(state,{type:'moveHome',to:api.ui.houseTarget}):null;
    return '<section class="cp-house-orders" data-cp-house>'+
      '<header><b>'+h(house.mode==='fixed'?pl.houseFixed:pl.houseMobile)+'</b><span>'+
      (moving?h(region.locations[moving.from].name+' → '+region.locations[moving.to].name+' · '+(moving.duration-moving.elapsed)+' '+pl.hour):h(region.locations[house.place].name))+
      ' · '+h(pl.houseFuel)+' '+h(house.fuel)+'</span></header>'+
      (house.mode==='mobile'&&!moving?'<div class="cp-controls">'+
      Object.entries(region.locations).filter(([id])=>id!==house.place).map(([id,r])=>btn('house-target',h(r.name),id,id===api.ui.houseTarget)).join('')+'</div>':'')+
      (quote?'<div class="cp-house-bill">'+h(quote.hours)+' '+h(pl.hour)+' · '+h(quote.fuel)+' '+h(pl.houseMarchQuote)+
        btn('move-house',icon('House',15)+h(pl.houseSend),api.ui.houseTarget,true,!quote.canMove)+btn('move-house-paused',h(dk.sendPaused),api.ui.houseTarget,false,!quote.canMove)+
        (!quote.canMove&&atHome&&quote.fuel>house.fuel?btn('house-refuel',h(dk.buyFuel),null,false,state.gold<5||house.fuel>=24):'')+'</div>':'')+
      (api.schedule?api.schedule(state,api,selected):'<p class="cp-hint">'+h(moving?pl.houseWait:atHome?pl.houseMeet:pl.houseHint)+'</p>')+'</section>';
  }
  function map(){
    const sites=Object.entries(region.locations);
    const explorer=api.ui.place&&region.locations[api.ui.place];
    const homePlace=state.home.travel?.to??state.home.place;
    const quote=!explorer&&!berth.active&&api.ui.mapPane!=='house'?roads.encounter(state,selected):null;
    const stop=roads.row(quote,h,icon,btn);
    const strip=api.ui.mapPane==='house'?FuelJobs.schedule(state,api.ui.houseTarget,h,btn):stop;
    const roadBill=!state.travel&&!state.undertaking?core.preview(state,{type:'travel',to:atHome?(selected?.location??state.place):homePlace}):null;
    const exploreRations=explorer&&!state.travel&&!state.undertaking?core.preview(state,{type:'travel',to:api.ui.place}).rations:0;
    const wardSites=(selected?.wards||[]).filter(id=>state.home.mode==='mobile'||id===state.home.place);
    const rationShort=roadBill?Math.max(0,roadBill.rations-state.rations,(selected?.journey.rations||0)-state.rations,exploreRations-state.rations):0;
    const homeDot=onPath(state.home.travel)||region.locations[state.home.place];
    let dot=place;
    if(state.travel?.ferry)dot=berth.position;
    else if(state.travel){
      let left=state.travel.elapsed;
      const path=state.travel.path;
      for(let i=1;i<path.length;i++){
        const edge=region.roads.find(r=>(r.from===path[i-1]&&r.to===path[i])||(r.to===path[i-1]&&r.from===path[i]));
        if(left>edge.hours){left-=edge.hours;continue;}
        const fraction=left/edge.hours,start=region.locations[path[i-1]],stop=region.locations[path[i]];
        dot={x:start.x+(stop.x-start.x)*fraction,y:start.y+(stop.y-start.y)*fraction};break;
      }
    }
    const routeColor=(path,road)=>path?.some((p,i)=>p===road.from&&path[i+1]===road.to||p===road.to&&path[i+1]===road.from);
    const displayRoads=region.roads.map(road=>{
      const from=region.locations[road.from],to=region.locations[road.to];
      const active=state.travel?.path.some((path,i,paths)=>((path===road.from&&paths[i+1]===road.to)||(path===road.to&&paths[i+1]===road.from)));
      const through=!!stop&&routeColor(quote.direct.path,road);
      const extra=!!stop&&!through&&routeColor(quote.first.path,road);
      return '<path class="'+(active?'cp-trail-moving':through?'cp-trail-choice':extra?'cp-trail-detour':'cp-trail')+'" d="M'+from.x+','+from.y+' L'+to.x+','+to.y+'"/>';
    }).join('');
    const houseTrail=state.home.travel, houseRoute=api.ui.mapPane==='house';
    const homeStatus=region.locations[houseTrail?.to??state.home.place].name+
      (houseTrail?' · '+(houseTrail.duration-houseTrail.elapsed)+' '+pl.hour:'');
    const jobs=state.home.jobs?core.preview(state,{type:'jobs'}):null;
    const caretaker=jobs?.people.find(u=>u.job==='care'&&u.role==='lead');
    const patient=caretaker&&jobs.people.find(u=>u.id===caretaker.target);
    const summary=patient?pl.careMap.replace('{lead}',caretaker.name).replace('{patient}',patient.name).replace('{hours}',caretaker.left):jobs?.summary;
    const chooseHere=!houseRoute&&!berth.active&&!state.travel&&!state.undertaking&&board.offers.length>1;
    const choices=chooseHere?'<div class="cp-choice-list cp-choice-top" aria-label="'+h(pl.contractEyebrow)+'">'+
      board.offers.map(offer=>btn('select-offer',h(offer.name),offer.id,offer.id===selected?.id&&!explorer)).join('')+'</div>':'';
    const tabs='<div class="cp-map-tabs'+(core.canMuster(state)?' cp-assembly':'')+'"><div class="cp-controls">'+
      btn('contracts-tab',h(wk.offers+(board.offers.length?' · '+board.offers.length:'')),null,!houseRoute&&!berth.active)+
      btn('house-route',icon('Route',15)+' '+h(wk.route),null,houseRoute)+
      btn('deck',icon(state.home.jobs?'House':'LayoutGrid',15)+' '+h(core.canMuster(state)?pl.musterHere:state.home.jobs?pl.settlementTitle:wk.deck))+'</div>'+
      '<span>'+icon('House',15)+' '+h(homeStatus)+(summary?' · <span data-cp-jobs-summary>'+h(summary)+'</span>':'')+'</span>'+choices+'</div>';
    let card='';
    if(explorer&&!state.travel&&!state.undertaking&&api.ui.place!==state.place) {
      const way=core.preview(state,{type:'travel',to:api.ui.place});
      card='<section class="cp-offer-card">'+section(pl.destination,explorer.name)+
        btn('travel',icon('Footprints',16)+' '+h(dk.walkPlain),api.ui.place,true,state.rations<way.rations)+
        '<p>'+h(pl.routeVia)+': '+way.path.slice(1).map(key=>h(region.locations[key].name)).join(' → ')+'</p>'+
        '<p>'+h(pl.moveLabel)+': '+way.hours+' '+h(pl.hour)+' · '+h(pl.rationUse)+': '+way.rations+'</p>'+
        '<p class="cp-hint" data-cp-no-local>'+h(pl.noOfferHere)+'</p></section>';
    }else if(!selected){
      card='<p class="cp-hint">'+h(pl.noNewContracts)+'</p><div class="cp-summary" data-cp-summary-completed>'+
        badge('ScrollText',pl.completedCount,state.completed.filter(e=>!e.relief).length)+
        badge('Trophy',pl.completedWins,state.completed.filter(e=>!e.relief&&e.outcome==='win').length)+'</div>';
    }else{
      const moving=state.undertaking?.offerId===selected.id;
      const atTarget=moving && !state.travel;
      const crossing=atTarget&&selected.intelligence?.house&&selected.intelligence.wheel;
      const staffGap=selected.rescue?0:Math.max(0,company.minimumSquad-board.people.length);
      const time=state.travel?state.travel.duration-state.travel.elapsed:selected.journey.hours;
      // A local relief offer must not hide a legal uncontracted trip to the moving home.
      // No auto-join, time advance, reservation, or promise that the team will be complete.
      const meeting=houseTrail&&state.home.jobs&&state.home.crew.length&&board.people.length<company.minimumSquad&&
        roadBill&&!state.undertaking&&!state.travel&&(selected.rescue||selected.location===homePlace||state.place===homePlace);
      const catchUp=!meeting?'':(state.place!==homePlace&&selected.location!==homePlace?
          btn('travel',icon('Footprints',16)+' '+h(dk.walkPlain+' → '+region.locations[homePlace].name),
              homePlace,false,roadBill.rations>state.rations):'')+
        '<p class="cp-hint" data-cp-meet-home>'+h((homePlace===state.place?pl.meetHere:pl.meetHouse)
            .replace('{place}',region.locations[homePlace].name)
            .replace('{home}',state.hour+houseTrail.duration-houseTrail.elapsed)
            .replace('{team}',state.hour+roadBill.hours)
            .replace('{cost}',roadBill.rations))+'</p>';
      const ob=selected.brief, bb=pl.contractBrief;
      const prompt=ob.punctualNow?bb.punctual:state.hour>selected.earlyUntil?bb.missed:bb.tooFar;
      const when=selected.earlyBonus?'<p data-cp-bonus>'+h(prompt.replace('{n}',selected.earlyBonus).replace('{at}',selected.earlyUntil))+'</p>':'';
      const brief='<div class="cp-contract-brief" data-cp-contract-brief><p><b>'+h(bb.goals+' '+ob.goals+' · '+bb.enemies+' '+(ob.enemies||bb.noCrew))+'</b> · '+
        h(ob.loaned?bb.loaned:bb.scaling.replace('{cap}',ob.cap))+'</p>'+
        (ob.complete===null?'<p>'+h(bb.relief)+'</p>':'<p>'+h(bb.complete+' '+ob.complete+' · '+bb.each+' '+selected.rate+' · '+bb.bonus+' +'+selected.fullBonus)+
          '</p>'+when)+'</div>';
      card='<article class="cp-offer-card'+(atTarget?' cp-arrived':'')+'" data-cp-offer="'+h(selected.id)+'">'+
        '<div class="cp-offer-head"><span class="cp-eyebrow">'+h(pl.contractType[selected.missionId])+' · '+h(selected.patron)+'</span><h3>'+h(selected.name)+'</h3></div>'+brief+
        (selected.id==='first-ford'&&state.home.jobs?'<p class="cp-hint" data-maryna-offer>'+h(pl.mOffer)+'</p>':'')+
        (atTarget?intel.brief(selected,state,board.people,h):'')+
        (atTarget?(crossing?'<p class="cp-wheel-call" data-mill-brief>'+h(intel.warning(selected.intelligence))+'</p>':
          '<p class="cp-hint">'+icon('Footprints',16)+h(pl.arrived)+'</p>')+
          btn('begin',icon('Swords',17)+h(crossing?pl.scout.ordinary:pl.beginBattle),null,true)+
          (crossing?btn('begin-wheel',icon('Route',16)+h(pl.scout.ride),null,false,false,pl.scout.noCost):'')+
          btn('leave-offer',icon('Undo2',16)+h(pl.leaveOffer)):
          moving?'<div class="cp-travelbar"><span class="cp-eyebrow">'+h(pl.onRoad)+'</span>'+
             '<progress max="'+state.travel.duration+'" value="'+state.travel.elapsed+'" aria-label="'+h(pl.onRoad)+'"></progress></div>':
          btn('accept',icon('Footprints',17)+h(staffGap===1?pl.recruitOne:staffGap?pl.recruitMinimum.replace('{count}',company.minimumSquad):pl.setOut),selected.id,true,
            !!state.travel||!!state.undertaking||!!staffGap||!selected.reachable))+
        (!moving&&!state.travel&&!state.undertaking&&selected.location!==state.place?btn('travel',icon('Footprints',16)+' '+h(dk.walkPlain),selected.location,false,!selected.reachable):'')+
        catchUp+(staffGap?reserveHint(false):'')+
        (!atTarget?intel.brief(selected,state,board.people,h):'')+
        (!state.undertaking||moving?timeBill(selected,atTarget?0:time):'')+
        (!moving&&!state.travel&&!state.undertaking&&selected.location!==state.place?'<p class="cp-hint">'+h(dk.plainHint)+'</p>':'')+
        (wardSites.length?'<details class="cp-ward-offer" '+(state.h2.pledge?.offerId===selected.id?'open':'')+'><summary>'+
          (state.h2.pledge?.offerId===selected.id?h(wk.with+': '+region.locations[state.h2.pledge.place].name):h(wk.pledge+(wardSites.length===1?' · '+region.locations[wardSites[0]].name:'')))+'</summary>'+
          '<p class="cp-hint" data-cp-ward-terms>'+h((state.home.mode==='fixed'?wk.termsFixed:wk.terms)
            .replace('{trial}',wards.trial).replace('{iron}',wards.iron).replace('{sale}',market.items.salvage.price).replace('{price}',wards.price))+'</p>'+
          '<div class="cp-controls">'+wardSites.map(id=>
            btn('ward-pledge',h(region.locations[id].name+' · '+wk.freeLeft.replace('{left}',Math.max(0,wards.trial-state.h2.sites[id].used))),
              selected.id+'|'+id,state.h2.pledge?.place===id&&state.h2.pledge?.offerId===selected.id)).join('')+
            (state.h2.pledge?.offerId===selected.id?btn('ward-clear',h(wk.cancel)):'')+'</div></details>':'')+
        '<p>'+h(selected.description)+'</p>'+
        (selected.cargoNote?'<p class="cp-hint" data-cp-cargo>'+icon('Package',16)+h(selected.cargoNote)+'</p>':'')+
        '<dl><div><dt>'+h(pl.destination)+'</dt><dd>'+h(region.locations[selected.location].name)+'</dd></div>'+
        (selected.rescue?'<div><dt>'+h(pl.reliefHint)+'</dt></div>':
          '')+
        (!atTarget?'<div><dt>'+h(pl.moveLabel)+'</dt><dd>'+h(time)+' '+h(pl.hour)+'</dd></div>':'')+
        ((!moving&&selected.journey.gold)?'<div><dt>'+h(pl.wagesLabel)+'</dt><dd>'+h(selected.journey.gold)+'</dd></div>':'')+
        ((!moving&&selected.journey.rations)?'<div><dt>'+h(pl.rationUse)+'</dt><dd>'+h(selected.journey.rations)+'</dd></div>':'')+
        '</dl>'+
        (!selected.rescue&&board.people.length<company.minimumSquad?'<p class="cp-hint">'+icon('Info',16)+h(pl.needRecruit)+'</p>':'')+
        '</article>';
    }
    return '<section class="cp-map-layout">'+
      '<div class="cp-map-panel">'+
        '<div class="cp-map-stage">'+img('map','cp-map-image',pl.mapLabel)+
          '<svg preserveAspectRatio="none" viewBox="0 0 100 100" class="cp-paths" aria-hidden="true">'+displayRoads+berth.path+'</svg>'+
          sites.map(([id,item])=>
            '<button type="button" class="cp-marker'+(selected?.location===id?' cp-marker-choice':'')+'" '+a('marker',id)+
              ' aria-label="'+h(item.name)+'" style="--cp-x:'+item.x+'%;--cp-y:'+item.y+'%">'+
              '<i>'+icon(item.icon,20)+'</i><span>'+h(item.name)+'</span></button>').join('')+
          '<span class="cp-token cp-house-token" aria-label="'+h(pl.houseTitle)+'" style="--cp-x:'+homeDot.x+'%;--cp-y:'+homeDot.y+'%">'+icon('House',17)+'</span>'+
          '<span class="cp-token" aria-label="'+h(state.name)+'" style="--cp-x:'+dot.x+'%;--cp-y:'+dot.y+'%">'+icon('Flag',17)+'</span>'+
        '</div>'+
        strip+'<div class="cp-map-controls">'+
          '<span>'+icon('MapPin',16)+h(target?place.name+' → '+target.name:place.name)+'</span>'+
          btn('pause',icon(state.paused?'Play':'Pause',16)+h(state.travel?(state.paused?pl.resume:pl.pause):(state.paused?pl.resumeClock:pl.pauseClock)))+
          (!state.travel&&!state.undertaking?(atHome?btn('services',icon('House',16)+h(pl.homeServices)):'')+
            (board.canHire?btn('hire-scene',icon('UsersRound',16)+h(atHome?pl.openRecruit:pl.localRecruits)):'')+
            (!atHome&&!stop&&state.place!==homePlace&&!state.home.travel?btn('travel',icon('House',16)+h(pl.homeTravel.replace('{place}',region.locations[homePlace].name)),homePlace,false,roadBill?.rations>state.rations):''):'')+
          (roadBill&&rationShort?btn('buy-road-ration',icon('Package',16)+h(atHome?pl.bulkRations:pl.roadProvisions)+' ×'+rationShort+' · '+rationShort*(atHome?market.items.rations.price:market.roadRationPrice),rationShort,false,state.gold<rationShort*(atHome?market.items.rations.price:market.roadRationPrice)):'')+
          berth.action+(board.lastReport&&!state.travel&&!state.undertaking?btn('show-report',icon('ScrollText',16)+h(strip?pl.mapReport:pl.reports),null,false,false,pl.reports):'')+
        '</div>'+
      '</div>'+
      '<aside class="cp-offers">'+(berth.solo?'':tabs)+(houseRoute?houseOrders():berth.active?berth.card:card)+'</aside></section>';
  }
  function routeCost(plan, mode) {
    return '<li data-cp-plan="'+h(mode)+'" data-cp-id="'+h(plan.offerId)+'"><strong>'+h(plan.name)+'</strong><div>'+
      '<span>'+icon('Clock3',14)+h(plan.hours)+' '+h(pl.hour)+'</span>'+
      '<span>'+icon('Coins',14)+h(pl.furtherWages)+': '+h(plan.gold)+'</span>'+
      '<span>'+icon('Package',14)+h(pl.furtherRations)+': '+h(plan.rations)+'</span>'+
      (plan.bonus?'<span class="cp-gain">'+h(pl.paySaved)+' +'+h(plan.bonus)+'</span>':'')+
      (plan.lost?'<span class="cp-consequence">'+h(pl.payLost)+' −'+h(plan.lost)+'</span>':'')+
      '</div></li>';
  }
  function careNote(plan) {
    const n=plan.injured.length, wounds=plan.injured.filter(u=>u.injury).length;
    return h(pl.healBill.replace('{count}',n).replace('{wounds}',wounds).replace('{cost}',plan.clinic.cost)
      .replace('{hours}',plan.clinic.hours).replace('{total}',n*plan.clinic.cost).replace('{span}',n*plan.clinic.hours))+
      (state.home.jobs?' '+h(pl.careAlternative):'');
  }
  function planCards(plan) {
    const showKeys=['first-recover','second-ford','road-toll','southern-ford'];
    const order=[...plan.direct].sort((a,b)=>(b.bonus>0)-(a.bonus>0)||
      Math.max(0,showKeys.indexOf(a.offerId))-Math.max(0,showKeys.indexOf(b.offerId))||a.hours-b.hours).slice(0,2).map(x=>x.offerId);
    const course=(mode,title,description,amount,show=true)=>
      !show?'':'<article class="cp-plan-card"><h3>'+h(title)+'</h3>'+
      (description?'<p>'+h(description)+'</p>':'')+
      (amount?'<div class="cp-service-meta">'+
        badge('Coins',pl.fees,amount.cost)+badge('Clock3',pl.elapsed,amount.hours+' '+pl.hour)+
        (mode==='train'?badge('Gem',pl.itemUsed,pl.buckleUsage):
          plan.cargo.buckle?badge('Gem',pl.keepOrSell,market.items.buckle.price):'')+
      '</div>':'')+
      '<ul class="cp-plan-list">'+order.map(id=>plan[mode].find(o=>o?.offerId===id)).filter(Boolean).map(offer=>routeCost(offer,mode)).join('')+'</ul></article>';
    return '<div class="cp-plans">'+
      course('direct',pl.planGo,'',null,plan.direct.length>0)+
      course('heal',pl.planHeal,pl.healOneRoute,null,plan.injured.length>0&&plan.heal.length>0)+
      course('train',pl.planTrain,pl.trainingInfo,plan.lesson,plan.canTrain&&plan.train.length>0)+
      '</div>';
  }
  function growthActions(type,unit){
    const base=type==='yardTrain'?'yard-train':type;
    return '<div class="cp-controls">'+core.growth.skills.map(skill=>{
      const data=skills[skill];if(!data)return '';
      const q=core.preview(state,{type,id:unit.id,skill});
      const key=type==='promote'?base+'-'+skill:base+(skill==='relay'?'':'-'+skill);
      const text=pl.errors[q.reason]||data.description;
      return '<div>'+btn(key,icon(data.icon,15)+' '+h(data.name)+(type==='train'?' · '+q.cost:''),unit.id,false,!!q.reason,text)+
        (q.reason?'<small class="cp-consequence">'+h(text)+'</small>':'')+'</div>';
    }).join('')+'</div>';
  }
  function mentors(reserve){
    if(state.growth!=='history'||!reserve)return '';
    const options=[];
    for(const field of board.people)for(const [student,teacher] of [[field,reserve],[reserve,field]]){
      if(core.growth.skills.some(k=>student.skills.includes(k)))continue;
      const skill=core.growth.skills.find(k=>teacher.skills.includes(k));
      if(!skill||!skills[skill])continue;
      const q=core.preview(state,{type:'mentor',id:student.id,teacher:teacher.id,skill});
      options.push(btn('mentor-'+skill,h(teacher.name+' → '+student.name+' · '+skills[skill].name),student.id+'|'+teacher.id,false,!!q.reason,pl.errors[q.reason]||skills[skill].description));
    }
    return '<details><summary>'+h(pl.growth.mentor)+'</summary><p class="cp-hint">'+h(pl.growth.mentorTerms)+'</p>'+
      '<div class="cp-controls">'+(options.length?options.join(''):h(pl.growth.noTeacher))+'</div></details>';
  }
  function lessonReceipt(){
    const n=api.ui.directLesson, unit=n&&state.roster[n.id];
    if(!unit?.skills.includes(n.skill)||state.hour!==n.to)return '';
    if(n.receipt)return n.receipt;
    const words=pl.lessonReceipt, jobs=state.home.jobs&&core.preview(state,{type:'jobs'});
    const healed=jobs?.log.filter(e=>e.code==='heal'&&e.hour>n.hour&&e.hour<=n.to).map(e=>state.roster[e.id]?.name).filter(Boolean)||[];
    const care=jobs?.tasks.find(t=>t.id==='care'&&t.workers.length&&t.target);
    return n.receipt='<aside class="cp-lesson-receipt" data-cp-lesson-receipt role="status"><b>'+
      h(unit.name+' · '+skills[n.skill].name+' · '+(n.to-n.hour)+' h')+'</b><p>'+
      h(words.money+': '+n.gold+' → '+state.gold+' · '+pl.rations+': '+n.rations+' → '+state.rations+
        (state.arrears!==n.debt?' · '+words.debt+': '+n.debt+' → '+state.arrears:''))+'</p>'+
      (healed.length||care?'<p>'+h([healed.length?words.healed+' '+healed.join(', '):'',care?
        words.caring+' '+state.roster[care.target].name+' · '+care.left+' h':''].filter(Boolean).join(' · '))+'</p>':'')+
      '</aside>';
  }
  function services() {
    const plan=board.planning;
    const service=(type,people,none)=>{
      const isTrain=type==='train';
      return '<section class="cp-service-block">'+section(isTrain?pl.trainingWho:pl.healLabel,isTrain?pl.training:pl.planHeal)+
        (isTrain?'<p class="cp-service-note">'+h(pl.trainingInfo)+'</p>':people.length?'<p class="cp-service-note" data-cp-heal-bill>'+careNote(plan)+'</p>':'')+
        (!people.length?'<p class="cp-hint">'+h(none)+'</p>':people.map(unit=>{
          const quote=core.preview(state,{type,id:unit.id});
          return '<article class="cp-service-person" data-cp-service="'+type+'" data-cp-id="'+h(unit.id)+'">'+
            api.portrait(unit,45)+'<div class="cp-service-person-info"><b>'+h(unit.name)+'</b><span>'+
            h(isTrain?pl.unknown:(pl.hp+' '+unit.hp+' → 10'+(unit.injury?' · '+pl.wound:'')))+'</span></div>'+
            (isTrain?growthActions('train',unit):btn(type,icon('HeartHandshake',15)+h(pl.heal)+' · '+quote.cost,unit.id,true,!!quote.reason,quote.reason?pl.errors[quote.reason]:''))+
            '<div class="cp-service-bill">'+
              badge('Clock3',pl.elapsed,quote.hours+' '+pl.hour)+
              badge('Coins',pl.serviceWages,quote.gold)+badge('Package',pl.serviceRations,quote.rations)+
              (isTrain?badge('Gem',pl.keepOrSell,quote.value):'')+
            '</div>'+
            (!isTrain&&quote.reason?'<small class="cp-consequence">'+h(pl.errors[quote.reason])+'</small>':'')+

          '</article>';
        }).join(''))+
        (people.length&&core.preview(state,{type,id:people[0].id}).terms.length?'<h3 class="cp-terms-title">'+h(isTrain?pl.serviceTerms:pl.healOneRoute)+'</h3><ul class="cp-plan-list">'+core.preview(state,{type,id:people[0].id}).terms.filter(Boolean).map(o=>routeCost(o,type)).join('')+'</ul>':'')+'</section>';
    };
    const marketBox='<section class="cp-service-block">'+section(pl.supplyPurpose,pl.marketTitle)+
        '<div class="cp-market-stock">'+['buckle','salvage'].map(id=>{
          const amount=state.cargo[id], thing=market.items[id];
          return '<div>'+icon(thing.icon,17)+'<span>'+h(thing.name)+' × '+amount+'</span>'+
            btn('sell',h(pl.sell)+' · +'+thing.price,id,false,!amount,thing.name)+'</div>';
        }).join('')+'<div>'+icon('Package',17)+'<span>'+h(pl.rations)+' · '+h(state.rations)+'</span>'+
        btn('buy-ration',h(pl.buyRations)+' · '+market.items.rations.price,null,false,state.gold<market.items.rations.price)+
        (board.mealSize>=2?btn('buy-meal',h(pl.buyMeal)+' +'+board.mealSize+' · '+board.mealSize*market.items.rations.price,null,false,state.gold<board.mealSize*market.items.rations.price):'')+
        '</div></div></section>';
    return '<section class="cp-home cp-services"><div class="cp-services-head">'+section(pl.homeEyebrow,pl.homeServices)+btn('deck',icon(state.home.jobs?'House':'LayoutGrid',16)+' '+h(state.home.jobs?pl.settlementTitle:dk.title))+
      '<div class="cp-controls">'+btn('hire-scene',icon('UsersRound',16)+h(pl.openRecruit))+
       btn('prepare',icon('Shield',16)+h(pl.repairRoute),null,false,!board.people.length)+
       btn('map',icon('Map',16)+h(pl.backMap),null,true)+'</div></div>'+
      lessonReceipt()+'<div class="cp-service-columns">'+marketBox+service('heal',plan.injured,pl.notWounded)+
        (state.growth==='promotion'?'':service('train',[...board.people,...board.reserve].filter(unit=>!core.growth.skills.some(k=>unit.skills.includes(k))),pl.trainingRequirement))+'</div></section>';
  }
  function preparation(){
    const unit=board.people.find(x=>x.id===api.ui.unit)||board.people[0];
    if(!unit)return '';
    const inTown=board.planning.atHome;
    const unitBtns=board.people.map(person=>
      '<button type="button" '+a('pick-prep',person.id)+' class="cp-prep-unit'+(unit.id===person.id?' cp-prep-active':'')+'">'+
      api.portrait(person,48)+'<span><b>'+h(person.name)+'</b><small>'+h(pl.hp)+' '+person.hp+
      ' · '+h(pl.mass)+' '+armorAt(person.equipment.armorId,person.equipment.durability).mass+'</small><small>'+h((person.startSlot<4?pl.front:pl.back)+' '+(person.startSlot%4+1))+'</small></span></button>').join('');
    const slotGrid=Array.from({length:8},(_,index)=>{
      const occupant=board.people.find(p=>p.startSlot===index);
      const text=(index<4?pl.front:pl.back)+' '+((index%4)+1)+' · '+(occupant?.name??pl.spareSlot);
      return btn('slot',icon('Grid2X2',14)+h(text),index,unit.startSlot===index,false,pl.slotLabel+' '+(index+1));
    }).join('');
    const chooseGear=kind=>{
      const type=kind==='armor' ? gear.armors:gear.weapons, field=kind+'Id';
      return '<div class="cp-gear-choice">'+section(pl.gear,inTown?(kind==='armor'?pl.replaceArmor:pl.replaceWeapon):(kind==='armor'?pl.swapArmor:pl.swapWeapon))+
        '<div class="cp-controls">'+(inTown?Object.entries(type).filter(([id,g])=>id!==unit.equipment[field]&&!g.craftOnly).map(([id,g])=>{
          const qt=core.preview(state,{type:'trade',kind,id:unit.id,gearId:id});
          return btn('trade-'+kind,icon(g.icon,15)+h(g.name)+' · '+qt.cost,id,false,state.gold<qt.cost,pl.tradeQuote);
        }):[]).join('')+'</div>'+
        '<div class="cp-controls">'+board.people.filter(other=>other.id!==unit.id&&
          (other.equipment[field]!==unit.equipment[field]||(kind==='armor'&&other.equipment.durability!==unit.equipment.durability))).map(other=>
            btn('swap-'+kind,h(pl.swapWith)+' '+h(other.name)+' · '+h(type[other.equipment[field]].name)+
              (kind==='armor'?' '+other.equipment.durability+'/'+type[other.equipment[field]].durability+' · '+h(pl.mass.toLowerCase())+' '+armorAt(other.equipment.armorId,other.equipment.durability).mass:''),other.id,false,false,
              kind==='armor'?pl.armor+' '+unit.equipment.durability+'/'+type[unit.equipment[field]].durability+' → '+other.equipment.durability+'/'+type[other.equipment[field]].durability:'')
          ).join('')+'</div></div>';
    };
    const fee=(gear.armors[unit.equipment.armorId].durability-unit.equipment.durability)*market.repairPerPoint;
    const reserve=board.reserve[0], bench=state.home.jobs?btn('deck',icon('House',15)+h(pl.settlementTitle)):inTown?'<div class="cp-house-bill"><b>'+h(pl.houseCrew)+': '+h(reserve?.name??pl.houseEmpty)+'</b>'+
      btn('reserve-stay',icon('House',15)+h(reserve?pl.houseExchange:pl.houseStay),unit.id)+
      (reserve?btn('reserve-join',icon('UsersRound',15)+h(pl.houseJoin),reserve.id,false,board.people.length>=8):'')+'</div>':'';
    const duty=state.home.jobs&&core.preview(state,{type:'jobs'}).onRoad?.known.includes(unit.id);
    const known=(duty?'<p class="cp-hint" data-road-care>'+h(pl.roadCareTip)+'</p>':'')+(unit.skills.length?'<p class="cp-hint">'+h(pl.relays)+': '+unit.skills.map(s=>h(skills[s].name)).join(', ')+'</p>':'');
    const batch=core.preview(state,{type:'repairSquad'});
    return '<section class="cp-home cp-prep"><div class="cp-services-head">'+section(pl.crewEyebrow,pl.gearTitle)+
      '<div class="cp-controls">'+(inTown&&batch.repairs.length>=2?btn('repair-squad',icon('Hammer',15)+h(pl.repairSquad+' · '+batch.cost),
        null,false,!!batch.reason,batch.reason?pl.errors[batch.reason]:null):'')+
      (inTown?btn('services',icon('House',16)+h(pl.homeServices)):'')+btn('map',icon('Map',16)+h(pl.backMap),null,true)+'</div></div>'+
      '<nav class="cp-prep-units">'+unitBtns+'</nav>'+
      '<div class="cp-prep-columns"><section class="cp-service-block">'+section(pl.chosenUnit,unit.name)+'<p class="cp-hint" data-cp-current-slot role="status">'+h((unit.startSlot<4?pl.front:pl.back)+' '+(unit.startSlot%4+1))+'</p>'+
      '<div class="cp-prep-selected">'+api.portrait(unit,90)+'<div>'+
        '<p>'+icon('Heart',14)+' '+h(unit.hp)+' / 10'+(unit.injury?' · '+h(pl.wound):'')+'</p>'+
        loadout(unit)+'<p class="cp-equipped-armor">'+icon('Shield',15)+' '+h(pl.armor)+' '+h(unit.equipment.durability)+'/'+h(gear.armors[unit.equipment.armorId].durability)+
        ' · '+h(pl.mass)+' '+h(armorAt(unit.equipment.armorId,unit.equipment.durability).mass)+'</p>'+known+
        (inTown&&fee?btn('repair',icon('Hammer',15)+h(pl.repair)+' · '+fee,unit.id,true,state.gold<fee):'')+
      '</div></div><dl class="cp-stats">'+stats(unit.stats,false)+'</dl>'+
      bench+(state.growth==='promotion'&&!core.growth.skills.some(k=>unit.skills.includes(k))?'<h3>'+h(pl.growth.title)+'</h3>'+growthActions('promote',unit):'')+'</section>'+
      '<section class="cp-service-block cp-lineup">'+section(pl.formation,pl.position.replace('{name}',unit.name))+'<p class="cp-hint">'+h(pl.switchHint)+'</p><div class="cp-slot-grid">'+slotGrid+'</div></section>'+ 
      '<section class="cp-service-block">'+chooseGear('armor')+chooseGear('weapon')+
      (!inTown?'<p class="cp-hint">'+h(pl.gearTravel)+'</p>':'')+'</section></div></section>';
  }
  // Only completed jobs from the hours charged for THIS contract. A historical
  // report is not evidence of where a person is now, or a movement order.
  function shift(result){
    if(!state.home.jobs)return '';
    const from=result.hour-core.hoursForBattle(result.rounds,!!result.relief);
    const lines=[];
    for(const e of state.home.jobs.log){
      if(e.hour<=from||e.hour>result.hour||!Object.hasOwn(pl.atHomeDuring,e.code))continue;
      const label=pl.atHomeDuring[e.code].replace('{who}',state.roster[e.id]?.name||'');
      const t=state.home.travel;
      const ride=e.code==='heal'&&((t&&state.hour-t.elapsed<e.hour)||
        state.home.jobs.log.some(x=>x.code==='arrive'&&x.hour>=e.hour&&x.hour<=result.hour));
      const where=ride?pl.houseMoving:e.code==='heal'&&state.hour>result.hour?pl.settlementTitle:region.locations[e.place].name;
      lines.push(e.hour+' · '+where+': '+label);
    }
    if(!lines.length)return '';
    return '<div data-cp-shift>'+btn('care-from-report',icon('House',15)+h(lines.join(' / ')),null,false,false,pl.lookHome)+'</div>';
  }
  function rating(result){
    if(result.offerId==='first-ford'&&result.convoyReason){
      const {intro,advice,details}=ford.closeText(result),lastHit=api.reportLine?.(result);
      const losses=result.units.filter(u=>u.dead).map(u=>state.roster[u.id]?.name||u.id);
      const lossSummary=losses.length?'Polegli lub zostali na polu: '+losses.join(', ')+'.':
        'Nikt nie poległ ani nie został na polu.';
      const moments=(result.reckoning||[]).slice(0,3).map(row=>{
        if(row.kind==='interrupted')return '<li data-g4-moment>'+h('Runda '+row.round+': '+row.foe+' przerwał prowadzenie rodziny '+row.family+'; cios otrzymał przewodnik: '+row.who+'.')+'</li>';
        if(row.kind==='march'){
          const key=row.remaining===0?'momentMarchDone':row.remaining===1?'momentMarchDuskOne':'momentMarchDuskMany';
          return '<li data-g4-moment>'+h(ford.say(key,row)+'.')+'</li>';
        }
        const title=ford.say(row.at?'momentAt':'momentRound',row);
        const key={cross:'momentCross',down:'momentDown',dusk:row.family?'momentDuskFamily':'momentDusk',
          completed:'momentComplete',withdraw:'momentWithdraw',noEscort:'momentNoEscort',lastRaider:'momentLastRaider'}[row.kind];
        const what=ford.say(key||'momentDusk',{...row,whoCase:row.who?ford.accusative(row.who):'',foeCase:row.foe?ford.accusative(row.foe):''});
        const near=row.near, action=near?.action;
        const place=near?.distance===0?ford.say('momentHere'):near?ford.say('momentAway',{fields:ford.fieldCount(near.distance)}):'';
        const how=near?ford.say(({guard:'momentGuard',attack:'momentAttack',move:'momentMove',return:'momentMove',disengage:'momentMove',
          pasteMove:'momentMove',rescue:'momentRescue',none:'momentNone'})[action?.type]||'momentNear',{...near,...action,place,targetCase:action?.target?ford.accusative(action.target):''}):'';
        return '<li data-g4-moment>'+h(title+what+(how?'; '+how:'')+'.')+'</li>';
      }).join('');
      return '<section class="cp-result cp-g4-result" data-g4-report>'+
        '<div class="cp-result-hero">'+img('field','cp-cover','')+
        '<div class="cp-hero-text"><div class="cp-eyebrow">'+h(ford.say('endTitle'))+'</div>'+
        '<h2 data-g4-end-cause>'+h(intro)+'</h2><p data-g4-end-advice>'+h(advice)+'</p></div></div>'+
        (result.convoyReason.guiding?'<p class="cp-hint" data-g4-loss-summary>'+h(lossSummary)+'</p>':'')+
        (moments?'<section class="cp-g4-reckoning" data-g4-reckoning><h3>'+h(ford.say('momentTitle'))+'</h3><ol>'+moments+'</ol></section>':'')+
        (lastHit?'<p class="cp-hint cp-g4-last-hit" data-g4-event="attack">'+h(lastHit)+'</p>':'')+
        (details.length?'<ul class="cp-hint" data-g4-family-close>'+details.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>':'')+
        '<div class="cp-result-grid">'+result.units.map(change=>{
          const u=state.roster[change.id]||change;
          const status=change.dead?'unitDead':change.injury?'unitHurt':'unitSafe';
          return '<article class="cp-result-unit'+(change.dead?' cp-is-dead':change.injury?' cp-is-wound':'')+'" data-cp-result-unit="'+h(change.id)+'">'+
            api.portrait(u,56)+'<div><h3>'+h(u.name)+'</h3><span>'+h(ford.say(status))+'</span><p>'+h(ford.say('unitResult',change))+'</p></div></article>';
        }).join('')+'</div></section>';
    }
    const job=core.preview(state,{type:'report',id:result.offerId});
    const changes=shift(result);
    const survivors=new Set(result.units.filter(u=>!u.dead&&!u.loaned&&state.roster[u.id]&&!state.roster[u.id].dead).map(u=>u.id));
    const armorLost=result.units.filter(u=>survivors.has(u.id))
      .reduce((n,u)=>n+Math.max(0,u.beforeArmor-u.armorLeft),0);
    const repair=core.preview(state,{type:'repairSquad'}).repairs.filter(r=>survivors.has(r.id)).reduce((n,r)=>n+r.cost,0);
    const kept=result.loot.filter(item=>!result.wardGiven||item.itemId!=='salvage');
    const loot=kept.length?kept.map(item=>'<span>'+icon(market.items[item.itemId].icon,16)+
      h(market.items[item.itemId].name)+' × '+h(item.qty)+(item.itemId==='buckle'?' · '+h(pl.buckleFrom):'')+'</span>').join(''):'<span>'+h(pl.nothing)+'</span>';
    return '<section class="cp-result">'+
      '<div class="cp-result-hero">'+img('field','cp-cover','')+
        '<div class="cp-hero-text"><div class="cp-eyebrow">'+h(pl.resultEyebrow)+(job?' · '+h(job.name):'')+'</div>'+
        '<h2>'+h(pl.outcomes[result.outcome])+'</h2></div></div>'+
      '<header class="cp-report-actions">'+changes+berth.action+
        (!changes&&atHome&&state.home.jobs&&!result.relief?btn('care-from-report',icon('HeartPulse',16)+h(pl.openCare)):'')+
        (result.relief&&result.rescued?btn('hire-from-report',icon('UsersRound',16)+h(pl.localRecruits),null,true):
          !atHome?(state.home.travel?'':btn('home-from-report',icon('House',16)+h(pl.headHome))):btn('services-from-report',icon('House',16)+h(pl.homeServices)))+
        btn('close-report',icon('Map',17)+h(pl.closeReport),null,!(result.relief&&result.rescued))+'</header>'+
      '<div class="cp-summary">'+badge('Goal',pl.count,result.progress.done+' / '+result.progress.total)+
        badge('Coins',result.relief?pl.reliefStipend:pl.payment,'+'+result.payout)+
        (result.relief&&result.contributedRations?badge('Package',pl.reliefRations,'+'+result.contributedRations):'')+
        (result.punctual?badge('Timer',pl.earlyBonus,'+'+result.punctual):'')+
        (result.upkeep.foodCredit?badge('Package',pl.foodCredit,'+'+result.upkeep.foodCredit,pl.arrearsHint):'')+
        badge('Flag',pl.renown,(result.renown>=0?'+':'')+result.renown)+
        (survivors.size?'<span class="cp-badge" data-cp-repair-report>'+icon('Shield',15)+
          h(pl.armorBill.replace('{loss}',armorLost?'−'+armorLost:'0').replace('{cost}',repair))+'</span>':'')+'</div>'+
      (result.manifest?'<div class="cp-manifest" data-cp-manifest>'+core.preview(state,{type:'manifest',id:job.id}).map(r=>'<span>'+icon(r.icon,15)+' '+h(r.name)+' · '+h(r.detail)+'</span>').join('')+'</div>':'')+
      (api.reportLine?'<p class="cp-hint" data-cp-closing>'+h(api.reportLine(result))+'</p>':'')+
      (!result.relief&&board.planning.injured.length?'<p class="cp-hint" data-cp-heal-bill>'+careNote(board.planning)+'</p>':'')+
      (result.offerId==='first-ford'&&result.convoyReason?'<p class="cp-hint" data-cp-ford-summary>'+h(fordReason(result.convoyReason))+'</p>':result.fordSummary?'<p class="cp-hint" data-cp-ford-summary>'+
        h(pl.fordSummary.clocked+': '+result.fordSummary.clocked+' · '+pl.fordSummary.cleared+': '+result.fordSummary.cleared+
          ' · '+pl.fordSummary.stranded+': '+result.fordSummary.stranded)+
        '</p><p class="cp-hint">'+h((result.fordSummary.enemyCleared?pl.fordSummary.enemyGone+' ':'')+
          (result.fordSummary.stranded?(result.outcome==='retreat'?pl.fordSummary.withdraw:result.units.every(u=>u.dead)?pl.fordSummary.defeat:
            result.fordSummary.enemyCleared?pl.fordSummary.remaining:pl.fordSummary.dusk)+' ':'')+
          pl.fordSummary.rounds+' '+result.fordSummary.lastRound+' / '+result.rounds)+ '</p>':'')+
      (result.offerId==='first-ford'&&result.fordSummary?.groups?'<p class="cp-hint" data-maryna-result>'+h(result.fordSummary.groups.includes(2)?pl.mYes:pl.mNo)+'</p>':'')+
      (result.wardPledge?'<p class="cp-hint" data-cp-ward-result>'+h((result.wardGiven?wk.gave:wk.notGiven)+' · '+region.locations[result.wardPledge].name)+'</p>':'')+
      '<div class="cp-result-grid">'+result.units.map(change=>{
        const person=state.roster[change.id]||change;
        const clan=change.dead?'cp-is-dead':change.injury?'cp-is-wound':'';
        const duty=state.home.jobs&&state.home.mode==='mobile'&&!result.relief&&!change.loaned&&!change.dead&&change.marks?.includes('rescued')?
          '<span class="cp-gain" data-road-care title="'+h(pl.roadCareTip)+'">'+icon('HeartPulse',14)+h(pl.roadCare+(change.injury?pl.roadLater:''))+'</span>':'';
        const newSkills=(change.gainedSkills||[]).map(id=>'<span class="cp-gain">'+
          icon(skills[id].icon,14)+h(skills[id].name)+'</span>').join('');
        return '<article class="cp-result-unit '+clan+'" data-cp-result-unit="'+h(change.id)+'">'+api.portrait(person,56)+
          '<div><h3>'+h(person.name)+'</h3>'+
            '<span>'+h(change.loaned?pl.loaned:change.dead?pl.dead:change.injury?pl.wound:pl.survived)+'</span>'+
            '<div class="cp-diff">'+icon('Heart',14)+h(change.beforeHp)+' → '+h(change.hp)+' · '+
            icon('Shield',14)+h(change.beforeArmor)+' → '+h(change.armorLeft)+'</div>'+newSkills+duty+'</div></article>';
       }).join('')+'</div>'+
      '<div class="cp-loot"><b>'+h(pl.loot)+'</b>'+loot+'</div>'+
      '<div class="cp-decision-heading">'+section(pl.offersAfter,pl.planTitle)+
        (result.relief?'<p class="cp-hint">'+h(result.rescued?pl.reliefResult:pl.reliefRetry)+'</p>':'')+'</div>'+
      (result.relief&&result.rescued&&board.people.length<company.minimumSquad?'<p class="cp-hint">'+h(pl.needRecruitAfterAid)+'</p>':board.recovery&&!result.rescued?'<p class="cp-hint">'+h(pl.reliefHint)+'</p>':planCards(board.planning))+
      (board.planning.direct.length>2?'<p class="cp-hint">'+h(pl.moreOffers)+'</p>':'')+
      '</section>';
  }

  function fuelPlan(house,m){
    if(house.mode!=='mobile')return '';
    const p=m.reserve, name=p?region.locations[p.to].name:null;
    const desc=p?'<p>'+h(dk.fuelCost)+': '+p.fuel+' · '+h(p.missing?dk.fuelGap+' '+p.missing:dk.fuelReady)+'</p>'+
      (p.overCapacity?'<p class="cp-consequence">'+h(dk.fuelTooFar)+'</p>':''):'';
    const product=m.nextBatch;
    const next=h(dk.fuelNext)+': '+(product?h(dk.fuelLabels[product.id])+' +'+product.qty:h(dk.fuelNoBatch));
    return '<details class="cp-reserve-fuel" data-cp-fuel-details '+(api.ui.fuelDetails?'open':'')+'><summary>'+
      h(dk.fuelPlan)+(p?' · '+h(name)+' · '+h(p.overCapacity?pl.errors.HOME_RESERVE_CAPACITY:p.missing?dk.fuelGap+' '+p.missing:dk.fuelReady):'')+
      '</summary>'+desc+'<p class="cp-hint">'+next+'. '+h(dk.fuelNoAutostart)+'</p><div class="cp-controls">'+
      Object.entries(region.locations).filter(([id])=>id!==house.place).map(([id,node])=>{
        const q=core.preview(state,{type:'reserveFuel',to:id});
        return btn('reserve-fuel',h(node.name)+(q?' · '+q.fuel:''),id,p?.to===id,!m.meeting||!q||q.overCapacity,
          q?.overCapacity?pl.errors.HOME_RESERVE_CAPACITY:'');
      }).join('')+(p?btn('cancel-fuel',h(dk.fuelCancel),null,false,!m.meeting):'')+'</div></details>';
  }
  function deck(){
    if(state.home.jobs)return api.jobsPanel(state,api);
    const house=state.home, stock=house.stock, work=house.work;
    const m=core.preview(state,{type:'houseWork'}), reserve=board.reserve[0];
    const policy=dk.policy, kind=api.ui.deck?.kind??'still';
    const modeText=k=>!house.deck.modules.some(b=>b.kind===k)?dk.unbuilt:m.active.includes(k)?dk.powered:dk.unpowered;
    const wardOffer=m.ward&&!m.ward.right&&board.offers.find(o=>o.wards?.includes(house.place));
    const wardText=state.h2.active?(m.ward?'<div class="cp-ward-detail"><b>'+h(wk.right)+': '+h(m.ward.right?wk.agreed:!state.h2.operating?wk.stopped:!m.canDraw?wk.blocked:wk.used+' '+m.ward.used+'/'+wards.trial)+'</b>'+
      (!m.ward.right?'<p>'+h(wk.future)+'</p>':'')+'<div class="cp-controls">'+
      (!m.ward.right?btn('ward-pay',h(wk.pay+' '+wards.price+' '+wk.coins),null,false,!m.meeting||state.gold<wards.price):'')+
      (wardOffer?btn('ward-offer',h(wk.pledge),wardOffer.id):'')+
      btn('ward-run',h(state.h2.operating?wk.stop:wk.resume),null,false,!m.meeting)+'</div></div>':
      '<p class="cp-hint">'+h(wk.none)+'</p>'):'';
    const units=board.people.concat(board.reserve);
    const smith=units.find(u=>u.id===api.ui.forgeUnit)??units[0];
    const quote=smith?core.preview(state,{type:'forgeArmor',id:smith.id}):null;
    const yard=reserve?core.preview(state,{type:'yardTrain',id:reserve.id}):null;
    return '<section class="cp-home cp-deck"><header class="cp-services-head">'+section(house.mode==='mobile'?dk.mobile:dk.fixed,dk.title)+
      '<div class="cp-controls">'+btn('pause',icon(state.paused?'Play':'Pause',16)+' '+(state.paused?h(dk.resume):h(dk.pause)))+
      (m.meeting?btn('prepare',icon('Swords',16)+' '+h(pl.prep)):'')+btn('map',icon('Map',16)+' '+h(dk.map),null,true)+'</div></header>'+
      '<p class="cp-hint">'+h(dk.home)+': '+h(region.locations[house.travel?.to??house.place].name)+(house.travel?' · '+h(dk.moving)+', '+(house.travel.duration-house.travel.elapsed)+' '+h(dk.eta):' · '+h(dk.stopped))+
      ' | '+h(dk.party)+': '+h(region.locations[state.travel?.to??state.place].name)+(state.travel?' · '+h(dk.moving):'')+
      ' | '+(m.meeting?h(dk.meeting):h(dk.distant))+'</p>'+
      '<div class="cp-deck-layout"><div class="cp-deck-board"></div><aside class="cp-deck-orders">'+
      '<section class="cp-service-block cp-deck-stock"><h3>'+h(dk.products)+'</h3><p>'+h(dk.fuel)+' '+house.fuel+'/24 · '+h(dk.brine)+' '+stock.brine+'/6 · '+h(dk.food)+' '+stock.food+'/12 · '+h(dk.paste)+' '+stock.compound+'/3</p>'+
      '<div class="cp-controls">'+btn('house-collect',h(dk.collect),null,false,!m.meeting||!stock.food)+
      (house.mode==='mobile'?btn('house-refuel',h(dk.buyFuel),null,false,!m.meeting||house.fuel>=24||state.gold<5):'')+'</div></section>'+
      (kind==='still'?'<section class="cp-service-block"><h3>'+h(dk.still)+' · '+h(modeText('still'))+'</h3>'+wardText+
      '<p>'+h(policy[work.policy])+' · '+(house.travel?h(dk.noWork):!m.active.includes('still')?h(dk.noStill):m.period===null?h(dk.noSource):!m.canDraw?h(state.h2.operating?wk.blocked:wk.stopped):h(dk.batch)+' '+m.until+' '+h(dk.cycle)+' '+m.period+' h)')+'.</p>'+
      '<div class="cp-controls">'+Object.keys(policy).map(key=>btn('house-policy',h(policy[key]),key,work.policy===key,!m.meeting)).join('')+'</div>'+
      fuelPlan(house,m)+'<details><summary>'+h(dk.how)+'</summary><p class="cp-hint">'+h(dk.recipe)+'</p></details></section>'+
      '<section class="cp-service-block"><h3>'+h(dk.paste)+'</h3><p>'+(work.pasteCarrierId?h(dk.carrier)+' '+h(state.roster[work.pasteCarrierId].name)+'.':h(dk.noCarrier))+' '+h(dk.pasteHint)+'</p>'+
      '<div class="cp-controls">'+board.people.map(u=>btn('assign-paste',h(u.name),u.id,u.id===work.pasteCarrierId,!m.meeting||!stock.compound)).join('')+
      (work.pasteCarrierId?btn('assign-paste',h(dk.unassign),'none',false,!m.meeting):'')+'</div></section>':
      kind==='yard'?'<section class="cp-service-block"><h3>'+h(dk.yard)+' · '+h(modeText('yard'))+'</h3><p>'+
      (!reserve?h(dk.benchHint):work.lesson?h(reserve.name)+' · '+h(skills[work.lesson.skill].name)+' · '+work.lesson.elapsed+'/12 h · '+(house.travel||!m.active.includes('yard')?h(dk.yardHold):h(dk.yardWork)):h(reserve.name)+' · '+h(dk.lessonCost))+'</p>'+
      (work.lesson?btn('yard-cancel',h(dk.cancel),null,false,!m.meeting):
       reserve&&state.growth!=='promotion'?growthActions('yardTrain',reserve):'')+mentors(reserve)+'</section>':
      '<section class="cp-service-block"><h3>'+h(dk.forge)+' · '+h(modeText('forge'))+'</h3><p>'+h(dk.forgeRecipe)+'</p>'+
      (smith?'<div class="cp-controls">'+units.map(u=>btn('smith-unit',h(u.name),u.id,u.id===smith.id)).join('')+'</div>'+
        btn('forge-armor',h(smith.name+' · '+dk.give+' '+gear.armors[smith.equipment.armorId].name+' '+smith.equipment.durability+'/'+gear.armors[smith.equipment.armorId].durability+(quote?.allowance!==undefined?' ('+dk.refund+' '+quote.allowance+' '+dk.gold+')':'')),smith.id,false,!!quote?.reason,pl.errors[quote?.reason]??''):'')+'</section>')+
      '</aside></div></section>';
  }

  if(scene==='report'&&board.report.offerId==='first-ford'&&board.report.convoyReason){
    el.innerHTML='<div class="cp-shell" data-cp-scene="report"><div class="cp-main">'+rating(board.report)+'</div></div>';
    return;
  }
  el.innerHTML='<div class="cp-shell" data-cp-scene="'+scene+'"><header class="cp-top">'+
    '<div class="cp-top-name"><div class="cp-eyebrow">'+h(pl.campaignEyebrow)+'</div><h1>'+h(state.name)+'</h1></div>'+
    '<div class="cp-top-values">'+
    badge('Coins',pl.moneyLong,state.gold)+badge('Package',pl.rations,state.rations)+
    badge('Clock3',pl.elapsed,state.hour+' '+pl.hour)+badge('Flag',pl.renown,state.renown)+
    (state.arrears?badge('Wallet',pl.wagePressure,state.arrears,pl.arrearsHint):'')+'</div></header>'+
    '<div class="cp-main">'+(scene==='report'?rating(board.report):scene==='hire'?home():scene==='services'?services():scene==='prep'?preparation():scene==='deck'?deck():map())+'</div>'+
    (scene!=='report'&&scene!=='deck'&&scene!=='prep'?roster():'')+'</div>';

  const deckEl=el.querySelector('.cp-deck-board');
  if(deckEl&&api.renderDeck)api.renderDeck(deckEl,state,api);
  const scout=el.querySelector('[data-scout]');
  if(scout)scout.addEventListener('toggle',()=>{
    if(!scout.isConnected||!scout.open)return;
    const parent=scout.closest('.cp-offers'),last=scout.querySelector('p:last-of-type');
    if(!parent||!last)return;
    const b=parent.getBoundingClientRect(),head=scout.getBoundingClientRect();
    const over=last.getBoundingClientRect().bottom-b.bottom+10;
    if(over>0)parent.scrollTop+=Math.max(0,Math.min(over,head.top-b.top-8));
  });
  const details=el.querySelector('[data-cp-fuel-details]');
  if(details)details.addEventListener('toggle',()=>{if(details.isConnected)api.ui.fuelDetails=details.open;});
  const mentorAction=(skill,key)=>{const [id,teacher]=key.split('|');api.send({type:'mentor',id,teacher,skill});};
  const directTrain=(id,skill)=>{
    const q=core.preview(state,{type:'train',id,skill});
    if(!q.reason)api.ui.directLesson={id,skill:q.skill,hour:state.hour,to:state.hour+q.hours,gold:state.gold,rations:state.rations,debt:state.arrears};
    if(api.send({type:'train',id,skill})){
      const column=el.querySelector('.cp-services');
      if(column)column.scrollTop=0;
    }
  };
  const acts={
    ...berth.acts,
    'reserve-fuel':to=>{api.ui.fuelDetails=true;api.send({type:'reserveFuel',to});},
    'cancel-fuel':()=>{api.ui.fuelDetails=true;api.send({type:'reserveFuel',to:null});},
    'promote-relay':id=>api.send({type:'promote',id,skill:'relay'}),
    'promote-relieve':id=>api.send({type:'promote',id,skill:'relieve'}),
    'mentor-relay':key=>mentorAction('relay',key),
    'mentor-relieve':key=>mentorAction('relieve',key),
    'yard-train-relieve':id=>api.send({type:'yardTrain',id,skill:'relieve'}),
    'train-relieve':id=>directTrain(id,'relieve'),
    deck:()=>{api.ui.scene='deck';api.render();},
    jobs:id=>api.jobsAction(state,api,id),
    'plan-home':to=>{api.ui.mapPane='house';api.ui.houseTarget=to;api.render();},
    'house-route':()=>{api.ui.mapPane='house';if(state.home.jobs&&!api.ui.houseTarget&&state.home.work.reserveFuelTo)api.ui.houseTarget=state.home.work.reserveFuelTo;api.render();},
    'contracts-tab':()=>{api.ui.mapPane='contracts';api.render();},
    'ward-pay':()=>api.send({type:'wardPay'}),
    'ward-run':()=>api.send({type:'wardRun',operating:!state.h2.operating}),
    'ward-offer':id=>{api.ui.scene='map';api.ui.mapPane='contracts';api.ui.contract=id;api.ui.place=null;api.render();},
    'ward-pledge':key=>{const [offerId,place]=key.split('|');api.send({type:'wardPledge',offerId,place});},
    'ward-clear':()=>api.send({type:'wardPledge',place:null}),
    'house-policy':policy=>api.send({type:'housePolicy',policy}),
    'house-collect':()=>api.send({type:'houseCollect'}),
    'drop-course':()=>api.send({type:'reserveFuel',to:null}),
    'house-refuel':()=>api.send({type:'houseRefuel'}),
    'yard-train':id=>api.send({type:'yardTrain',id}),
    'yard-cancel':()=>api.send({type:'yardCancel'}),
    'smith-unit':id=>{api.ui.forgeUnit=id;api.render();},
    'forge-armor':id=>{const q=core.preview(state,{type:'forgeArmor',id});api.send({type:'forgeArmor',id,armorId:q.armorId,allowance:q.allowance});},
    'assign-paste':id=>api.send({type:'assignPaste',id:id==='none'?null:id}),
    map:()=>{api.ui.scene='map';api.ui.place=null;api.render();},
    'hire-scene':()=>{api.ui.scene='hire';api.render();},
    services:()=>{api.ui.scene='services';api.render();},
    prepare:()=>{api.ui.scene='prep';api.render();},
    'care-from-report':()=>{api.ui.scene='deck';api.ui.jobsTab='stores';api.send({type:'closeReport'});},
    'services-from-report':()=>{api.ui.scene='services';api.send({type:'closeReport'});},
    'home-from-report':()=>{api.ui.scene=state.home.jobs?'homebound':'services';api.send({type:'travel',to:state.home.place});},
    sell:id=>api.send({type:'sell',itemId:id}),
    'buy-ration':()=>api.send({type:'buyRation'}),
    'buy-meal':()=>api.send({type:'buyRation',qty:board.mealSize}),
    'buy-road-ration':qty=>api.send({type:'buyRation',qty:Number(qty)}),
    heal:id=>api.send({type:'heal',id}),
    train:id=>directTrain(id),
    'house-target':id=>{api.ui.houseTarget=id;api.render();},
    'move-house-paused':to=>{api.ui.houseTarget=null;api.send({type:'moveHome',to,pause:true});},
    'move-house':to=>{api.ui.houseTarget=null;api.send({type:'moveHome',to});},
    'reserve-stay':stay=>api.send({type:'swapHome',stay,join:board.reserve[0]?.id??null}),
    'reserve-join':()=>api.send({type:'fieldJoin'}),
    'pick-prep':id=>{api.ui.unit=id;api.render();},
    slot:id=>{
      if(api.send({type:'place',id:api.ui.unit||board.people[0].id,slot:Number(id)})){
        el.querySelector('[data-cp-current-slot]')?.scrollIntoView?.({block:'nearest'});
      }
    },
    'swap-weapon':other=>api.send({type:'swap',kind:'weapon',id:api.ui.unit||board.people[0].id,other}),
    'swap-armor':other=>api.send({type:'swap',kind:'armor',id:api.ui.unit||board.people[0].id,other}),
    'trade-weapon':gearId=>api.send({type:'trade',kind:'weapon',id:api.ui.unit||board.people[0].id,gearId}),
    'trade-armor':gearId=>api.send({type:'trade',kind:'armor',id:api.ui.unit||board.people[0].id,gearId}),
    repair:id=>api.send({type:'repair',id}),
    'repair-squad':()=>{
      const q=core.preview(state,{type:'repairSquad'});
      if(!q.reason)api.confirm(pl.repairSquadConfirm.replace('{cost}',q.cost).replace('{count}',q.repairs.length),
        ()=>api.send({type:'repairSquad',cost:q.cost}));
    },
    hire:id=>{api.ui.scene='hire';api.send({type:'hire',id});},
    trial:id=>api.send({type:'trial',id}),
    'hire-from-report':()=>{api.ui.scene='hire';api.send({type:'closeReport'});},
    'select-offer':id=>{api.ui.mapPane='contracts';api.ui.contract=id;api.ui.place=null;api.render();},
    marker:id=>{
      api.ui.mapPane='contracts';
      if(id===state.home.place&&atHome){api.ui.scene='services';api.render();return;}
      if(state.travel||state.undertaking){api.render();return;}
      const job=(selected?.location===id?selected:null)||board.offers.find(offer=>offer.location===id);
      if(job){api.ui.contract=job.id;api.ui.place=null;api.render();return;}
      api.ui.place=id!==state.place?id:null;api.render();
    },
    accept:id=>{api.ui.scene='map';api.ui.contract=id;api.send({type:'accept',offerId:id});},
    travel:to=>{api.ui.scene='map';api.ui.place=null;api.send({type:'travel',to});},
    begin:()=>api.send({type:'begin'}),
    'begin-wheel':()=>api.send({type:'begin',houseTrace:true}),
    'leave-offer':()=>api.send({type:'leaveOffer'}),
    pause:()=>api.send({type:'pause'}),
    'close-report':()=>{api.ui.scene='map';api.ui.contract=null;api.send({type:'closeReport'});},
    'show-report':()=>api.send({type:'showReport'})
  };
  for(const entry of el.querySelectorAll('[data-cp-action]')){
    entry.addEventListener('click',()=>acts[entry.dataset.cpAction]?.(entry.dataset.cpId));
    if(keepFocus && entry.dataset.cpAction===keepFocus[0] && entry.dataset.cpId===keepFocus[1] && !entry.disabled)
      entry.focus({preventScroll:true});
  }
}
function key(event,state,api){
  if (event.code==='Space' && !['INPUT','BUTTON','TEXTAREA','SELECT'].includes(event.target?.tagName)) {
    event.preventDefault();
    api.send({type:'pause'});
    return true;
  }
  return false;
}
module.exports={render,key};
