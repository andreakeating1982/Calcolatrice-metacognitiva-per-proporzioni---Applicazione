// Adattatori facoltativi per il TRAPIANTO, non importati dall'app Proporzioni 9947.
// Non contengono un parser matematico, non usano fetch, React, storage o servizi esterni.
export const SOGLIA_BOX = 15;
export function caricoBox(totale) {
  if (totale === null || totale === undefined) return { totale: null, avvisa: false };
  if (!Number.isSafeInteger(totale) || totale < 0) throw new TypeError('Conta i box attivi con il motore della destinazione.');
  return { totale, avvisa: totale > SOGLIA_BOX };
}
/** locale(testo) -> piano verificato dal TUO motore, o null se fuori copertura.
 * remoto() restituisce una proposta; solo convalida() può trasformarla in piano.
 * Il ricevente applica solo risposte con stato 'pronto'; nuova input o annulla invalidano le precedenti. */
export function proposteConRevisione({locale, remoto, convalida}) {
  let versione=0, controller;
  function annulla(){ versione++; controller?.abort(); }
  async function prepara(testo){
    annulla(); const id=versione, richiesta=new AbortController(); controller=richiesta;
    if (!testo.trim()) return {stato:'vuoto'};
    try {
      let piano=await locale(testo);
      if (id!==versione) return {stato:'superato'};
      let origine='locale';
      if (piano==null) {
        if (!remoto) return {stato:'non-supportato'};
        const proposta=await remoto(testo,richiesta.signal);
        if (id!==versione) return {stato:'superato'};
        piano=await convalida(proposta,testo); origine='proposta-verificata';
      }
      if (id!==versione) return {stato:'superato'};
      return piano==null?{stato:'non-supportato'}:{stato:'pronto',piano,origine};
    } catch (e) { if(id!==versione) return {stato:'superato'}; throw e; }
  }
  return {prepara,annulla};
}
/** La chiave viene dal bias + geometria del disegno, MAI dalla soluzione attesa.
 * Istanziare una volta per attività; niente dati su disco. Cache solo delle letture riuscite. */
export function lettureCondivise(leggi,max=32){
  if (!Number.isSafeInteger(max)||max<1) throw new RangeError('Capacità della cache non valida');
  const cache=new Map(), attive=new Map();
  return (chiave,input)=>{
    if(!chiave) throw new TypeError('Firma del disegno mancante');
    if(cache.has(chiave)) return Promise.resolve(cache.get(chiave));
    if(attive.has(chiave)) return attive.get(chiave);
    const p=Promise.resolve().then(()=>leggi(input)).then(r=>{
      if (r?.status==='ok') {cache.set(chiave,r);if(cache.size>max) cache.delete(cache.keys().next().value);}return r;
    }).finally(()=>attive.delete(chiave));
    attive.set(chiave,p);return p;
  };
}
