'use strict';

const {create}=require('../../tools/przeprawa.cjs');
const {distance,weapons}=require('../../app/hex-core.cjs');

const LIMIT=300;
const SEEDS=[36,109,3973029539,1,2,3,4,5];

function decide(game,policy) {
  const legal=game.actions(), end=legal.find(a=>a.type==='end');
  if(policy==='pas')return end;
  const {active,cells,units}=game.fact(), me=units.find(u=>u.id===active);
  const enemies=units.filter(u=>u.side!==me.side&&u.hp>0&&!u.escaped);
  const w=weapons[me.weapon], at=id=>cells.find(c=>c.id===id);
  const gap=(a,b)=>distance(at(a),at(b));
  const rangeGap=(from,to)=>{
    const d=gap(from,to);
    return Math.max(0,w.min-d,d-w.max);
  };
  const attacks=legal.filter(a=>a.type==='attack');
  const target=a=>enemies.find(u=>u.id===a.target);
  if(policy==='pancerz') {
    // Jawne cechy broni i aktualne PŻ/pancerz; nie odczytujemy rzutów ani zamiarów przeciwnika.
    const value=a=>{
      const u=target(a), soak=Math.min(u.armor,Math.ceil(w.power*w.armor));
      const hp=Math.min(u.hp,w.power-soak);
      return (hp>=u.hp?100:0)+(me.weapon==='hammer'?2.5*soak+hp:2*hp+0.25*soak);
    };
    attacks.sort((a,b)=>value(b)-value(a)||gap(me.at,target(a).at)-gap(me.at,target(b).at));
  }else{
    attacks.sort((a,b)=>gap(me.at,target(a).at)-gap(me.at,target(b).at));
  }
  if(attacks.length)return attacks[0];
  const reachGap=from=>Math.min(...enemies.map(u=>rangeGap(from,u.at)));
  const moves=legal.filter(a=>a.type==='move'&&reachGap(a.to)<reachGap(me.at));
  moves.sort((a,b)=>reachGap(a.to)-reachGap(b.to)||a.reactions.length-b.reactions.length||a.cost-b.cost);
  return moves[0]??end;
}

function play({pool,seed,policy}) {
  const game=create({pool,seed,scenario:'heksy-85'});
  let last=game.fact(), actions={move:0,attack:0,end:0};
  for(let count=0;count<LIMIT;count++){
    const action=decide(game,policy);
    if(!action)throw Error('Brak legalnego rozkazu przed rozstrzygnięciem.');
    actions[action.type]++;
    last=game.order(action);
    if(last.finish){
      const audit=game.audit();
      return {last,game,actions,count:count+1,rolls:audit.draws.length,
        enemyAttacks:audit.events.filter(e=>e.type==='attack'&&last.units.find(u=>u.id===e.actor)?.side==='enemy').length};
    }
  }
  throw Error(`Nierozstrzygnięta bitwa po ${LIMIT} rozkazach testowych: ${pool}/${seed}/${policy}, chwila ${last.tick}.`);
}

if(require.main===module){
  console.log('PA\tziarno\tpolityka\tfinał\trozkazy\tciosy gracza\tkroki gracza\tkońce kolejki\tciosy wroga\trzuty\tchwila\tnasi żywi\twrogowie na mapie');
  for(const pool of ['shared','split'])for(const seed of SEEDS)for(const policy of ['odruch','pancerz']){
    const r=play({pool,seed,policy});
    const alive=side=>r.last.units.filter(u=>u.side===side&&u.hp>0&&!u.escaped).length;
    console.log([pool,seed,policy,r.last.finish,r.count,r.actions.attack,r.actions.move,r.actions.end,r.enemyAttacks,r.rolls,r.last.tick,alive('player'),alive('enemy')].join('\t'));
  }
}

module.exports={play};
