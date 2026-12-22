'use strict';
// Pull numeric costs from the simulation data. Guides never advance the game.
const pl=require('./pl.json');
const gear=require('../battle/data/gear.json');
const rules=require('../battle/data/rules.json');
const skills=require('../shared/skills.json');
function guide(page,{h,icon},mode='history',crew=true,g=null){
  const tabs=Object.entries(pl.helpNav).map(([index,text])=>
    '<button type="button" data-nj="guide-'+index+'" aria-pressed="'+(page===index)+'">'+h(text)+'</button>').join('');
  const section=(mark,title,text)=>'<section class="nj-instruction"><b>'+mark+'</b><div><h3>'+h(title)+'</h3><p>'+h(text)+'</p></div></section>';
  const table=(headers,rows)=>'<table class="nj-spec"><thead><tr>'+headers.map(x=>'<th scope="col">'+h(x)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(([item,...nums])=>'<tr><th scope="row">'+icon(item.icon,15)+h(item.name)+'</th>'+
      nums.map(x=>'<td>'+h(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  let content='';
  switch(page){
   case 'team':content=section(icon('GraduationCap',16),pl.growth.legend+' · '+pl.growth.names[mode],(crew?pl.crewTeam:pl.growth.details[mode])+' '+pl.growth.last)+pl.teamHelp.map(([title,text,mark])=>section(icon(mark,16),title,text)).join('')+
       '<details><summary>'+h(pl.teachable)+'</summary><div class="nj-potential">'+Object.values(skills).map(s=>section(icon(s.icon,16),s.name,s.description+(crew&&s===skills.keen?' '+pl.keenTravel:''))).join('')+'</div></details>';break;
   case 'gear':content=table(pl.armorGuide,Object.entries(gear.armors).filter(([id])=>!crew||id!=='shell').map(([,a])=>a).map(a=>[a,a.mass,a.durability,a.stride]))+
     table(pl.weaponGuide,Object.values(gear.weapons).map(w=>[w,w.min===w.range?w.range:w.min+'–'+w.range,w.damage+' / '+w.chip,w.effort]))+
     '<p>'+h(crew?pl.crewGear:pl.gearNote)+'</p><p>'+h(pl.oddsNote.replace('{eligible}',rules.eligible).replace('{first}',rules.protection[1]).replace('{last}',rules.protection.at(-1)))+'</p>';break;
   default:content=(page==='battle'?require('./briefing.cjs').sections(g,crew,require('./flow.cjs').retreatLines):page==='deck'?(crew?pl.crewHelp:pl.houseHelp):[(crew?pl.crewIntro:pl.helpSections[0]),...pl.helpSections.slice(1),...(crew?[pl.watchInfo]:[]),require('../campaign/quay.json').help]).map(([title,text],i)=>section(i+1,title,!crew&&page==='deck'&&i===3?pl.growth.deck[mode]:page==='world'&&i===3?pl.growth.clasp[mode]:text)).join('');
  }
  return '<nav class="nj-guide-nav" aria-label="'+h(pl.help)+'">'+tabs+'</nav>'+content+'<p class="nj-note">'+h(pl.shortcut)+'</p>';
}
module.exports={guide};
