#!/usr/bin/env python3
"""Confronta il client Cloudflare ricostruito con le impronte registrate al rilascio 9947."""
import hashlib,sys,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
if len(sys.argv)!=2: sys.exit('Uso: python3 portabilita/verifica-build.py dist/client')
base=Path(sys.argv[1]);ref={}
for r in (ROOT/'KIT-IA/build-9947.sha256').read_text().splitlines():
    h,p=r.split('  ',1);ref[p.removeprefix('./')]=h
def html_stabile(data):
    return re.sub(rb'(\bi:"(?:__root__#|##|#login#login)",u:)\d{13}(,s:"success")',rb'\g<1>0\2',data)
htmlref=json.loads((ROOT/'KIT-IA/html-stabile-9947.json').read_text())
if not base.is_dir(): sys.exit('Directory di build assente')
reali={p.relative_to(base).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in base.rglob('*') if p.is_file()}
diff=[p for p in ref if ref[p]!=reali.get(p)];extra=sorted(set(reali)-set(ref)); html=[p for p in diff if p in htmlref and p in reali and hashlib.sha256(html_stabile((base/p).read_bytes())).hexdigest()==htmlref[p]];altri=[p for p in diff if p not in html]
print(json.dumps({'riferimento':9947,'file_client':len(reali),'attesi':len(ref),'identici':len(ref)-len(diff),'html_identici_salvo_timestamp_router':html,'diversi_o_assenti':altri,'in_piu':extra},ensure_ascii=False,indent=2))
if altri or extra: sys.exit(1)
