'use strict';
// Historical reports use their own before/after values. No live recomputation
// of payouts, names of newly hired fighters or equipment durability.
const B=require('../campaign/core.cjs');
const market=require('../campaign/data/market.json');
const ford=require('../campaign/pl.json').fordSummary;
const outcomes=require('../campaign/pl.json').outcomes;
const skills=require('../shared/skills.json');
const l=require('./pl.json').book;
function ledger(c,{h,icon}){
  function member(item){
    const who=item.name||c.roster[item.id].name;
    const health=item.dead?l.dead:item.beforeHp+' → '+item.hp;
    const armour=item.beforeArmor+' → '+item.armorLeft;
    const additions=(item.gainedSkills||[]).map(key=>skills[key]?.name).filter(Boolean);
    const note=[item.loaned?l.loaned:'',!item.dead&&item.injury?l.injury:'',...additions].filter(Boolean).join(' · ');
    return '<tr><th scope="row">'+h(who)+(note?'<small>'+h(note)+'</small>':'')+'</th><td class="'+(item.dead||item.injury?'nj-hurt':'')+'">'+h(health)+'</td><td>'+h(armour)+'</td></tr>';
  }
  function report(r,index){
    const job=B.preview(c,{type:'report',id:r.offerId});
    const amount=r.payout+r.punctual;
    const receipts=r.loot.map(item=>market.items[item.itemId].name+' ×'+item.qty);
    if(r.contributedRations)receipts.push(market.items.rations.name+' ×'+r.contributedRations);
    const info=(key,val)=>'<span>'+h(key)+' <b>'+h(String(val))+'</b></span>';
    const delta=r.renown>0?'+'+r.renown:String(r.renown);
    const ward=r.wardPledge?r.wardGiven?l.given+' · '+B.region.locations[r.wardPledge].name:l.unearned+' · '+B.region.locations[r.wardPledge].name:null;
    if(r.wardGiven){
      const i=r.loot.findIndex(t=>t.itemId==='salvage');if(i>=0)receipts.splice(i,1);
    }
    const note=require('../campaign/landing.cjs').note(c,r);
    const parcels=r.manifest?'<div class="nj-ledger-costs">'+B.preview(c,{type:'manifest',id:r.offerId}) .map(row=>info(row.name,row.detail)).join('')+(note?info(...note):'')+'</div>':'';
    const proof=r.fordSummary;
    const crossing=proof?'<div class="nj-ledger-costs" data-nj-crossing>'+
      info(ford.clocked,proof.clocked)+info(ford.cleared,proof.cleared)+info(ford.stranded,proof.stranded)+
      info(ford.rounds,proof.lastRound+' / '+r.rounds)+(proof.enemyCleared?'<span>'+h(ford.enemyGone)+'</span>':'')+'</div>':'';
    const when=l.hour+' '+r.hour+' · '+outcomes[r.outcome]+' '+r.progress.done+'/'+r.progress.total;
    return '<details data-contract="'+h(r.offerId)+'"'+(!index?' open':'')+'><summary><b>'+h(job.name)+'</b><small>'+h(when)+'</small></summary>'+
       '<div class="nj-ledger-costs">'+info(r.relief?l.help:l.earned,amount)+(r.punctual?info(l.bonus,r.punctual):'')+
       (r.debtPaid?info(l.debt,r.debtPaid):'')+info(l.gold,r.gold)+info(l.food,r.rations)+info(l.renown,delta)+(ward?info(l.ward,ward):'')+'</div>'+crossing+parcels+
       '<table class="nj-spec"><thead><tr><th>'+h(l.name)+'</th><th>'+h(l.hp)+'</th><th>'+h(l.armour)+'</th></tr></thead><tbody>'+
       r.units.map(member).join('')+'</tbody></table>'+
       (receipts.length?'<div class="nj-receipts">'+icon('Package',15)+h(receipts.join(' · '))+'</div>':'')+'</details>';
  }
  return '<div class="nj-ledger">'+[...c.completed].reverse().map(report).join('')+'</div>';
}
module.exports={ledger};

