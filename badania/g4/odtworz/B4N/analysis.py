from pathlib import Path
from collections import Counter
import csv,hashlib,itertools,json,math
P=Path('.')
def J(name):return json.loads(Path(name).read_text())
def write(name,obj):Path(name).write_text(json.dumps(obj,ensure_ascii=False,indent=2))
def tsv(name,rows):
 with open(name,'w',encoding='utf-8',newline='') as h:
  w=csv.DictWriter(h,fieldnames=rows[0].keys(),delimiter='\t');w.writeheader();w.writerows(rows)
def count(d):return {'more':sum(n>0 for n in d),'equal':sum(n==0 for n in d),'less':sum(n<0 for n in d)}
def pct(x):return ('%+.1f'%x).replace('.',',')
def wilson(p,n):
 z=1.959964;x=p/n
 c=(x+z*z/(2*n))/(1+z*z/n);e=z*math.sqrt(x*(1-x)/n+z*z/(4*n*n))/(1+z*z/n)
 return [round(100*(c-e),1),round(100*(c+e),1)]
keys='clean full unfallen groups dead down saved injuries hp armor acts empty blankRounds noFoes mixed silent silenceZ silenceZRounds noAttackAny noGuardAny guardPrecluded noQUnknown noFamily alreadyCovered pureApproach optionGuardAtSamePlace optionGuardAfterMove guardInsteadLive switches'.split()
raw={phase:J(phase+'/rows.json') for phase in ('main','holdout')}
H={phase:J(phase+'/manifest.json') for phase in raw}
locked=J('selected-naive.json');best=locked['chosen']
assert H['holdout']['lock']==locked and H['holdout']['names']==['K-T',best]
assert H['main']['baselineVerified']==16 and len(raw['main'])==64 and len(raw['holdout'])==24
assert set(H['main']['seeds']).isdisjoint(H['holdout']['seeds'])
assert all(all(x['match'] for x in D) and not J(phase+'/errors.json') and all(x['same'] for x in J(phase+'/checks.json')) for phase,D in raw.items())
rows=[];worldRows=[];pairs=[];totals=[];observed=[]
for phase,D in raw.items():
 I=list(dict.fromkeys(r['i'] for r in D));idx={(r['i'],r['k'],r['arm']):r for r in D}
 t=H[phase]
 for k in (0,1,3):
  for a in t['names']:
   Z=[x for x in D if x['arm']==a and (not k or x['k']==k)]
   row={'phase':phase,'arm':a,'k':k,'n':len(Z),**{f:sum(x[f] for x in Z) for f in keys},
      **{'g'+str(j):sum(x['groups']==j for x in Z) for j in range(4)}}
   totals.append(row)
  for n in t['names'][1:]:
   pair=[(idx[i,k0,'K-T'],idx[i,k0,n]) for i in I for k0 in (1,3) if not k or k0==k]
   assert all(x['rng']==y['rng'] and x['startHash']==y['startHash'] and x['seed']==y['seed'] for x,y in pair)
   f=lambda a,b,s:a[s]-b[s]
   diff={s:[f(x,y,s) for x,y in pair] for s in keys}
   mat=[[sum(x['groups']==a and y['groups']==b for x,y in pair) for b in range(4)]for a in range(4)]
   delta={s:sum(diff[s]) for s in keys}
   wr=[]
   for i in I:
    a=[(x,y) for x,y in pair if x['i']==i]
    wr.append({'phase':phase,'naive':n,'i':i,'seed':a[0][0]['seed'],'k':k,
      **{s:sum(f(x,y,s) for x,y in a) for s in keys}})
   worldRows.extend(wr)
   pos=sum(w['clean']>0 for w in wr);neg=sum(w['clean']<0 for w in wr)
   r={'phase':phase,'naive':n,'k':k,'n':len(pair),'worlds':len(I),'delta':delta,
      'pairDirection':{s:count(diff[s]) for s in keys},'worldDirection':{s:count([w[s] for w in wr]) for s in keys},
      'moreWorldsPct95':wilson(pos,len(I)),'lessWorldsPct95':wilson(neg,len(I)),'matrix':mat}
   pairs.append(r)
   if not k:
    for x,y in pair:
     rows.append({'phase':phase,'naive':n,'i':x['i'],'seed':x['seed'],'k':x['k'],'Ktrace':x['id'],'Ntrace':y['id'],
       'Kfamilies':x['groups'],'Nfamilies':y['groups'],'Kdead':x['deadIds'],'Ndead':y['deadIds'],
       **{s:f(x,y,s) for s in keys}})
 for r in D:
  if r['arm']!='K-T':continue
  t=J(phase+'/trace/'+r['id']+'.json')
  for a in t['actions']:
   if a['mode']!='E':continue
   g=next((x for x in a['view']['groups'] if x['no']==a['group']),{})
   observed.append({'phase':phase,'id':r['id'],'k':r['k'],'i':r['i'],'round':a['round'],'act':a['n'],'actor':a['actor'],
      'group':a['group'],'q':a['q'],'stepStatus':g.get('status'),'action':a['action']['type'] if a['action'] else '-',
      'directAtGuard':a.get('directAtGuard',[]),'necessary':len(a['necessary']),'actualTargets':(a.get('action') or {}).get('target'),'foes':a['foeCount']})
tsv('pairs.tsv',rows);tsv('world-pairs.tsv',worldRows);tsv('totals.tsv',totals);tsv('decisions-K-T.tsv',observed);write('pairs.json',pairs)
summary=lambda phase,a,k=0:next(x for x in totals if x['phase']==phase and x['arm']==a and x['k']==k)
po=lambda phase,k=0:next(x for x in pairs if x['phase']==phase and x['naive']==best and x['k']==k)
m,h=po('main'),po('holdout');C=J('contrasts.json')
World=lambda d,s:' / '.join(str(d[s][n]) for n in ('more','equal','less'))
passed=m['delta']['clean']>=4 and m['worldDirection']['clean']['more']>=3 and m['delta']['dead']<=0 and all(po('main',k)['delta']['clean']>=0 for k in (1,3))
assert passed and best=='N-S'
contra1,contra2=C['opposites'],C['tradeoff']
assert contra1 and contra2
L=[]
def w(line=''):L.append(line)
def table(keys,l,rs):
 w('| '+' | '.join(l.split('¦'))+' |');w('|'+'---|'*len(keys.split()))
 for r in rs:w('| '+' | '.join(str(r[k]) for k in keys.split())+' |')
 w()
w('# G4 • B4N • niezmieniony K‑T kontra stała osłona bez ataku')
w()
w('**Próg na jedną prywatną bitwę przechodzi.** Stała osoba może wystarczyć, ale rozkaz „zawsze osłaniaj, nigdy nie atakuj” nie wystarczał w tym teście. K-T, czyli stały rekrut, który zależnie od sytuacji może osłonić albo zaatakować, przeprowadził wszystkich bez poległych w **16/16** prób, najlepsza prosta polityka **6/16**. Na nowych ziarnach **10/12 wobec 3/12**. Nie jest to dowód, że trzeba zmieniać przewodnika ani zalecenie wydania G4.')
w()
w('## Co porównano')
w('Ta sama zamrożona gra: 0f8a34c4c21109bfb27a1a80b8b54c000420ea131cfe28a2f778fd27a09fc281. Protokół zapisany przed próbą: 5403012984eecb825f41a10edadfc6f112bc0c149d6d438f62345a8467ab449d. Adapter: '+H['main']['adapter']+'. 64/64 główne, 24/24 holdout, 6/6 dokładnych powtórek, wszystkie pary mają zgodne starty i RNG. 16/16 K-T z B4 potwierdzono ponownie: wejście, wszystkie rozkazy i natywne zdarzenia, końcowe rozliczenie i straty są identyczne. Żadnego nowego strojenia mechaniki lub K-T. Holdout użył N-S zamrożonego w selected-naive.json po 64 przebiegach, zanim uruchomiono którykolwiek z 24 nowych. Tego nie łączono z wynikami A.')
w('N-L, N-S i N-K oznaczają odpowiednio Lenę, Mirana albo rekruta jako jedyną osobę z priorytetem do widocznego nieosłoniętego kroku. Nigdy nie atakują; mogą się zbliżyć do kroku tylko po to, by go osłonić, a w czasie zajętego/niewidocznego kroku zostają na osłonie. Pozostałe osoby atakują najbliższego według oryginalnego P; spontanicznie mogą osłonić tylko, gdy nie mają legalnego ataku. Bez dopisywania decyzji o rannych, celu wroga lub rezerwie. Z trzech prostych kandydatów wybrano N-S wg ustalonej kolejności: pełne bez poległych, rodziny, zgony, puste rundy. N-K daje o dwie rodziny więcej niż N-S, ale jedną pełną mniej; pozostaje ważną kontrolą z tym samym rekrutem co K-T.')
w()
w('## Wynik i różnice w parach')
w()
table('phase arm k n g3 g2 g1 g0 clean unfallen dead down hp armor blankRounds noFoes silenceZRounds',
 'Próba¦Polityka¦Skład¦N¦3/3¦2/3¦1/3¦0/3¦3/3 bez poległych¦3/3 bez powaleń¦Zgony¦Powalenia¦Ubytek PŻ¦Ubytek pancerza¦Puste rundy¦Rundy bez wroga¦Bez wroga i bez decyzji',totals)
for phase,r in (('Główna',m),('Holdout',h)):
 c=r['pairDirection']['clean'];d=r['worldDirection']['clean'];a,b=r['moreWorldsPct95']
 w(f'- **{phase}:** K-T wobec {best} {c["more"]}/{c["equal"]}/{c["less"]} lepiej/równo/gorzej na wspólnych startach; na ziarnach {d["more"]}/{d["equal"]}/{d["less"]}. Netto {r["delta"]["clean"]:+d} pełnych bez poległych ({pct(100*r["delta"]["clean"]/r["n"])} p.p.), {r["delta"]["groups"]:+d} przeprowadzonych rodzin, {r["delta"]["dead"]:+d} poległych, {r["delta"]["hp"]:+d} utraty PŻ, {r["delta"]["armor"]:+d} utraty pancerza. Odsetek ziaren z dodatnim bilansem, opisowy Wilson 95%: {a}–{b}%.')
w('Zamrożony próg C: ≥4 pełne netto, poprawa na ≥3 ziarnach, każdy skład bez pogorszenia, brak dodatkowych zgonów. Faktycznie: +10 pełnych, 6 ziaren, składy +4 i +6, 0 vs 7 zgonów. Niezależnie w holdoucie składy +3 i +4, runda bez decyzji wg B4 = 0 przy obu regułach. Ochrona nie jest darmowa: K-T zużywa więcej pancerza (+14 i +22), a w holdoucie liczba utraconych PŻ niemal identyczna.')
w()
w('**Kontrprzykład, który warto zostawić do sprawdzenia na żywo:** H1 = 2704305628. K-T kończy 0/3 w obu składach, w obu giną Lena i Miran. N-S w K1 ma 3/3 bez poległych, w K3 ma 0/3, ale kończy bez poległych. To jedno ziarno, nie cztery niezależne zgony. Nie wolno zasłonić tego dobrym wynikiem średnim.')
w()
w('## Czy decyzje rzeczywiście wynikają z sytuacji')
w('Dwie najwcześniejsze kontry według prerejestracji, obie na H1/K1; tylko jeden początkowy rozkaz jest zastępowany, reszta tej rundy używa tego samego K-T. Wybór polityki pozostaje ślepy na rzut. Kontry nie są częścią wyniku 88 prób.')
w('1. **Miran, R1, aktywacja 2, ten sam stan w B6.** K-T idzie do C4 i atakuje Rudego. Pudłuje, a odpowiedź zabiera cały pancerz Mirana. Prosty Miran idzie na B4 i osłania C3; rodzina robi dokładnie ten sam krok, ale Miran zachowuje 5 pancerza. Tu uproszczona osłona jest lokalnie lepsza. Rekrut, idąc za K-T, nie musi dublować tej samej osłony. To nie jest twierdzenie, że zmiana sama gwarantuje wynik całego starcia.')
w('2. **Ira, R1, aktywacja 3, stan po dojściu do C3.** Może z tego samego miejsca legalnie atakować Płotkę albo osłonić konkretny krok B4→C3. Osłona, wybrana przez K-T, umożliwia krok, a sam atak jest draśnięciem za 2 PŻ i zostawia rodzinę na B4. Nie chodzi o symbol rozkazu ani o zmianę imienia przewodnika.')
w('W holdoucie rekrut K-T w roli eskortującego osłaniał 54 razy widoczny nieosłonięty krok; 2 razy wybrał atak, gdy do kroku nie dosięgał. Gdy wybrany krok fizycznie blokował wróg, rekrut 16 razy atakował. Na H5 w R5 obaj rekruci, z F3, atakują członka rezerwy przy już osłoniętym kroku, zamiast go dublować. Są to decyzje z faktycznych śladów; nie przypisujemy całości przewagi jednemu z tych zachowań.')
w()
w('## Gdy opcji brakowało')
for phase in ('main','holdout'):
 a=summary(phase,'K-T');b=summary(phase,best)
 w(f'- {phase}: {a["noAttackAny"]} aktywacji K-T i {b["noAttackAny"]} pozostałych walczących postaci {best} bez żadnego osiągalnego legalnego ataku. Wyznaczony prosty eskortujący miał {b["guardPrecluded"]} aktywacji z krokiem odciętym albo za daleko mimo legalnej osłony na miejscu; {b["noQUnknown"]} aktywacji bez pokazanego kroku, {b["alreadyCovered"]} z już pokrytymi krokami. Brak legalnej osłony do końca aktywacji: {b["noGuardAny"]}. Pustych rund {a["blankRounds"]}:{b["blankRounds"]}; aktywacji bez wroga i bez wykazanego wyboru {a["silenceZ"]}:{b["silenceZ"]}, nie całych rund. Nie oceniano, czy gracz odbiera wszystkie inne rundy jako ciekawe.')
w()
w('**Rekomendacja:** jedna zamknięta próba gry, bez publikacji. Pytanie do niej: czy człowiek sam zauważy dwa różne powody, by nie naciskać ciągle osłony lub ataku? Szczególnie przyda się H1, na którym prosty ruch Mirana w R1 oszczędza pancerz, a mimo to Ira ma prawdziwą decyzję o kroku rodziny.')
w()
w('Surowe ślady w main/trace i holdout/trace, kontrpróby w contrasts.json, manifest i blokada wyboru w selected-naive.json, pary w pairs.tsv i world-pairs.tsv, stan eskorty w decisions-K-T.tsv. Pakiet nie zawiera wyników A ani nie publikuje gry.')
Path('B4N-raport.md').write_text('\n'.join(L)+'\n')
print('B4N',m['delta']['clean'],h['delta']['clean'],len(L))
