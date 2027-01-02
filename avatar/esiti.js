/** Codici di esito di avatar.yml: gli unici che K-Hub può ricevere. riprova: quando ha senso un nuovo lancio (mai, subito, domani, rinnovo). */
'use strict';
const ESITI = {
  ok: { riprova: 'mai', motivo: 'Clip pronta e consegnata.' },
  dati: { riprova: 'mai', motivo: 'I dati del lancio non sono validi.' },
  doppio: { riprova: 'mai', motivo: 'Questa clip è già stata consegnata da un altro lancio.' },
  configurazione: { riprova: 'mai', motivo: 'Manca il segreto di Kaggle o Kaggle non lo accetta.' },
  ingresso: { riprova: 'subito', motivo: 'La voce o il fotogramma non sono arrivati o non si aprono.' },
  quota: { riprova: 'rinnovo', motivo: 'Le ore gratuite di questa settimana non bastano.' },
  privato: { riprova: 'mai', motivo: 'Kaggle non ha confermato che i file sono privati: non è partito niente.' },
  kaggle: { riprova: 'domani', motivo: 'Kaggle non risponde o ha rifiutato il lavoro.' },
  coda: { riprova: 'domani', motivo: 'La coda di Kaggle è troppo lunga.' },
  chiave: { riprova: 'domani', motivo: 'La sessione non ha ricevuto la chiave.' },
  calcolo: { riprova: 'domani', motivo: 'Il calcolo su Kaggle non è riuscito o ha superato il tempo.' },
  colab: { riprova: 'domani', motivo: 'Colab non ha fatto il calcolo.' },
  occupata: { riprova: 'domani', motivo: 'Colab non dà la scheda gratuita in questo momento: non è partito niente.' },
  bocciata: { riprova: 'subito', motivo: 'Nessuna versione supera i controlli.' },
  consegna: { riprova: 'subito', motivo: 'La clip è buona ma non è arrivata nel Drive privato.' },
  annullato: { riprova: 'domani', motivo: 'Il lancio è stato annullato.' },
  errore: { riprova: 'domani', motivo: 'Errore imprevisto.' }
};
/** Errore atteso: codice della tabella e, se serve, un dettaglio senza dati riservati. Con solo vale il dettaglio e basta. */
class Fermo extends Error { constructor(codice, dettaglio, solo) { super(solo ? dettaglio : ESITI[codice].motivo + (dettaglio ? ' ' + dettaglio : '')); this.codice = codice; } }
module.exports = { ESITI, Fermo };
