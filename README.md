# KORE77-Video

Motore dei video social di [KORE77](https://www.kore77.com): reel (26 s) e storie (13 s) di Instagram e Facebook, 1080x1920, dai caroselli degli articoli di Insights.

- `video/hf-reel.js`: monta reel e storie con [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache 2.0): pagine HTML animate con GSAP e rese fotogramma per fotogramma. Le foto restano intere attorno al soggetto, lo spazio che resta lo riempie la stessa foto sfocata, con un avvicinamento lento del 4%.
- `video/storia.js`: montaggio di riserva con ffmpeg.
- `video/sito-ripresa.js` e `video/sito-montaggio.js`: video che mostrano le pagine di kore77.com (Playwright).
- `video/taglio.js`: taglio veloce fra i punti del reel, solo se i dati hanno `mostra.passaggio: "corsa"`.
- `video/movimento.js`: avvisi per tratti fermi o vuoti in `regia.json` (campo `movimento`), non ferma mai il montaggio.
- `video/scritta.js` (reel) e `lungo/scritta.js` (video lunghi): scritta della voce clonata, solo se i dati hanno `scritta_ai` (testo da 3 a 60 caratteri su una riga, es. `Voce generata con AI`).
- `video/voce5.py` e `video/riferimento.py`: voce nuova dei reel, spenta: parte solo con `voce.metodo: 5` nei dati e il riferimento nei segreti `VOCE5_CHIAVE` e `VOCE5_RIF_1..8` dell'ambiente GitHub `voce-5`, limitato al ramo main (il lavoro lo usa solo con il metodo 5; senza, reel solo musica con il motivo in `voce.json`). Una s sonora, un ritmo fuori misura o una coda sporca non escono mai: solo musica e motivo. Prove: `python video/voce.py --prova 5` (senza il 5 non girano). Senza il campo la voce resta quella di prima.
- `video/prepara.js`: controlla i dati ricevuti (solo testi brevi e immagini di kore77.com) e scarica foto e loghi.

I video partono da K-Hub, lo strumento interno di KORE77, con `repository_dispatch`; il risultato resta come artefatto per 3 giorni.

Le musiche sono tracce di [Pixabay](https://pixabay.com/service/license-summary/) (autori e pagine nei file `.json`): la licenza non ammette la ridistribuzione dei file da soli, quindi qui sono cifrate e si aprono solo nel workflow.

© KORE77 S.R.L. Codice per uso interno, pubblicato per trasparenza.
