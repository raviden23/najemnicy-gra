#!/usr/bin/env python3
"""Materialize the exact, independently built G4 source without replacing v0.9."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import shutil

here=Path(__file__).resolve().parent
repo=here.parents[1]
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--out",required=True,type=Path,help="Fresh directory outside the repository.")
p.add_argument("--base",type=Path,default=repo,help="The verified v0.9 checkout; defaults to this repository.")
args=p.parse_args()
out=args.out.resolve()
base=args.base.resolve()
patch=here/"nadpisania"
assert not out.is_relative_to(repo), "Use a fresh destination outside the repository."
assert not out.is_relative_to(base), "Do not write inside the v0.9 checkout."
assert not out.exists(), "Destination must not exist."
good={"app","battle","campaign","platform","shared","art","tools"}
plan=[]
spec=json.loads((here/"ZRODLA.json").read_text(encoding="utf-8"))
assert spec["base"]=="v0.9"
seen=set()
for row in spec["files"]:
    rel=PurePosixPath(row["file"])
    assert rel.parts and not rel.is_absolute() and ".." not in rel.parts and "\\" not in row["file"]
    assert rel.parts[0] in good and row["file"] not in seen
    seen.add(row["file"])
    source_root={"base":base,"variant":patch}[row["from"]]
    source=(source_root/rel).resolve()
    assert source.is_relative_to(source_root), "Source leaves its intended root."
    expected=row["sha256"]
    found=hashlib.sha256(source.read_bytes()).hexdigest() if source.is_file() else "brak pliku"
    if found!=expected:
        raise SystemExit(
            f"Przerwano składanie G4: {row['file']} ({row['from']}). "
            f"Oczekiwany SHA-256: {expected}; odczytano: {found}. "
            "Użyj zachowanego checkoutu v0.9 (--base) lub sprawdź plik wariantu; nic nie zapisano."
        )
    plan.append((source,rel))
out.mkdir(parents=True,exist_ok=False)
for source,rel in plan:
    new=out/rel
    new.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(source,new)
print(f"Verified {len(plan)} source files; wrote only {out}.")

