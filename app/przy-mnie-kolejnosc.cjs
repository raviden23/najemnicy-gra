'use strict';
const timing='Po twoim rozkazie może odpowiedzieć jeden wróg. Gdy nikt z naszych nie jest już gotowy, mogą odpowiedzieć także pozostali wrogowie.';

function turnText(view){
 const {round,finish,units,lastResolution}=view;
 const ready=units.filter(u=>u.side==='enemy'&&u.hp>0&&u.ready).map(u=>u.id);
 const before=finish?null:ready.length?'W rundzie '+round+' mogą jeszcze działać: '+ready.join(', ')+'.':
  'W rundzie '+round+' nie ma już gotowych wrogów.';
 if(!lastResolution)return {before,after:[]};
 const {round:previous,own,replies,aftermath}=lastResolution;
 return {before,after:[
  'Po twoim ostatnim rozkazie (runda '+previous+'):',
  own,
  ...(replies.length?['Odpowiedzi wroga ('+replies.length+'):',...replies]:['Odpowiedzi wroga: brak.']),
  ...(aftermath?['Koniec rundy: '+aftermath]:[])
 ]};
}
function unitStatus(u){
 if(!u||u.hp<=0)return '';
 return [u.cover&&'osłania '+u.cover,u.guard&&'zasłonięty',u.blind&&'oślepiony'].filter(Boolean).join(' · ');
}
module.exports={timing,turnText,unitStatus};
