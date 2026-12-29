"""
Voce generica per provare la voce nuova nei video lunghi senza la voce di Dino (.github/workflows/prova-voce5-lunghi.yml): la voce di serie di
Chatterbox (conds.pt, licenza MIT, stessa revisione di voce5.py) legge frasi qualunque. Scrive USCITA/rif.flac (il riferimento, 8-12 s) e
USCITA/tenuto.flac (altre frasi, per la somiglianza): gli stessi due file che in produzione vengono dai segreti.
  python tutorial/voce_generica.py USCITA
"""
import os, subprocess, sys
sys.path.insert(0, 'video')
import voce as V

FRASI = ['Ogni mattina il magazzino apre alle otto e i primi pacchi partono subito.', 'Il corriere arriva verso le dieci, quando tutto è pronto.', 'Chi ordina prima di pranzo riceve la merce il giorno dopo.',
         'Un cliente chiama per cambiare la taglia di una giacca.', 'La richiesta passa dal negozio e torna in ufficio.', 'Qualcuno controlla la scheda del prodotto e la corregge.', 'Alla fine della settimana si contano i pezzi rimasti.',
         'Il listino cambia due volte durante la stagione.', 'Le fotografie nuove arrivano dallo studio di Milano.', 'Un ordine grande va diviso fra tre magazzini diversi.', 'La fattura parte quando il pacco lascia il deposito.',
         'I prezzi restano fermi fino alla fine del mese.', 'Per ogni articolo servono un titolo e una descrizione.', 'Il responsabile guarda i numeri ogni lunedì mattina.', 'Un errore piccolo può bloccare tutta la consegna.']


# La voce di serie parla piu in fretta e piu brillante di Dino (29/12: 8 sillabe al secondo e scatti di 24-32 dB; la sua clonata 17-21):
# il riferimento finto si rallenta e si scurisce, cosi le prese stanno nelle misure di produzione senza toccarne una.
FILTRO = 'atempo=0.84,treble=g=-6:f=5000'


def main(uscita):
    import numpy as np, soundfile as sf, torch, voce5
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from huggingface_hub import hf_hub_download
    os.makedirs(uscita, exist_ok=True); hf_hub_download(voce5.CHATTERBOX[0], 'conds.pt', revision=voce5.CHATTERBOX[1])
    g = voce5.Voce5(V, __file__); m = g.carica(ChatterboxMultilingualTTS); g.pronto = True; g.seme = 7   # pronto: nessun riferimento, resta la voce di serie
    P = []
    for f in FRASI:
        for _ in range(4):
            w = g.grezza(m, V.pron(f)).squeeze().numpy()
            if len(w) > m.sr: break
        P.append(voce5.finisci(w[:len(w) - int(.04 * m.sr)].astype(np.float64), m.sr))
    zitto = lambda s: np.zeros(int(s * m.sr)); unisci = lambda x, s: np.concatenate([p for y in x for p in (y, zitto(s))])
    for nome, x in (('rif', unisci(P[:3], .25)), ('tenuto', unisci(P[3:], 1.0))):
        sf.write('/tmp/gen.wav', x / abs(x).max() * .6, m.sr); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/gen.wav', '-af', FILTRO, '-ar', str(m.sr), os.path.join(uscita, nome + '.flac')], check=True); print(f'voce generica: {nome} {len(x) / m.sr:.1f} s', flush=True)


if __name__ == '__main__': main(sys.argv[1])
