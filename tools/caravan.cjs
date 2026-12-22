'use strict';
// Original cutaway plates in the same ink as art/figures. No clocks or work
// rules here: only fixed artwork and CSS anchor points for people and effects.
// Run node tools/caravan.cjs to regenerate art/cut/*.svg.
const fs=require('node:fs'),path=require('node:path'),out=path.join(__dirname,'..','art','cut');
fs.mkdirSync(out,{recursive:true});
const ink='#14201f', tar='#1c2926', dark='#2d3934',pine='#415247',salt='#d8cfac',beam='#794931',bark='#493426',copper='#ae633f',russet='#954730',oat='#e4be7f',flax='#c29964',fire='#f5b75c',green='#689283',cream='#ffecb9';
function save(id,s){fs.writeFileSync(path.join(out,id+'.svg'),'<g stroke="#14201f" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" fill="none">'+s+'</g>\n');}
const p=(fill,d,stroke=ink,w=2)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const r=(x,y,w,h,fill,stroke=ink,t=2)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="1" stroke-width="'+t+'" fill="'+fill+'" stroke="'+stroke+'"/>';
const c=(x,y,rad,fill,stroke=ink,t=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+rad+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+t+'"/>';
const s=(d,fill,w=1.5)=>p('none',d,fill,w);
const g=(x,y,v,mod='')=>'<g transform="translate('+x+' '+y+') '+mod+'">'+v+'</g>';
const n=(k,fn)=>Array.from({length:k},(_,i)=>fn(i)).join('');
const glow=(x,y,a,col)=>g(x,y,n(4,i=>'<circle r="'+(a*(1-i*.22))+'" fill="'+col+'" stroke="none" opacity="'+(.065+i*.03)+'"/>'));
const post=(x,y,h)=>r(x,y,11,h,bark)+s('M'+(x+3)+' '+y+'v'+(h-2),flax)+[y+1,y+h-12].map(y=>r(x-1,y,13,9,pine)+c(x+5,y+4,1,flax,flax,1)).join('');
const rail=(x,y,w,h=8)=>r(x,y,w,h,beam)+s('M'+(x+1)+' '+(y+1)+'h'+(w-2),flax);
const plant=(x,y,scale)=>g(x,y,p(pine,'M-17 1L-7 -9 -26 -6 -14 -23 -22 -18 -7 -39 -14 -35 0 -68 9 -37 4 -40 17 -19 9 -21 23 -10 14 -11 26 1Z','none')+s('M-5 -44l5 -15 -1 18M4 -29l5 5M-12 -16l9 -9 -5 8',green),'scale('+scale+')');
const mill=(x,y,k)=>g(x,y,p(pine,'M-7 -30L7 -30 13 1H-12Z','none')+p(pine,'M-11 -28L1 -42 11 -28Z','none')+p(pine,'M-1 -34L-12 -54 -7 -56 2 -34 14 -13 9 -11Z M0 -34L20 -44 21 -39 0 -32 -21 -22 -22 -27Z','none'),'scale('+k+')');
save('sky',
 r(0,0,1000,184,'#99b7ab','none')+
 p('#ccd0ae','M0 8L86 1 125 11 175 10 252 20 289 15 337 21 444 10 530 16 638 6 749 18 780 13 839 20 920 11 1000 6V89H0Z','none')+
 c(846,38,29,'#f8dfa5','none')+p('#eddbb3','M0 37L79 36 170 39 249 30 332 42 406 35 542 40 567 33 650 36 721 26 868 33 940 21 983 32H1000V76H0ZM54 21l33 -10 62 10Z M670 19l43 -10 44 10Z','none')+
 p('#849e8c','M0 35L26 51 68 40 104 54 129 42 183 48 252 33 272 47 327 50 370 33 462 55 530 42 670 29 770 55 864 46 915 38 938 54 978 32 1000 36V116H0Z','none')+
 p('#668478','M0 50L75 77 111 53 207 68 299 50 378 64 522 49 677 62 708 45 786 52 911 59 951 42 1000 60V111H0Z','none')+
 r(0,85,1000,99,'#8ca99a','none')+
 n(58,i=>s('M'+((i*91)%1000)+' '+(90+(i*13%56))+'l'+(i*12%33+6)+' -1',i%4?'#668b83':'#d1caa3',1.5))+
 mill(286,63,.81)+mill(934,73,.76)+[0,23,51,64,332,415,425,547,742,765,860,963,985,997].map((x,i)=>plant(x,91,[.8,1.1,.6,.48,.74][i%5])).join('')+
 s('M311 14q6 -3 11 4 3 -9 12 -10M341 13q3 0 6 4 3 -7 9 -6M790 20q6 -3 10 3 4 -8 9 -7',pine,1.7)+
 p('#596d5d','M0 154L119 138 179 151 298 145 476 155 559 146 672 154 752 132 878 150 985 136 1000 146V184H0Z','none')+
 p('#39483f','M0 170L153 151H923L1000 171V184H0Z','none')+
 p(dark,'M0 182L71 175 221 169 675 170 785 160 930 165 1000 179V184H0Z','none')+
 n(50,i=>s('M'+(i*57%979)+' '+(156+i*13%26)+'l'+(i*17%24+3)+' -1',(i%3)?pine:ink,1.4)));
function wheel(x,k){
 return g(x,150,'<g class="cu-tire">'+c(0,0,32,bark)+c(0,0,27,tar,copper,3)+n(12,i=>g(0,0,s('M0 -25V-9',beam,4)+c(0,-29,1.4,flax,'none'),'rotate('+(i*30)+')'))+c(0,0,13,pine)+c(0,0,9,copper)+c(0,0,3,flax)+'</g>','scale('+k+')');
}
save('wheels',p(tar,'M32 134H951L920 165H89Z')+wheel(180,.83)+wheel(820,.83)+wheel(103,1)+wheel(896,1)+wheel(440,.9)+wheel(520,.9)+
 p(beam,'M216 138L242 169H387L415 139M550 138L578 169H772L798 139Z')+s('M244 156H385M576 156H770',flax,2)+
 n(12,i=>r(247+(i<5?i*29:340+(i-5)*26),147,7,22,pine))+
 p(ink,'M15 136L50 151H948L989 129 977 122H36Z')+rail(47,134,903,8));
save('piers',p(pine,'M0 151L71 125H932L1000 149V171H10Z','none')+
 n(15,i=>post(50+i*64,135,[39,47,35][i%3]))+n(7,i=>g(i*128+43,140,s('M0 0l70 36M70 0L0 36',bark,7)+s('M0 1l70 36M70 2L0 36',flax,1.5)))+rail(38,142,922,10));
const lantern=(x,y)=>g(x,y,glow(0,2,39,fire)+s('M0 -15V-6',ink,2)+r(-5,-5,10,13,fire)+s('M0 0V5',cream,3)+p(beam,'M-7 -4L-2 -9H2L7 -4Z'));
function canvas(left,right,high,low,color,shadow,points=9){
 const w=(right-left)/points;
 return p(shadow,'M'+left+' '+(low+5)+'L'+(left+24)+' '+high+'H'+(right-24)+'L'+right+' '+(low+5)+'Z')+
 n(points,i=>{
 const step=(right-left-48)/points;
 const a=left+i*w, b=left+24+i*step;
 const y=low+((i*7)%3)-1;
 return p(i%3===1?shadow:color,'M'+b+' '+high+'h'+step+'L'+(a+w)+' '+y+'q'+(-w*.46)+' 9 '+(-w)+' 1Z',bark,1.5)+s('M'+(b+3)+' '+(high+2)+'L'+(a+4)+' '+(y-1),i%3===1?copper:oat,1)+s('M'+(a+6)+' '+y+'l'+(w-12)+' -2',bark,1);
 })+s('M'+(left+24)+' '+high+'H'+(right-24),bark,3);
}
const lattice=(x,y,w,h)=>g(x,y,r(0,0,w,h,'#638579',bark,3)+p('#a4b4a2','M2 2H'+(w*.6)+'L2 '+(h*.8)+'Z','none')+r(w/2-1,0,3,h,beam,bark,1)+r(0,h/2-2,w,3,beam,bark,1));
const wall=(x,w)=>r(x,55,w,76,bark)+n(5,i=>s('M'+x+' '+(61+i*14)+'h'+w,tar,2)+s('M'+(x+1)+' '+(63+i*14)+'h'+(w-2),'#735039'))+r(x,55,w,14,'#302920','none');
const flask=(x,y,fill)=>g(x,y,p(fill,'M-4 0L-5 -9 -2 -10 -2 -16H2V-10L5 -9 4 0Z',tar,1.5)+s('M-2 -7V-3',cream,1.4));
const crate=(x,y,k)=>g(x,y,r(0,0,43,33,beam)+s('M3 11H41M3 22H41',bark)+s('M3 3L40 30M40 3L3 30',flax,4)+r(0,-1,44,5,copper),'scale('+k+')');
const cask=(x,y,k)=>g(x,y,p(beam,'M-14 0Q-21 -19 -13 -39H13Q21 -19 14 0Z')+s('M-10 -2Q-14 -22 -9 -36M-4 -2Q-6 -20 -3 -36M4 -2Q6 -20 3 -36',flax)+s('M-15 -8H15M-15 -30H15',ink,5)+s('M-15 -9H15M-15 -31H15',green,2),'scale('+k+')');
save('cabin',wall(47,208)+lattice(195,76,38,31)+rail(68,94,55,5)+flask(77,93,green)+flask(91,93,flax)+flask(113,93,russet)+
 p(salt,'M142 70H176V96L161 91 146 97Z')+s('M158 72V85M152 78H164',russet,5)+
 r(181,105,48,19,tar)+p('#b2bfac','M135 132L143 112H205L219 124 224 132Z')+
 post(45,48,88)+post(235,54,81)+canvas(30,257,21,58,salt,'#867558')+lantern(61,72)+
 s('M61 27L62 3',bark,3)+p('#a34027','M64 4L109 9 93 14 102 19 63 14Z')+
 p('#f7ca79','M76 8L88 11 76 12Z','none'));
save('unbuilt',s('M245 112H467M245 119H464',beam,5)+post(356,96,39)+
 crate(273,94,1.2)+crate(320,106,.82)+cask(400,131,1.1)+
 p('#3a6763','M263 87L296 82 344 90 364 112 313 104 308 120 278 105 259 106Z')+s('M291 89l16 11M344 94l-27 -2M309 91l9 7',green,3)+
 p('#c5b087','M258 129Q308 113 342 126H424L436 134H249Z'));
save('school',wall(246,222)+lattice(330,77,46,31)+
 s('M265 112L302 76M294 119L265 82M443 81L421 118',flax,4)+
 r(421,91,34,5,copper)+s('M438 91V133',bark,7)+c(438,78,9,flax)+r(425,88,25,22,flax)+s('M428 103l20 -12M431 106l18 -11',bark)+
 post(460,47,89)+canvas(234,478,30,57,'#597866','#315750',11)+lantern(260,73));
save('cooks',wall(477,239)+lattice(508,76,43,33)+lattice(642,76,43,33)+
 r(588,15,27,73,beam)+r(585,11,32,7,bark)+
 p('#5d3c2a','M542 132V106L575 80V47H623V80L659 108V132Z')+
 p('#302b27','M567 132V114Q604 71 633 114V132Z')+
 rail(548,102,104,5)+glow(601,117,49,fire)+p(russet,'M576 130L587 111 588 119 598 103 604 119 611 109 624 130Z')+p(fire,'M585 130L590 119 597 124 602 116 615 130Z','none')+
 s('M498 125H694',beam,8)+post(467,42,93)+post(718,49,89)+canvas(452,746,29,60,'#b16042','#794126',10)+lantern(704,75)+
 p(oat,'M563 23L593 4 628 18 628 36 565 37Z')+p(pine,'M555 21L592 1 637 17 636 24 593 9 558 28Z')+s('M588 19H601M588 24H601M589 29H601',bark,3));
save('workshop',wall(731,211)+lattice(773,70,48,37)+
 s('M871 95V27Q872 14 886 14H898V33',bark,11)+s('M870 95V29Q872 14 883 14H897V31',flax,4)+
 r(898,8,22,64,beam)+r(892,6,34,8,tar)+
 post(938,50,84)+post(728,45,90)+canvas(716,965,31,57,'#709083','#495e50')+
 p(copper,'M754 92L764 80 767 71H779L782 81 793 92V120H751Z')+s('M765 76H782M752 95H791',oat,2.8)+
 cask(917,129,.84)+lantern(931,74));

save('bed',
 p('#9b6647','M121 139V123L147 112 173 118 212 107 219 115 217 135Z')+
 p('#dfd5b8','M126 126L134 113 158 110 171 115 214 107 227 120 222 131Z')+
 p('#76988b','M120 129L130 119 170 115 188 119 205 126 215 133 126 136Z')+s('M154 121l23 -3 19 8M135 126l30 -3',salt,1.5)+
 post(111,113,24)+post(224,111,27));
save('tutor',g(351,111,p(bark,'M-32 16L-24 -3H24L33 16Z')+p(salt,'M-31 -2L-19 -9Q-11 -10 0 -6 12 -11 19 -9L31 -2 21 8Q10 4 0 10 -9 5 -20 8Z')+s('M0 -5V7M-17 -4l11 2M-20 0l11 2M6 -2l11 -3M6 2l14 -3',beam,1.3)));
save('table',r(534,123,139,12,bark)+rail(530,121,148,5)+flask(569,121,pine)+
 p(beam,'M606 116H633L628 122H612Z')+p(oat,'M608 115Q621 102 631 115Z')+
 c(647,117,4,russet));
save('vats',p(beam,'M817 105L867 106 860 130H823Z')+
 p(copper,'M802 107Q838 95 879 106L871 122Q844 132 811 122Z')+
 p('#4e5646','M803 107Q838 99 878 106 845 113 803 107Z')+
 s('M812 113Q836 119 865 114M821 119l8 1',oat,2)+
 s('M867 107L884 88',flax,4)+r(823,125,37,8,ink));
save('food',p('#d8b16b','M809 107Q832 98 861 106L865 107Q838 111 809 107Z','none')+
 n(4,i=>c(823+i*7,[104,102,103,104][i],3.5,oat,bark,1.1))+s('M827 129L846 127 854 129',fire,3));
save('fuel',p('#67c3b7','M809 107Q835 97 868 107 834 111 809 107Z','none')+s('M827 129L846 127 854 129',fire,3)+flask(903,133,green));
save('steam',g(838,101,s('M-7 -2Q-15 -12 -8 -16T-11 -30M4 -1Q-4 -16 5 -21T6 -37M13 -4Q19 -10 12 -16',cream,3)));
save('closed',g(839,89,r(-20,-18,41,31,bark)+s('M-15 -13L15 8M-16 7L14 -13','#f59272',4.5)));
save('trim',rail(37,132,922,9)+
 n(28,i=>s('M'+(42+i*33)+' 137h'+(13+(i*17)%15),bark,1.4))+
 [45,237,465,723,939].map(x=>r(x,130,16,15,pine)+c(x+8,138,3,flax)).join('')+
 s('M35 126L23 103 14 110 28 139M950 136L971 94 987 91 971 121 958 135',bark,6)+
 s('M36 129L23 104M950 130L971 94 983 92',flax,2)+
 p('#994629','M265 133V151L318 162 369 151V133Z')+s('M271 138L317 154 363 138M272 132L317 145 363 132',oat,1.8)+
 p('#356256','M655 132V151L695 163 727 150V132Z')+s('M660 138L693 154 723 138M662 132L693 146 723 132',oat,1.8));
const grass=(x,y,k)=>g(x,y,p(dark,'M-38 0L-20 -3 -30 -16 -14 -5 -20 -29 -5 -14 -8 -39 4 -11 14 -28 12 -9 33 -20 19 -5 34 1Z')+s('M2 -2L-4 -24M-9 -2L-16 -18M10 -3L22 -12',green,1.5),'scale('+k+')');
save('marsh',grass(16,174,1.44)+grass(991,175,1.35)+grass(233,184,.72)+grass(748,184,.59)+
 n(24,i=>s('M'+(i*211%963)+' '+(179+i*7%6)+'l'+(i*9%16+9)+' -1',pine,1)));

function curtain(x,w,col){
 return g(x,65,p(col,'M0 0H'+w+'V64Q'+w*.79+' 67 '+w*.69+' 62T'+w*.32+' 65L0 61Z')+
 n(7,i=>s('M'+(i*w/7+5)+' 3l'+(i%2?8:-3)+' 48',bark,1.3))+
 s('M0 4H'+w,bark,6)+s('M0 7H'+w,flax,2)+s('M0 4L'+w+' 60M0 60L'+w+' 4',bark,5)+s('M0 3L'+w+' 59M0 59L'+w+' 3',oat,2)+
 r(w*.5-6,26,12,13,flax)+c(w*.5,32,2.4,tar));
}
save('shutters','<g class="cu-hatch">'+curtain(56,178,'#735644')+'</g>'+curtain(249,210,'#455e52')+curtain(742,194,'#455e52')+
 n(9,i=>s('M'+(i*17%35)+' '+(59+i*11)+'h'+(i%4*6+6),salt,2)));

