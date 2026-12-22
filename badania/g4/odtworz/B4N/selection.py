from pathlib import Path
import json,sys,hashlib
p=Path('main')
J=lambda n:json.loads((p/n).read_text())
R=J('rows.json'); m=J('manifest.json')
assert len(R)==64 and m['baselineVerified']==16 and all(r['match'] for r in R) and not J('errors.json') and all(x['same'] for x in J('checks.json'))
def aggregate(arm,k=None):
 z=[r for r in R if r['arm']==arm and (k is None or k==r['k'])]
 return {n:sum(r[n] for r in z) for n in ('clean','groups','dead','blankRounds')}
arms=['N-L','N-S','N-K']
stat=[dict(arm=a,**aggregate(a)) for a in arms]
stat.sort(key=lambda r:(-r['clean'],-r['groups'],r['dead'],r['blankRounds'],arms.index(r['arm'])))
s={'chosen':stat[0]['arm'],'rank':stat,'rowSHA':hashlib.sha256((p/'rows.json').read_bytes()).hexdigest(),'adapter':m['adapter'],'html':m['html']}
with open('selected-naive.json','x') as h:json.dump(s,h,ensure_ascii=False,indent=2)
print('frozen control',s['chosen'])
