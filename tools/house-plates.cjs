'use strict';
// Authored vector plate, upper deck seen from the stern. No raster dependencies.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../art/land');
const out=(id,w,h,data)=>fs.writeFileSync(path.join(root,id+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" stroke-linejoin="round" stroke-linecap="round">'+data+'</svg>\n');
const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const group=(params,data)=>'<g '+params+'>'+data+'</g>';
const at=(x,y,data,a=0)=>group('transform="translate('+x+' '+y+') rotate('+a+')"',data);
const pathD=(d,f,s='none',w=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const r=(x,y,w,h,f)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'"/>';
const line=(d,s,w=2)=>pathD(d,'none',s,w);
const c=(x,y,v,f,s='none',w=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+v+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const ink='#152b29',rail='#69452c',light='#d9ae6a',gold='#f7cd82',metal='#64877d',paper='#f2e5be',red='#b85336',dark='#273c35';
let seed=76739;const rnd=(n)=>{seed=Math.imul(1103515245,seed)+12345|0;return (seed>>>0)%n;};
const belt=times(34,i=>at(i*35,0,pathD('M0 0H31V14H0Z',i%2?'#5d4333':'#735139',ink,1)+c(15,7,2,light)));
const foot=at(0,0,pathD('M11 8 1 38 23 68 89 73 107 58 141 56 139 23 65 12 52 0Z',dark,ink,6)+
 pathD('M13 13 13 37 31 57 79 57 95 46 48 8Z',metal,ink,4)+c(55,33,25,rail,ink,4)+c(55,33,17,metal,light,3)+
 pathD('M34 23 76 25 88 43 42 41Z',light,ink,3)+line('M14 12 36 55M28 10 51 55',paper,2));
let deck=r(0,0,1200,540,'#203c3a')+times(200,i=>at(rnd(1200),rnd(540),line('M0 0l'+(12+rnd(70))+' -2',i%2?'#29504c':'#1b3431',2+rnd(3))));
deck+=times(3,i=>at(15,i*151+66,foot)+at(1185,i*151+138,foot,180));
deck+=pathD('M100 13H1100L1132 45V488L1097 522H107L68 492V50Z',rail,ink,12)+
 pathD('M102 32H1093L1113 56V477L1085 500H112L89 480V58Z','#795639',light,3)+
 times(2,i=>at(99,14+484*i,belt))+times(2,i=>at(86+1025*i,52,times(12,k=>at(0,k*36,pathD('M0 0h-15v34H0Z',metal,ink,2)+c(-8,16,2,light)))));
deck+=r(100,45,1000,450,ink);
deck+=times(3,y=>times(5,x=>at(100+200*x,45+150*y,times(5,b=>{
 const tone=['#946e49','#95693f','#886142','#986f46','#805a38'][rnd(5)];
 return at(2,2+b*29.5,r(0,0,196,28,tone)+
  line('M0 1H194','#bb9260',1.5)+line('M2 27H193','#593c2d',1.5)+
  times(4,i=>at(rnd(144)+7,4+rnd(19),line('M0 0l'+(7+rnd(37))+' '+(1-rnd(3)),i%2?'#ad8354':'#705035',1.6)))+
  times(2,i=>c(10+175*i,15,2.6,dark)));
})+times(2,i=>at(2+i*173,2,pathD('M0 0H20L0 18Z',metal,ink,1.5)+c(5,5,1.6,light))))));
const steam=c(0,0,44,'#68482b',ink,6)+c(0,0,38,light)+c(0,0,31,dark,ink,3)+times(5,i=>at(-14+7*i,0,line('M0 -19V20',metal,3)))+
  times(8,i=>at(0,0,c(36,0,2.4,ink),45*i))+
  pathD('M-12 13Q-28-2-13-16L-17-9Q-14-15-10-19C-14-4-3-2-10 13ZM2 20Q-2 14 1 7L7-1 4-16Q20-1 10 9L8 16Z',gold);
const engine=c(0,0,65,rail,ink,6)+times(16,i=>at(0,0,pathD('M-11-53H11L9-68H-9Z',metal,ink,3),22.5*i))+
 c(0,0,52,metal,ink,4)+c(0,0,42,rail,ink,4)+times(12,i=>at(0,0,c(47,0,2.6,paper),i*30))+
 pathD('M0-39 31-13 15 23 0 37-21 20-29-15Z',red,ink,4)+pathD('M0-33 23-12-5-9-22-15ZM-21-11-8-6-4 22Z',light)+pathD('M-2-4 18-9 5 21Z',paper);
deck+=times(2,i=>at(600,270,line('M0 0H-76V-104L-125-150H-200',ink,22)+line('M0 0H-76V-104L-125-150H-200',metal,12)+line('M0 -3H-78V-104L-125-153H-200',light,2)+times(3,j=>r(-90,-29-j*31,28,7,ink)),i*180));
deck+=at(400,120,steam)+at(800,420,steam)+at(600,270,engine);
out('deck',1200,540,deck);
const pad=pathD('M11 34 39 5 134 6 155 30 155 106 136 116 20 112 4 96Z',dark,ink,4)+
 times(3,i=>at(14,43+i*26,pathD('M0 0H132V24H0Z',rail,ink,1.5)+line('M9 7H91',light,1.5)));
const tub=(x,y)=>at(x,y,pathD('M-20 0Q-11-17 20 0V29Q3 40-19 30Z','#ad7141',ink,3)+line('M-18 9Q0 17 19 9M-18 22Q0 29 19 21',ink,4)+pathD('M-18 0Q0-8 17 0Q0 8-18 0',metal));
const still=pad+pathD('M27 27 18 10H59L51 29 47 56 26 55Z',red,ink,4)+
  pathD('M42 19C116 10 93 35 119 35V75', 'none',ink,13)+pathD('M42 19C116 10 93 35 119 35V75','none',light,7)+
  pathD('M29 36H58Q97 58 79 91H16Q-3 67 29 36Z','#c87937',ink,4)+
  pathD('M27 40Q3 61 18 77Q16 52 38 40Z',gold)+
  line('M22 39H65M9 75H87M12 83H83',ink,5)+tub(110,65)+tub(135,75)+tub(81,72);
const forge=pad+pathD('M26 19H60L56 48 71 68 68 107H12L15 67 30 48Z','#a45534',ink,4)+
 pathD('M21 18 23 6H61V18ZM27 96V75Q42 49 56 75V96Z',ink,ink,3)+pathD('M29 93 36 77 41 85 47 66 53 93Z',gold)+
 pathD('M69 48 105 20 146 47 141 96 71 100Z',light,ink,4)+
 pathD('M55 56 105 13 156 54 153 67H64Z',metal,ink,4)+times(5,i=>line('M'+(68+i*15)+' 58l8 -10',ink,2))+
 pathD('M78 72 124 72 141 74 128 82 112 83 111 90 122 99H82L93 91 91 84 84 84Z',ink);
const yard=pad+times(4,i=>at(15+i*42,24,pathD('M0 0V82L6 88V0Z',light,ink,3)))+line('M19 31H142M19 88H142',ink,3)+
 pathD('M18 25 75 33 138 23 105 7 42 7Z',paper,ink,4)+pathD('M67 9 82 9 101 28 77 33Z',red)+
 pathD('M68 40H89V53L108 61 106 73 89 69V91H68V68L52 74 49 60 68 54Z',light,ink,4)+c(78,66,15,red,ink,2.5)+c(78,66,7,paper,ink,2)+tub(121,72);
for(const [kind,data] of Object.entries({still,forge,yard}))out('deck-'+kind,160,120,data);

