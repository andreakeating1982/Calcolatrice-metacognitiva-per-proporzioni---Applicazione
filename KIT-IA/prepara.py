#!/usr/bin/env python3
"""Mappa di lettura per l'IA. Stdlib, niente rete o scritture nel progetto di destinazione."""
import argparse, json, sys
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
DATA=json.loads((HERE/'mappa.json').read_text(encoding='utf-8'))

def lista(profilo, repo=None, area=None):
    if repo is not None:
        repo=repo.resolve()
        if not repo.is_dir(): raise ValueError('La directory target indicata non esiste.')
    items=[]
    for gruppo in DATA['aree']:
        if area and gruppo['id']!=area: continue
        src=[]
        for nome,ancore in gruppo['fonti'].items():
            righe=(ROOT/nome).read_text(encoding='utf-8').splitlines()
            for a in ancore:
                n=next((i for i,s in enumerate(righe,1) if a in s),None)
                if n is None: raise ValueError(f'Ancora assente nel donatore: {nome} :: {a}')
                src.append({'file':nome,'riga':n,'ancora':a})
        targets=[]
        for nome in gruppo[profilo]:
            presente=None if repo is None else ((repo/nome).resolve().is_relative_to(repo) and (repo/nome).is_file())
            targets.append({'file':nome,'presente':presente})
        items.append({'id':gruppo['id'],'titolo':gruppo['titolo'],'portare':gruppo['portare'],'sorgenti':src,'candidati_target':targets})
    return {'versione':DATA['versione'],'donatore':DATA['commit_runtime'],'profilo':profilo,'aree':items}

def testo(report):
    p=report['profilo']; out=[f'# Trapianto → {p.title()}', '',f"Donatore {report['versione']} · `{report['donatore'][:7]}`. Questa è una mappa, non una patch applicata.",f'Leggi KIT-IA/PROMPT-{p.upper()}.md, cornice-dinamica/CORNICE-PORTABILITA-IA.md e KIT-IA/COLLAUDO.md. Prima individua i motori reali della destinazione.']
    for a in report['aree']:
        out += ['',f"## {a['titolo']}",a['portare'],'','Punti di lettura nel donatore:']
        out += [f"- `{r['file']}:{r['riga']}` — `{r['ancora']}`" for r in a['sorgenti']]
        out+=['','Nel target (la presenza del file non prova che la funzione sia già implementata):']
        for r in a['candidati_target']:
            stato='candidato, non verificato' if r['presente'] is None else 'presente' if r['presente'] else 'da individuare per responsabilità nel checkout attuale'
            out += [f"- `{r['file']}` — {stato}"]
    return '\n'.join(out)+'\n'

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('profilo',choices=['equazioni','espressioni']);ap.add_argument('--repo',type=Path,help='Checkout target da ispezionare in sola lettura (facoltativo)');ap.add_argument('--area',choices=[a['id'] for a in DATA['aree']]);ap.add_argument('--json',action='store_true');args=ap.parse_args()
    try: report=lista(args.profilo,args.repo,args.area)
    except (ValueError,OSError,KeyError) as e: sys.exit(str(e))
    print(json.dumps(report,ensure_ascii=False,indent=2) if args.json else testo(report),end='\n')
if __name__=='__main__': main()
