#!/usr/bin/env python3
"""Esporta il contenuto di un commit già controllato, verifica le impronte senza estrarre o eseguire il codice."""
import argparse, hashlib, json, os, re, stat, subprocess, sys, tarfile, tempfile, zipfile
from pathlib import Path, PurePosixPath
ROOT=Path(__file__).resolve().parents[1]; PROD=9947; PREFIX=f'Calcolatrice-Proporzioni-{PROD}/'; MAN='MANIFEST-EXPORT.json'; PIN='KIT-IA/impronte-runtime.json'; REV='7a0f5624e15f1a3ae27cd27b5281554a79db1da8'
REQUIRED={'.env.example','package.json','pnpm-lock.yaml','README.md','INIZIA-QUI.md','REBUILD.md','ADATTARE.md','AGENTS.md','RENDER.md','ACCESSIBILITA.md','render.yaml',PIN,'KIT-IA/prepara.py','KIT-IA/mappa.json','KIT-IA/PROMPT-EQUAZIONI.md','KIT-IA/PROMPT-ESPRESSIONI.md','KIT-IA/COLLAUDO.md','KIT-IA/casi.json','KIT-IA/smoke-ui.mjs','KIT-IA/qa-cornice.mjs',f'KIT-IA/build-{PROD}.sha256',f'KIT-IA/html-stabile-{PROD}.json','KIT-IA/differenze/04-cornice-dinamica.diff','KIT-IA/differenze/05-pulsante-modalita-centrato.diff','KIT-IA/differenze/06-invio-pdf-email.diff','KIT-IA/differenze/07-tipografia-14pt-e-formule-marrone.diff','portabilita/start-render.mjs','cornice-dinamica/embed-proporzioni-dedicata.html','cornice-dinamica/CORNICE-PORTABILITA-IA.md','cornice-dinamica/genera-cornice.py','cornice-dinamica/test_genera_cornice.py','scripts/qa-modalita-select.mjs','scripts/qa-email-font-formulas.mjs','scripts/qa-pdf-doc.ts'}
BAD={'.git','.ssh','node_modules','dist','dist-render','data','.wrangler','.tanstack','__pycache__','.DS_Store','.npmrc','.dev.vars','template.json','fix-db.mjs','env.generated.ts'}
PAT=re.compile(rb'-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----|(?:postgres(?:ql)?://)[^\s:@/]+:[^\s@/]+@|(?:ghp_|github_pat_)[A-Za-z0-9_]{32,}|(?<![A-Za-z0-9+/])AKIA[0-9A-Z]{16}(?![A-Za-z0-9+/])')
def fail(s): raise ValueError(s)
def safe(n):
    p=PurePosixPath(n)
    if not n or '\\' in n or p.is_absolute() or n!=str(p) or '..' in p.parts or ':' in n or any(x in BAD or (x.startswith('.env') and x!='.env.example') or x.startswith('.dev.vars') or x.startswith('diag_') for x in p.parts) or p.suffix.lower() in {'.db','.sqlite','.sqlite3','.log','.pem','.key','.pyc','.zip'}: fail('Percorso escluso: '+n)
def inspect(n,b):
    safe(n)
    if n=='.env.example':
        if any(l.strip() and not l.lstrip().startswith('#') and not re.fullmatch(r'[A-Z0-9_]+=',l.strip()) for l in b.decode().splitlines()):fail('Nel modello env si accettano soltanto valori vuoti')
    if PAT.search(b):fail('Possibile segreto: controlla '+n+' (valore non stampato)')
    if n.endswith(('.wasm','.onnx','.woff2','.pdf')) and b.startswith(b'version https://git-lfs.github.com'):fail('Puntatore LFS anziché asset in '+n)
def run(*cmd): return subprocess.check_output(cmd,cwd=ROOT)
def digest(b): return hashlib.sha256(b).hexdigest()
def entry(z,n,b,mode=0o644):
    i=zipfile.ZipInfo(PREFIX+n,(2026,12,6,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=(stat.S_IFREG|mode)<<16; z.writestr(i,b,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
def checkpins(pin,meta):
    if pin['commit']!=REV or pin['produzione']!=PROD or not pin['file']:fail('Baseline non valida')
    for p,h in pin['file'].items():
        if meta.get(p,{}).get('sha256')!=h:fail('Sorgente non identica alla produzione: '+p)
    if REQUIRED-set(meta):fail('Obbligatori mancanti: '+str(sorted(REQUIRED-set(meta))))
def create(out):
    if out.exists():fail('Uscita già esistente: scegliere un nuovo nome')
    if run('git','status','--porcelain').strip():fail('Working tree non pulito: non esportare modifiche non verificate')
    commit=run('git','rev-parse','HEAD').decode().strip(); meta={};pin=None
    with tempfile.TemporaryDirectory(dir=out.parent) as td:
        tar=Path(td)/'git.tar'; dest=Path(td)/'candidato.zip';subprocess.run(['git','archive','HEAD','--format=tar','-o',str(tar)],cwd=ROOT,check=True)
        with tarfile.open(tar) as t, zipfile.ZipFile(dest,'w') as z:
            for m in t:
                if m.isdir(): continue
                if not m.isfile():fail('Nessun link o device: '+m.name)
                n=m.name
                if n==MAN: continue # repo ricreato dall'export: non riciclare il vecchio manifest
                data=t.extractfile(m).read();inspect(n,data);entry(z,n,data,0o755 if m.mode&0o111 else 0o644);meta[n]={'sha256':digest(data),'bytes':len(data)}
                if n==PIN:pin=json.loads(data)
            checkpins(pin,meta);entry(z,MAN,(json.dumps({'schema':1,'runtime':REV,'produzione':PROD,'commit_export':commit,'files':meta},sort_keys=True,indent=2)+'\n').encode())
        verify(dest,quiet=True);os.link(dest,out) # fallisce, senza sostituire un file apparso nel frattempo
    return verify(out)
def verify(f,quiet=False):
    with zipfile.ZipFile(f) as z:
        names=z.namelist()
        if len(names)!=len(set(names)) or len(names)>2500:fail('Indice ZIP irregolare')
        if any(not n.startswith(PREFIX) for n in names):fail('Prefisso inatteso')
        if sum(i.file_size for i in z.infolist())>450_000_000 or any(i.file_size>80_000_000 for i in z.infolist()):fail('Dimensioni anomale')
        for i in z.infolist():
            safe(i.filename[len(PREFIX):]);
            if not stat.S_ISREG(i.external_attr>>16):fail('Entry ZIP non regolare: '+i.filename)
        if z.testzip() is not None:fail('Errore CRC')
        manifest=json.loads(z.read(PREFIX+MAN));meta=manifest['files']
        if manifest.get('runtime')!=REV or manifest.get('produzione')!=PROD:fail('Identità del pacchetto inattesa')
        if set(names)!={PREFIX+n for n in [*meta,MAN]}:fail('Inventario incompleto')
        for n,v in meta.items():
            b=z.read(PREFIX+n);inspect(n,b)
            if len(b)!=v['bytes'] or digest(b)!=v['sha256']:fail('Impronta errata: '+n)
        pin=json.loads(z.read(PREFIX+PIN));checkpins(pin,meta)
    report={'file':f.name,'produzione':PROD,'commit_runtime':REV,'commit_export':manifest['commit_export'],'file_payload':len(meta),'impronte_originali':len(pin['file']),'byte':f.stat().st_size,'sha256':digest(f.read_bytes()),'crc_inventario_impronte':'ok'}
    if not quiet: print(json.dumps(report,ensure_ascii=False,indent=2))
    return report
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('azione',choices=['crea','verifica']);p.add_argument('archivio',type=Path);args=p.parse_args()
    try:(create if args.azione=='crea' else verify)(args.archivio.resolve())
    except (OSError,ValueError,KeyError,subprocess.SubprocessError,zipfile.BadZipFile) as e:sys.exit(str(e))
