# KORE77-Video

Il motore dei video di [KORE77](https://www.kore77.com). Trasforma gli articoli di Insights e le pagine del sito in video per i social e per YouTube. Gira interamente su GitHub Actions, senza programmi di montaggio e senza interventi a mano.

La regia è di **K-Hub**, lo strumento interno di KORE77: sceglie i contenuti, manda i dati, controlla il risultato e pubblica. Questo repository monta e basta: nessun workflow pubblica sui social.

## Che cosa produce

| Prodotto | Formato | Note |
| --- | --- | --- |
| Reel | 1080x1920, circa 26 s (versione breve circa 20 s) | Instagram e Facebook. Testi, foto e pulsanti restano nella parte che si vede anche nel feed del telefono, dove il video è ritagliato in 4:5 |
| Storia | 1080x1920, 13 s | Instagram e Facebook |
| Reel 4:5 | 1080x1350 | Pagina LinkedIn |
| Reel per TikTok | 1080x1920 | Solo se richiesto. Ha anche una versione con suoni e accordi generati dal codice |
| Video del sito | Reel e storia | Riprese delle pagine web con Playwright |
| Video lungo | 1920x1080, da 2 a 7 minuti | Con capitoli, sottotitoli e miniatura, per YouTube |
| Anteprime | Immagini JPG | Fotogrammi di verifica e provini delle riprese, da guardare prima di pubblicare |

## Come funziona

```
K-Hub                      GitHub Actions                               K-Hub
sceglie contenuti   -->    prepara i dati e scarica le immagini   -->   scarica il risultato
e manda i dati             monta (HyperFrames, ffmpeg)                  lo controlla
                           controlla il file finito                     pubblica, se attivo
                           consegna
```

- **Dati.** Arrivano come JSON e vengono validati prima di tutto: testi di lunghezza limitata e immagini solo da fonti ammesse. Nessun comando viene dai dati.
- **Montaggio.** [HyperFrames](https://github.com/heygen-com/hyperframes) rende fotogramma per fotogramma delle pagine HTML animate con GSAP. Se non riesce, reel e storie si montano con ffmpeg.
- **Consegna.** Il risultato va in un artefatto di breve durata. In alternativa, se i dati lo chiedono, va direttamente nel Drive privato e su GitHub resta solo un foglietto con le impronte dei file.

## Attivo, facoltativo, in prova

Molte funzioni si accendono solo dai dati inviati da K-Hub. Senza la richiesta, il video esce come prima.

| Funzione | Stato |
| --- | --- |
| Reel, storie, reel 4:5 | Attivi |
| Video lunghi, video del sito, versione TikTok | Solo su richiesta |
| Voce sintetica nei reel | Facoltativa, spenta in partenza |
| Nuovo metodo per la voce sintetica, nei reel e nei video lunghi | Spento, parte solo se richiesto |
| Adattamento della voce del nuovo metodo, nei reel e nei video lunghi | Spento, parte solo se richiesto |
| Scritta che dichiara la voce generata con AI | Quando i dati la chiedono |
| Taglio veloce fra i punti del reel | Solo su richiesta |
| Riprese di repertorio sopra le schede dei video lunghi | Spente finché non richieste |
| Avatar: una frase con il volto, nel cerchio in basso a destra dei video lunghi | Spento finché non richiesto |
| Scene 3D nostre fra le riprese dei video lunghi | Solo quando i dati le chiedono, al massimo nove per video, mai due di fila e mai la stessa due volte |

I video lunghi sono narrati con voce sintetica. I file riservati viaggiano cifrati.

### Il nuovo metodo nei video lunghi

Si accende solo se i dati hanno `voce.metodo = 5` e la consegna privata. Senza, dati, lavori e mix restano quelli di sempre.

- **Lavori paralleli.** Le frasi si dividono in 8 pezzi di frasi vicine, con circa le stesse parole e i tagli fra due scene quando si può (`tutorial/voce5_lungo.py`). I file fra un lavoro e l'altro sono cifrati.
- **Stessa voce in tutti i pezzi.** Ogni lavoro misura somiglianza, tono di base e ritmo contro lo stesso riferimento. Fra le prese valide si sceglie la serie con i passaggi più morbidi da una frase all'altra, anche fra due pezzi.
- **Soglie di sempre.** Parole, scatti, fondo, somiglianza e misura finale non cambiano. Una frase senza una presa valida ferma il video, con il motivo: la voce di prima non la sostituisce mai.
- **Pause.** Dipendono da come si parla: più corte prima di "ma" o fra due frasi brevi, più lunghe dopo una domanda o a fine scena, mai due uguali di fila (`tutorial/pause5.py`).
- **Segreti.** L'ambiente GitHub `voce-5` oggi non esiste: va creato, limitato a `main`, prima di accendere il metodo. Conterrà i segreti della voce, che vede solo il passo che esegue `video/riferimento.py`.

### Adattamento della voce

Un file addestrato a parte rende la voce del nuovo metodo più naturale nel ritmo. Si usa solo se i dati hanno `voce.metodo = 5` e `voce.cadenza` con il numero di parti; senza, tutto resta com'era. Con `voce.forza` (un numero fra 0 e 2, solo insieme a `voce.cadenza`) la stessa cadenza si fonde con quella forza al posto di quella scritta nelle parti: 0,8 è il mix fra la versione a 0,6 e quella a 1,0. Senza il campo vale la forza delle parti.

- **Dove sta.** Mai nel repository. Si prepara una volta sola, diviso in parti cifrate con la chiave pubblica della consegna (`video/adattamento.js prepara`), e K-Hub ne manda gettoni e impronte nella busta cifrata.
- **Come si usa.** Ogni lavoro che genera voce lo ritira dopo il riferimento (nei video lunghi il lavoro audio solo se deve rifare una frase), controlla ogni parte e il file intero, lo fonde nel modello (`video/cadenza.py`) e alla fine lo cancella.
- **Se il sito è fermo.** Il ritiro prova otto volte in circa sei minuti, con attese che crescono e sono diverse in ogni lavoro.
- **Se non va.** Nomi, forme o impronte diverse, o una parte che manca: la voce si ferma con il motivo. Se manca solo per rifare una frase, restano le prese di prima e il video va avanti. Non parte mai di nascosto quella senza adattamento.

**Come si addestra** (`cadenza.yml`, poche volte in tutto, senza nessun computer acceso a casa):

- **I dati.** Si preparano una volta sul PC con `node cadenza/parti.js prepara <chiave-pubblica.pem> <cartella nuova> <origini>`: controlla che ci sia tutto, divide in parti sotto i 20 MB, le cifra con la sola chiave pubblica e scrive `elenco.json` con le impronte. `controlla <cartella>` le verifica di nuovo. Le parti stanno nel Drive privato di K-Hub, mai qui.
- **Il calcolo.** Una sessione gratuita di Google Colab con una T4, accesa e spenta con le stesse regole della clip dell'avatar e nello stesso gruppo: mai due insieme. Prima si installa a versioni e impronte fisse (`cadenza/pacchetti.json`), poi si aprono i dati. Cinque giri di addestramento, un confronto fra i punti salvati e un esame con frasi mai viste.
- **Niente si perde.** A ogni giro e dopo ogni voce provata il lavoro fatto viene cifrato e portato via subito. Se Colab chiude, se la memoria sta per finire o se scade il tempo, torna in Drive lo stato e il lancio dopo riparte da lì, anche a metà del confronto o dell'esame. Con dati o misure diversi si ricomincia da zero, e una perdita che non è un numero ferma tutto con il motivo. Riprendendo un addestramento a metà riparte da zero solo la memoria dell'ottimizzatore: il risultato è molto simile a quello di un giro unico, non identico.
- **Che cosa torna.** Le parti `cadenza-N` pronte per i video, il file intero e le frasi da ascoltare, questi ultimi chiusi con un certificato la cui chiave non è né qui né in K-Hub. Quale versione usare lo decide l'ascolto. Se le frasi da ascoltare superano 40 MB ne tornano meno; le parti per i video tornano sempre.
- **Solo ascolto.** Con `ascolto: { voci: { nome: [forza, ss] } }` nei dati del lancio (da una a quattro voci) e le parti `cadenza-N` nella busta al posto del lavoro a metà, la sessione non addestra: rifà l'esame con quelle voci dalla cadenza già pronta, sulle stesse frasi e con gli stessi semi, e torna soltanto `ascolto.cms`. Serve per confrontare a orecchio due forze della stessa cadenza. Se la macchina cade non si riprende: si rilancia.
- **Che cosa si vede qui.** Solo il numero di giri e di voci provate e, se qualcosa si rompe, il tipo di errore con file e riga del programma: mai testi, misure o messaggi dei programmi.
- **La prova con i programmi veri.** A ogni modifica di `cadenza/`, `cadenza-vera.yml` fa girare la sessione senza scheda, con lo stesso Python, i pacchetti di Colab e quelli fissi, in tre lavori insieme: addestramento con una ripresa dopo una macchina persa e poi il solo ascolto di due voci; confronto, esame e consegna; riconoscitore del parlato. `node cadenza/prova-vera.js tutto` fa la catena intera, circa mezz'ora. La voce è di sintesi e i passi sono pochissimi. Non dice niente su memoria e tempi della scheda.
- **Kaggle non è collegato.** La sessione non dipende da Colab, ma il passaggio della chiave su Kaggle richiede un lancio diviso in più lavori, come in `avatar.yml`.

### Avatar

Una clip di 1-9 secondi in cui un volto dice una frase del video con la voce sintetica. Va solo nel cerchio dei video lunghi. La crea `avatar.yml`, il calcolo lo fa una sessione gratuita di Kaggle o di Google Colab.

**Giro.**

1. K-Hub lancia `video-lungo.yml` con `solo_voce: true`: le frasi finite restano, cifrate, nell'artefatto `frasi-pronte` (7 giorni).
2. K-Hub lancia `avatar.yml` con quel run, il numero della frase e un fotogramma. Ne nascono due versioni: i controlli scelgono la migliore o le bocciano, e la clip va nel Drive privato, cifrata.
3. K-Hub rilancia `video-lungo.yml` con `frasi_da` e `avatar`. Se una clip non arriva o non va bene, il video esce con la sola voce.

**Dove si calcola.** Lo decide la variabile `AVATAR_DOVE` dell'ambiente GitHub `avatar`. K-Hub non cambia: riceve lo stesso esito, con in più il campo `dove`.

| `AVATAR_DOVE` | Che cosa succede |
| --- | --- |
| `kaggle-poi-colab`, o vuota | Kaggle. Se rifiuta il lavoro, ha finito le ore o la coda supera 120 minuti, si passa a Colab |
| `colab` | Subito Colab |
| `kaggle` | Solo Kaggle, in coda fino a 5 ore. Vale anche quando manca `COLAB_TOKEN` |

- Prima di passare a Colab il lavoro si toglie da Kaggle e si verifica. Se non è certo, Colab non parte: mai due calcoli della stessa clip.
- Colab dà una T4 sola: le due versioni vanno una dopo l'altra, in 150 minuti al massimo. La seconda parte solo se ci sta, e la prima è già al sicuro.
- Un tentativo solo. Se Colab nega la scheda, la RAM non basta, c'è un saldo di unità di calcolo o un'altra macchina accesa, il lancio finisce con il motivo.
- Se Colab risponde 503 alla richiesta della scheda, l'esito è `occupata`: limite d'uso dell'account gratuito o posti finiti, non si sa quale. Nello stesso lancio non si richiede: richieste ravvicinate possono allungare il rifiuto. Si riprova a distanza di ore.
- La macchina si spegne sempre alla fine e si verifica. Se non è certo, `pulito` è `false`; `solo_pulizia` guarda solo Kaggle.

**Lancio di `avatar.yml`.** Un solo input `dati`, in JSON. L'elenco completo dei campi è in cima al workflow.

| Campo | Che cos'è |
| --- | --- |
| `id` | Uno per clip. Se è già riuscito non si rifà |
| `clip` | `AV` più 1-18 caratteri: è legato al file cifrato |
| `consegna` | Busta cifrata: dove mandare `avatar.ke1` e da dove prendere `aspetto` (e `voce`, se non c'è un run) |
| `voce` | `{ run, frase }`, frase da 1 |
| `solo_pulizia` | Da solo: toglie i resti di tutti i lanci, senza guardare le ore |
| `seme`, `tetto_ore` | Facoltativi: numero di partenza e ore massime a settimana (12) |

**Risposta.** Artefatto `avatar-<id>` con `esito.json`, di regola anche dopo un errore o un annullamento, e `foglietto.json` se la clip è stata consegnata. Con `bocciata` arriva lo stesso, cifrata, la versione meno lontana: si apre solo con l'id `<clip>-KO`, serve per guardarla e un montaggio non la prende come clip buona. `ore` è la durata della sessione su Kaggle, 0 se ha calcolato Colab.

**Se l'artefatto manca** a run finito (annullato in coda o due volte, macchina persa): K-Hub lo tratta come `annullato`, lancia `{ "solo_pulizia": true }`, aspetta il suo `ok` e solo allora può rilanciare, con una consegna nuova. Il video esce con la sola voce.

| `codice` | Significato | `riprova` |
| --- | --- | --- |
| `ok` | Clip consegnata, o pulizia finita | mai |
| `dati`, `configurazione`, `privato` | Da sistemare a mano | mai |
| `doppio` | Clip già fatta con questo id | mai |
| `quota` | Ore della settimana finite | dalla data `rinnovo_ore` |
| `ingresso`, `consegna` | File non arrivati | subito |
| `bocciata` | Nessuna versione passa i controlli | subito, con un altro `seme` e un altro `id` |
| `coda`, `chiave`, `calcolo`, `kaggle`, `colab`, `annullato`, `errore` | Kaggle, Colab, rete o imprevisti | domani |
| `occupata` | Colab non dà la scheda gratuita (503): niente è partito | domani, o più tardi a distanza di ore |

**Nel video.** `video-lungo.yml` accetta `avatar: { etichetta_ai: true, clip: [{ frase, id }] }`, con i file nella busta della consegna. Regole in `avatar/nel-video.js` e `avatar/limiti.json`:

- al massimo 5 clip per video, distribuite fra apertura, centro e chiusura, fino a 9 secondi, 512x512; se una non passa si toglie solo quella, ma se ne resta una sola si tolgono tutte;
- etichetta AI obbligatoria: serve `etichetta_ai`, e `scritta_ai` deve nominare il volto, per esempio "Volto e voce generati con AI". La scritta resta visibile per tutta la clip;
- la voce del video deve essere proprio quella della clip, e le labbra si ricontrollano nel video finito;
- il video non si ferma mai per l'avatar: se il montaggio con la clip non va, si rifà con la sola voce e il motivo resta nell'esito;
- mai al posto di una ripresa vera. Il divieto di mostrare una ripresa vera sulla voce ricreata resta in `lungo/veri.js`.

L'esito del video ha `avatar: { messi, motivi, etichetta_ai }`.

**Controlli.** `avatar/misura.py` con i limiti di `avatar/soglie.json`:

- Labbra (`avatar/labbra.py`): dalla voce si prevede la bocca e si cerca il ritardo in cui le due si somigliano. Se nessun ritardo spicca la clip è bocciata, e l'immagine non si sposta mai su una misura incerta.
- Il confronto si impara da riprese vere (`python avatar/labbra.py impara`) e sta solo nell'aspetto cifrato. Senza, il lancio si ferma prima del calcolo con `ingresso`; si aggiunge con `python avatar/pacchetto.py aggiungi`.
- Sorriso e sopracciglia si misurano come media su 0,6 secondi, non sul singolo fotogramma. Restano anche i picchi, solo per confronto.

**Riservatezza.**

- Fotogramma e voce arrivano su Kaggle cifrati, con una chiave nuova a ogni lancio. Kernel e dataset sono privati: lo si verifica prima di caricare e si cancellano alla fine, sempre.
- La chiave si chiude con un certificato che nasce nella memoria della sessione. Passa per una release temporanea di questo repository, tolta appena letta e comunque entro 15 minuti.
- Il certificato si legge solo dal log del nostro kernel, con l'accesso al conto e con la sigla di quel lancio. Chi scarica la release trova una busta che non può aprire.
- Il lavoro che scrive nel repository non ha segreti e non usa programmi di terzi.
- Su Colab vale la stessa cifratura, senza release: la chiave, chiusa per il certificato della sessione, si carica nella macchina. Nel log vanno solo frasi nostre.
- Durante il calcolo volto e voce sono in chiaro nella macchina di Kaggle o di Colab. Non si può evitare.

**Guardare una clip.** Una clip in Drive, buona o bocciata, si guarda dal PC di KORE77 senza montare un video. La clip non passa da GitHub: ci va solo la sua chiave cifrata, che `guarda-clip.yml` richiude per quel PC (`avatar/pc.pem`, fissa nel repository).

1. `node avatar/guarda.js chiedi <clip.ke1>` scrive il comando di lancio. Il file tiene il nome che ha in Drive.
2. A run finito si scarica l'artefatto `chiave-clip` (dura un giorno).
3. `node avatar/guarda.js apri <clip.ke1> <chiave.bin> <chiave privata del PC> <uscita.mp4>`.
4. Dopo averla guardata si cancellano il video in chiaro, `chiave.bin` e il run.

**Prova di Google Colab.** `prova-colab.yml`, solo a mano, misura memoria e tempi di una T4 gratuita di Colab. Usa la stessa sessione, una versione sola, su un volto disegnato e una voce di sintesi. Un tentativo solo: se Colab nega la scheda, o ci sono unità a pagamento o un'altra macchina accesa, si ferma. Senza il segreto `COLAB_TOKEN` resta spenta; lo crea `node avatar/colab-accesso.js <indirizzo google>`, che chiede a Google solo email e Colab e si ferma se i permessi sono di più.

**Segreti.** Ambiente GitHub `avatar`, limitato a `main`: `KAGGLE_TOKEN` e `COLAB_TOKEN`.

### Scatti nella voce dei video lunghi

Uno scatto è un colpo secco di pochi millesimi di secondo. La soglia che ferma il video è 30 dB e non cambia.

- **Alla scelta delle prese.** Con la voce di sempre ogni presa si misura già come nel mix finito, con un limite più severo (28 dB). Il nuovo metodo cerca prese entro 25 dB e ne accetta una fino a 28 solo se non ne trova di migliori. Se lo scatto sta nel punto in cui si tagliano i silenzi, a 40 ms dal bordo, due dissolvenze di pochi millesimi lo tolgono (`tutorial/bordi.py`). Altrimenti la frase si rifà.
- **Nel mix.** Se ne resta uno, prima si ricuce il bordo della presa, poi la frase entra nella riparazione con una presa nuova. Un tentativo per ciascuna strada: se non basta, il video si ferma con il motivo.
- **All'attacco delle frasi.** Un salto fra due campioni oltre 0,25 del fondo scala è un difetto solo se esce di 5 volte dal suono dei 5 millesimi vicini: il fruscio di una S forte passa, un clic vero no. Il difetto si ripara come gli altri scatti (`tutorial/controllo_mix.py`).
- **Che cosa cambia nei video che già passavano.** Se tutte le prese stanno entro 28 dB, prese e mix restano identici. Una presa fra 28 e 30 dB, che prima usciva così, ora viene ricucita o rifatta.
- **Se il video si ferma lo stesso.** Il motivo dice quale frase va rifatta dalla voce.

## Cartelle e file principali

**`video/`: reel e storie**

- Montaggio: `hf-reel.js` (principale), `storia.js` (riserva con ffmpeg), `scene/` (le animazioni: flussi, confronti, tabelle, codice, messaggi e altre), `racconto/` (reel con un filo narrativo).
- Video del sito: `sito-ripresa.js`, `sito-montaggio.js`, `hf-sito.js`.
- Audio: `musica/`, `suono.js`, `rifinitura.js` (effetti e volume uniforme).
- File finito: `controllo-reel.js` misura il video così come esce e scrive `controllo.json`, con le soglie in `controllo-reel.limiti.json`.
- Dati e consegna: `prepara.js`, `consegna.js`.
- Prove: i file `prova-*.js`.

**`lungo/`: video lunghi**

- Dati e immagine: `prepara.js`, `montaggio.js`, `palco.js`.
- Riprese sopra le schede: `sopra.js`, `riprese.js`, `provini.js`. I provini danno anche quanto la clip è ferma (`palco`), con la stessa misura del montaggio. Il montaggio porta le riprese alla stessa luce e toglie la dominante di colore, misurata sui grigi della clip, senza toccare i neri.
- Con almeno sei schermate del caso raccontato (`regia.schermi`) una scheda può durare 12 secondi e basta una ripresa vera; senza, valgono 10 secondi e cinque riprese.
- Schede e schermate: `schede.js` e `schermi.js`. Una scheda non esce mai vuota o con una riga a metà: a ogni punto in cui una ripresa la copre si controlla l'ultimo fotogramma visibile, e se qualcosa manca il montaggio si ferma con il motivo. `scene/mercati.js` è la scena dei prezzi per mercato (prezzo base, regola, prezzo finale) solo per i video lunghi. Con la regia il cartello del capitolo dura 1,8 secondi e la chiusura due secondi in più, senza cambiare i tempi della voce.
- Scene animate in 3D: `scene-3d/` (i video) e `scene-3d.json` (elenco chiuso con durata e impronta sha256). Il montaggio usa solo le scene di questo elenco e si ferma se un file non ha la sua impronta. Contano fra le immagini che non sono schede, non fra le cinque riprese vere obbligatorie. Le scene sono 22: al massimo nove per video e, fra due, almeno un pezzo di un altro tipo (la sola scheda non basta).
- Fine di una scheda: se la scheda si è già vista a metà, negli ultimi 2,1 secondi della sua scena torna intera. La ripresa che la copriva si accorcia o cade; il taglio si annulla se romperebbe un'altra regola. Le scene 3D non si tagliano e non si spostano.
- `controllo*.js`, `scene-finite.js` (controlli), `privata.sh` (consegna privata).

**`avatar/`: una frase con il volto**

- `ponte.js` (Kaggle), `sessione.py` (il calcolo), `chiave.js` (passaggio della chiave), `ingresso.js` e `consegna.js` (file cifrati), `misura.py`, `labbra.py` e `soglie.json` (controlli), `pacchetti.json` (programmi della sessione a impronta fissa, rifatto da `pacchetti.py`), `nel-video.js` (montaggio), `esiti.js` (codici per K-Hub).
- `colab-accesso.js` (accesso ristretto, dal PC), `colab-gettone.js` (controllo dei permessi), `colab-prova.js`, `colab-misura.py` e `colab-lavoro.py` (prova di Google Colab).
- Prove: `prova.js` e `prova-montaggio.js`, con volto, rete e Kaggle finti (`finto/`).

**`cadenza/`: addestramento della cadenza**

- `parti.js` (dati cifrati, dal PC), `addestra.js` (il lancio), `sessione.py` (il calcolo), `limiti.json` (tempi, memoria e misure), `pacchetti.py` e `pacchetti.json` (versioni fisse).
- Prove: `prova.js`, con Drive, rete e Colab finti e la sessione vera senza modelli (`finto/`).

**`tutorial/`: audio dei video lunghi**

- Voce, mix con la musica, riparazione delle frasi venute male e misure sul suono (script Python e shell). Una frase capita male solo con la musica sotto si rilegge altre due volte prima di essere bocciata, con la stessa soglia.

## Workflow

| File | Che cosa fa |
| --- | --- |
| `video.yml` | Reel, storia, varianti e video del sito |
| `video-lungo.yml` | Video lunghi: voce, mix, montaggio, misura e consegna. Su push e PR collauda un esempio, in sei parti insieme |
| `avatar.yml` | Una frase con il volto, calcolata su Kaggle o su Colab. Su push e PR solo le prove |
| `cadenza.yml` | Addestra la cadenza della voce su Colab, con ripresa. Su push e PR solo le prove |
| `guarda-clip.yml` | A mano: riapre per il PC la chiave di una clip dell'avatar già in Drive |
| `prova-colab.yml` | A mano: misura se Google Colab gratuito può fare da riserva a Kaggle |
| `prove-scene.yml` | Prova scene e montaggio dei reel a ogni modifica |
| `taratura.yml` | Affina la pronuncia delle parole difficili, con la stessa voce che poi le dice nei video (il metodo nuovo se i dati hanno `metodo: 5`) |
| `consegna-prova.yml` | Collauda la consegna privata con file finti |
| `cifra-musica.yml` | Aggiunge nuove musiche, già cifrate |
| `guardiano.yml` | Ogni 30 minuti annulla i lavori bloccati |
| `battito-khub.yml` | Ogni 3 ore verifica che K-Hub sia vivo |
| `dependabot-auto.yml` | Unisce gli aggiornamenti minori delle azioni, solo con il collaudo verde |

Le azioni di terzi sono fissate a una versione precisa e Dependabot propone gli aggiornamenti ogni settimana.

## Controlli di qualità

**Fermano il video**, o la parte che non va:

- dati non validi o immagini mancanti;
- nei video lunghi: frasi non comprensibili, difetti nel mix audio, scene vuote, tratti fermi, tracce, durata o buchi nel file finito;
- nei reel con voce: se la voce non supera le misure, resta la versione con la sola musica e K-Hub riceve il motivo.

**Avvisano senza fermare:**

- tratti fermi o vuoti nei reel;
- nel file finito di reel e storie (`video/controllo-reel.js`, prima fase: solo avvisi): formato, volume e picco vero, tratti neri, silenzi, immagine ferma. Sfocatura e blocchi di compressione si registrano soltanto, senza soglia. Le soglie e il loro perché stanno in `video/controllo-reel.limiti.json` e vanno ancora tarate sui reel approvati. Il bersaglio del volume è un parametro (`--lufs`, di serie -14). Dal 2 gennaio 2027 anche il reel di TikTok con il suono nostro punta a -14 LUFS come gli altri canali (prima -18). `video/suono.js` sceglie il suono come prima e poi prova il volume a -14, -15, -16 e -17: tiene il più alto che, dopo la codifica, resta nei limiti approvati di dinamica, picco e toni, altrimenti lascia -18. Il volume tenuto è in `reel-tt-suono.json` (`volume`) e il controllo accetta quel file fra -19 e -13, con l'avviso `scala` sotto -15. Lo script non cambia il video ed esce sempre con 0, salvo `--blocca`;
- alcune regole sulla scaletta e sull'immagine dei video lunghi, ancora in osservazione;
- attacco degli effetti sonori fuori tempo.

K-Hub guarda inoltre i fotogrammi di verifica prima di usare un video.

## Provare in locale

Queste prove non chiedono pacchetti npm. Servono Node (i workflow usano la versione 22), ffmpeg e una shell bash (su Windows va bene Git Bash):

```bash
node video/prepara.js --prova
node video/prova-artefatti.js
node video/prova-ambiente.js
node video/scritta.js --prova
node video/prova-movimento.js
node video/prova-controllo-reel.js   # circa un minuto: monta con ffmpeg piccoli video finti, uno buono e uno per difetto
node video/prova-eventi.js
node video/consegna.js --prova
node lungo/controllo.js --prova
node lungo/pezzi.js --prova
node lungo/prova-artefatti.js
node lungo/prova-voce5.js
node video/adattamento.js --prova
python video/cadenza.py --prova
node avatar/prova.js             # alcuni minuti
node avatar/prova-colab.js
node avatar/guarda.js --prova
node cadenza/prova.js            # alcuni minuti, serve numpy
```

Le prove che disegnano o montano davvero chiedono anche:

- `hyperframes@0.10.33` e `gsap@3.15.0`, con `NODE_PATH` sulla loro cartella `node_modules`;
- Chrome o Chromium, indicato in `HYPERFRAMES_BROWSER_PATH`;
- per l'audio, Python 3.11 e le librerie indicate nei workflow.

```bash
node video/prova-anello.js     # l'ultimo fotogramma di ogni scena è uguale al primo
node video/prova-misura.js     # le scritte dei reel restano leggibili
node video/prova-feed.js       # niente di leggibile fuori dal ritaglio 4:5 del feed
node video/prova-sito.js       # reel del sito e sua riserva: testi e pulsanti nella zona del feed
```

Le musiche in locale restano cifrate. I passi esatti e le versioni fanno fede nei workflow.

## Conservazione dei file

Il repository è pubblico, quindi gli artefatti durano poco.

- Video, audio, dati di lavoro e consegne: **1 giorno**. K-Hub li scarica e poi li cancella.
- Frasi finite per l'avatar e per un secondo montaggio, cifrate e solo se richieste: **7 giorni**. Ricordo delle clip riuscite, solo l'esito: **14 giorni**.
- Rapporti sui controlli non superati (solo motivi, numeri e testi tecnici) e fogli delle prove: **3 giorni**.

## Fonti e licenze

- **HyperFrames**: licenza Apache 2.0.
- **Musiche e clip**: [Pixabay](https://pixabay.com/service/license-summary/). La licenza non permette di ridistribuire i file da soli. Per questo le musiche nel repository sono **cifrate** e si aprono solo durante il montaggio. Autore e pagina di ogni traccia sono nel file `.json` accanto. Le clip non sono nel repository: si scaricano al momento.
- **Riprese dei video lunghi**: arrivano da Pixabay e, se acceso in K-Hub, da [Coverr](https://coverr.co). Da Coverr solo da `storage.coverr.co` e `cdn.coverr.co`, con gli indirizzi firmati cifrati nei dati del lancio e aperti in memoria da `lungo/coverr.js`, mai nei log o negli artefatti. Il credito è nella descrizione del video.
- **Scene 3D** in `lungo/scene-3d/`: fatte da KORE77 con Blender, geometria nostra e nessuna risorsa di terzi oltre al carattere Montserrat (SIL OFL 1.1). Prezzi, giacenze, date, prodotti e nomi dei paesi sono di esempio.
- **Avatar**: InfiniteTalk, Wan 2.1, lightx2v e SFace (Apache 2.0), wav2vec2 e YuNet (MIT), MediaPipe (Apache 2.0), ComfyUI (GPL-3.0, usato nella sessione e non distribuito).
- **Font** Montserrat, Inter e JetBrains Mono: licenze in `video/font/`.
- **Foto di terzi**: valgono le loro licenze, elencate in [`video/foto/FONTI.md`](video/foto/FONTI.md).

---

© KORE77 S.R.L. Codice per uso interno, pubblicato per trasparenza.
