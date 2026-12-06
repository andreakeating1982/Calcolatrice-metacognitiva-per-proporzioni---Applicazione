# Da GitHub a Render · profilo Node opzionale

La produzione **9947** (`7a0f562`) usa **Cloudflare Workers**. Il suo `dist/server/index.js` non è un server Node eseguibile con `node`. Per un nuovo **Web Service Render** questo ZIP aggiunge una configurazione separata, senza cambiare `src/`, le versioni npm o la configurazione Cloudflare. Non selezionare *Static Site*: voce/visione, invio PDF per email (`/api/share-pdf`) e sessioni richiedono un backend.

1. Estrai lo ZIP. Crea una **nuova** repository GitHub privata o pubblica accessibile a Render; carica il contenuto della radice (non soltanto lo ZIP e non il manifest generato). Conserva file nascosti, lockfile, modelli e font. Non caricare `.env`, database o token. Se usi Git LFS assicurati che il build riceva i binari, non puntatori di testo.
2. Su Render scegli **New → Blueprint**, collega la repository, controlla `render.yaml`, nome ed eventuali condizioni del servizio prima di creare risorse. In alternativa **Web Service → Node**, root directory quella di `package.json`, `NODE_VERSION=22.23.4`, `NODE_ENV=production`. Il progetto legge `PORT` assegnata da Render. L’URL pubblico viene da `RENDER_EXTERNAL_URL`; imposta `PUBLIC_ORIGIN=https://tuo-dominio` se usi un dominio personalizzato. Nessun database è creato dal Blueprint. `autoDeployTrigger: off`: avvia eventuali rilasci manualmente dopo i test.
3. Comandi equivalenti, anche per una prova locale senza servizi esterni:

```sh
corepack enable
pnpm install --frozen-lockfile --prod=false
pnpm check && pnpm test:proporzioni && node --test KIT-IA/portabile.test.mjs && python3 cornice-dinamica/genera-cornice.py --check
pnpm exec vite build --config portabilita/vite.render.config.ts
PORT=4100 node portabilita/start-render.mjs
# Apri http://localhost:4100/ ; la build separata è in dist-render/{client,server}.
```

Il server serve solo i file pubblici compilati e passa le altre richieste al gestore SSR. Gli alias Node impiegano `renderEnv.server.ts` (ambiente a runtime) e `dbRender.server.ts` (PostgreSQL TCP). La build incorpora il driver `postgres` dal lockfile: l’avvio Node non richiede le devDependencies. L’origine fidata non proviene da intestazioni inoltrate dal visitatore; senza IP attendibile, il limite IP resta condiviso. Header microfono, limite payload fino a 3,2 MB su `/api/share-pdf` e MIME dei font/WASM sono serviti da `portabilita/start-render.mjs`.

### Servizi che non viaggiano nello ZIP

- **Matematica locale:** senza segreti si devono aprire l’home, un esercizio digitato e le guide; il login e l’IA non sono configurati. L’assenza d’IA non autorizza a trasformare una proposta incerta in soluzione.
- **IA e autenticazione:** serve un PostgreSQL **dedicato alla nuova installazione**, `DATABASE_URL`, un `BETTER_AUTH_SECRET` nuovo e un `EASY_PEASY_API_KEY` server abilitato all’uso esterno. Inserisci valori solo nell’ambiente **segreto** di Render. Non usare le credenziali o i dati delle altre app. Mai `VITE_…` per un segreto.
- **Schema:** solo con autorizzazione sul **nuovo database vuoto** e dopo aver controllato la migrazione, esegui una volta `pnpm exec drizzle-kit migrate` dalla radice con le variabili del nuovo ambiente. Non durante la build, non usare reset o seed. Le migrazioni SQL dello ZIP non contengono righe di utenti. Su DB con dati la migrazione è un progetto separato e richiede backup e controllo.
- Login Google condiviso e storage non si trasferiscono per il semplice fatto di cambiare host. Per Google verifica dominio/redirect presso il servizio di autenticazione; se non autorizzato, non promettere il login Google. Per abilitare i link diretti dell’invio PDF per email (`/api/share-pdf`) e gli upload generici su Render occorre un bucket compatibile S3 con le relative `STORAGE_*` configurate nel nuovo ambiente (senza di esse il download locale del PDF continua a funzionare, mentre `/api/share-pdf` risponde con errore controllato). L’acquisizione dell’esercizio non richiede di archiviare le foto degli studenti.

### Dopo un eventuale rilascio autorizzato su Render

- [ ] GET `/` mostra il titolo corretto, PDF sono PDF, `/wasm/…` restituisce `application/wasm`, `/models/comer/vocab.json` è JSON reale. Il servizio non deve essere un server di sviluppo.
- [ ] Prova separatamente sessione, IA e quote con credenziali proprie; un 401/503 senza configurazione è previsto, non aggirarlo. Se `vite` non è trovato, ricontrolla `--prod=false`. Se `cloudflare:workers` manca su Node, hai usato il profilo di build sbagliato.
- [ ] Genera la cornice destinata al nuovo sito con `python3 cornice-dinamica/genera-cornice.py --url <NUOVO_URL> --titolo <TITOLO> --famiglia-font <FAMIGLIA_DEDICATA> --out <FILE>` e collaudala nel browser con `node KIT-IA/qa-cornice.mjs` (font isolato, `allow="microphone"`, filtri `postMessage` e fullscreen). Non aggiornare automaticamente Blogger o l’URL di produzione della sorgente.

Il profilo è collaudabile **localmente**. Non sono inclusi un account Render, un deploy remoto o la migrazione dei dati reali.
