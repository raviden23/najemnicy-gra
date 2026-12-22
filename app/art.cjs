'use strict';
const h=(s)=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const sizeOf=n=>Math.min(4096,Math.max(1,Number(n)||18));
function createArt(assets){
  const fig=assets.figures, palette=fig.palette;
  function icon(name,size=18){
    const px=sizeOf(size);
    const parts=Object.hasOwn(assets.icons,name)?assets.icons[name]:assets.icons.CircleHelp;
    return '<svg class="nj-icon" width="'+px+'" height="'+px+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+parts+'</svg>';
  }
  function portrait(unit={},size=72){
    let u=unit||{}, l=u.look||{}, e=u.equipment||{}, px=sizeOf(size);
    const choose=(a,n)=>a[(n>>>0)%a.length];
    const [s,ss]=choose(palette.skin,l.skin), [t,tl]=choose(palette.tint,l.tint),[hair,hl]=choose(palette.hair, (l.face|0)*3 + (l.hair|0)*5+(l.skin|0));
    const armor=Object.hasOwn(fig.armor,e.armorId)?fig.armor[e.armorId]:fig.armor.coat;
    const gear=Object.hasOwn(fig.weapon,e.weaponId)?fig.weapon[e.weaponId]:'';
    const layers=l.beast ? fig.beast : fig.base+armor+fig.face+choose(fig.detail,l.face)+choose(fig.hair,l.hair)+gear;
    return '<svg class="nj-portrait" width="'+px+'" height="'+px+'" viewBox="0 0 96 96" fill="none" stroke="#14201f" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true" style="--s:'+s+';--ss:'+ss+';--t:'+t+';--tl:'+tl+';--h:'+hair+';--hl:'+hl+'">'+layers+(u.injury?fig.wound:'')+'</svg>';
  }
  return {icon,portrait,h,plate:id=>assets.cut?.[id]||'',art:id=>Object.hasOwn(assets.art,id)?assets.art[id]:''};
}
module.exports={createArt,h};

