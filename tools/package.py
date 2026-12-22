#!/usr/bin/env python3
"""Assemble an immutable local candidate and rebuild its source in a fresh directory.

Run from anywhere: python3 tools/package.py v0.9 /path/to/a/new/folder
Requires Python >= 3.10 and Node >= 22; never installs dependencies.
"""
from pathlib import Path
from subprocess import run, PIPE, STDOUT
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib, json, re, sys, tempfile

BASE = Path(__file__).resolve().parent.parent
FOLDERS = ('app', 'art', 'battle', 'campaign', 'platform', 'shared', 'tests', 'tools', 'wydanie')
ALLOWED = {'.txt','.md','.cjs','.js','.json','.css','.svg','.ttf','.py','.mjs'}
DOCS = ('START-WINDOWS.txt','ZMIANY.txt','CO-SPRAWDZIC.txt','OCENA-ZESPOLU.txt','POMIARY.txt','DZIENNIK-TESTERA.txt')
NAME = 'Najemnicy.html'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def checked(args, cwd=BASE):
    result = run(args, cwd=cwd, stdout=PIPE, stderr=STDOUT, text=True, check=False)
    if result.returncode:
        raise SystemExit(result.stdout[-6500:] or f'{args[0]}: exit {result.returncode}')
    return result.stdout

def zip_write(output, entries):
    with ZipFile(output, 'x', compression=ZIP_DEFLATED, compresslevel=9) as output_zip:
        for filename, data in sorted(entries.items()):
            zi=ZipInfo(filename,date_time=(2026,12,16,0,0,0))
            zi.create_system=3
            zi.external_attr=0o100644 << 16
            output_zip.writestr(zi, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(output) as z:
        assert z.testzip() is None
        assert set(z.namelist())==set(entries)
        for filename, data in entries.items():
            assert z.read(filename)==data

def sources():
    files={'STYL.md':(BASE/'STYL.md').read_bytes()}
    for root in FOLDERS:
        for path in sorted((BASE/root).rglob('*')):
            rel=path.relative_to(BASE)
            if any(p.startswith('.') or p in ('node_modules','screens','__pycache__','tmp') for p in rel.parts):
                continue
            if not path.is_file() or (path.suffix.lower() not in ALLOWED and rel.as_posix() not in ('tools/dzienniki/03a.html','tools/dzienniki/03b.html','tools/dzienniki/04a.html','tools/dzienniki/05a.html','tools/dzienniki/06a.html','tools/dzienniki/07a.html','tools/dzienniki/08a.html','tools/dzienniki/09a.html')):
                continue
            if path.is_symlink() or not path.resolve().is_relative_to(BASE/root):
                raise SystemExit(f'Unexpected file: {rel}')
            if path.suffix=='.md' and root not in ('wydanie','tools') and rel.parent.as_posix()!='tests/diag/warta/zasieg':
                continue
            # Only keep native game fixtures; older, standalone acceptance
            # drivers target controls that are not in the current title flow.
            if root=='battle' and path.name.startswith('ui-'):
                continue
            if root=='campaign' and 'proof' in rel.parts:
                if path.name.endswith('-browser.cjs'):
                    continue
                if path.suffix=='.json' and path.name not in (
                        'B2-start.json','B11-archived-v6.json','B17-archived-v7.json',
                        'B19-first-246013.json','B19-archived-v8.json','B19-classic-pending.json',
                        'B19-owner-521-orders.json'):
                    continue
            if root=='tests' and path.name in (
                    'ui-convoy.cjs','ui-deck.cjs','ui-first.cjs','ui-home.cjs',
                    'ui-hover.cjs','ui-second.cjs'):
                continue
            data=path.read_bytes()
            if path.suffix!='.ttf' and any(s in data for s in [str(BASE.parent).encode(), str(Path.home()).encode()]):
                raise SystemExit(f'Review absolute or internal paths in {rel}')
            files[rel.as_posix()]=data
    return files

def sample_saves(cwd):
    # Optional, ordinary campaign saves. Recreate from actual full game orders;
    # do not inject earned skills, healing, cash or a simulated result.
    proof = json.loads(checked(['node','-e', '''
      const B=require('./campaign/core.cjs'),F=require('./app/flow.cjs');
      const next=require('./tests/diag/przystan/postoj.cjs').landing;
      const moved=name=>B.exportSave(B.importSave(require('node:fs').readFileSync(name,'utf8')));
      let both=next(undefined,false);
      for(const cmd of [{type:'boatCare',id:'olin'},{type:'swapHome',stay:'lena'},...Array(4).fill({type:'waitHour'})])both=F.transition(both,cmd);
      const {disaster}=require('./tests/disaster.cjs');
      const {sim}=require('./tests/rota.cjs');
      const route=sim(), crash=disaster(true).stages[0].save;
      const at=label=>route.stages.find(s=>s.label===label).save;
      console.log(JSON.stringify({...require('./tests/road-cases.cjs').cases(),'Po-brodzie.json':at('ford'),'Po-rozbiciu.json':crash,
       'Spotkanie-w-mlynie.json':require('./tests/diag/przy-mlynie.cjs').route('Olin-pusto').save,
       'Zwiadowca.json':moved('tests/fixtures/oko/trojka.json'),
       'Ostatnia-lodz.json':B.exportSave(next().campaign),'Dwie-kuracje.json':B.exportSave(both.campaign),
       'Zbiorka.json':moved('tests/fixtures/razem-na-umowie.json'),
       'Na-rozstajach.json':moved('tests/fixtures/rozstaje/wczesny-przystanek-h51.json'),
       'Przed-posilkiem.json':moved('tests/fixtures/rozstaje/dwie-domyslnie-postoj-przed.json'),
       'Pod-innym-dachem.json':moved('tests/diag/warta/tasmy/36-ira-h14.json'),
       'Dwa-kursy.json':moved('tests/fixtures/rozstaje/dwa-kursy-h16.json'),
       'Plan-Dobka.json':require('./tests/after-first.cjs').route().save,
       'Spotkanie-przy-brodzie.json':at('meet'),'Dyzur-Leny.json':at('rota'),'Przed-rogatkami.json':at('list')}));
    '''],cwd=cwd))
    return {'Zapisy/'+name:data.encode('utf-8') for name,data in proof.items()}

def main(ver, dest):
    if not re.fullmatch(r'v[0-9]+(?:[.][0-9]+){1,2}',ver):
        raise SystemExit('Use a version such as v0.1.')
    dest=Path(dest).resolve()
    if dest.exists():
        raise SystemExit('Destination exists. Use an empty new path; earlier candidates stay untouched.')
    src=sources()
    app=json.loads(src['app/pl.json'])
    if ver not in app['version']:
        raise SystemExit('Version mismatch on title screen.')
    docs={}
    for name in DOCS:
        t=src['wydanie/'+name].decode('utf-8-sig')
        if ver not in t or len(t)<250 or any(k in t for k in ('TODO','TBD','\n###\n','@@@')):
            raise SystemExit('Incomplete release note: '+name)
        docs[name]=b'\xef\xbb\xbf'+t.replace('\r\n','\n').replace('\n','\r\n').encode('utf-8')
    checked(['node','tools/build.cjs'])
    runtime=(BASE/'dist'/NAME).read_bytes()
    if b'Pr\xc3\xb3ba zespo\xc5\x82u' in runtime or any(token in runtime for token in [str(BASE.parent).encode(),str(Path.home()).encode()]):
        raise SystemExit('Review title or file paths.')
    source_name=f'Najemnicy-{ver}-zrodla.zip'
    package_name=f'Najemnicy-{ver}-gra.zip'
    app_name=f'Najemnicy-{ver}.html'
    with tempfile.TemporaryDirectory(prefix='najemnicy-package-') as tmp:
        work=Path(tmp);src_out=work/'src';play_out=work/'gra'
        zip_write(work/source_name,src)
        examples=sample_saves(BASE)
        playdocs={('Po-grze/'+k if k in ('OCENA-ZESPOLU.txt','POMIARY.txt','DZIENNIK-TESTERA.txt') else k):v for k,v in docs.items()}
        zip_write(work/package_name,{NAME:runtime,**playdocs,**examples})
        with ZipFile(work/source_name) as z:z.extractall(src_out)
        with ZipFile(work/package_name) as z:z.extractall(play_out)
        checked(['node','tools/build.cjs'],cwd=src_out)
        assert (src_out/'dist'/NAME).read_bytes()==(play_out/NAME).read_bytes()==runtime
        assert examples==sample_saves(src_out)
        tests=checked(['node','--test'],cwd=src_out)
        print(tests[-280:])
        if src!=sources():raise SystemExit('Source changed during packaging.')
        outputs={app_name:runtime,source_name:(work/source_name).read_bytes(),package_name:(work/package_name).read_bytes(),**docs}
    dest.mkdir(parents=True)
    for filename,data in outputs.items():
        (dest/filename).write_bytes(data)
    manifest=''.join(f'{sha(data)}  {name}\n' for name,data in sorted(outputs.items()))
    (dest/'SHA256SUMS.txt').write_text(manifest,encoding='utf-8')
    print(manifest)

if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit(__doc__)
    main(sys.argv[1],sys.argv[2])

