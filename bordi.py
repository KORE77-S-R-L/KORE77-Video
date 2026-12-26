"""Bordi delle prese, prima e dopo sulle STESSE prese grezze (temporanea, 26/12). Prima = 0d0a24f, dopo = con riporta(). Solo numeri nel log, nessun artefatto."""
import json, os, re, subprocess, sys, time, collections
sys.path[:0] = ['video', '.']; import voce as N, voce_prima as O, numpy as np, soundfile as sf, torch, torchaudio as ta
from scipy.signal import butter, sosfiltfilt
from faster_whisper import WhisperModel
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
REEL = ['Chi aggiorna i prezzi quando il fornitore cambia listino?', 'Un ordine bloccato si nota, una novità spostata a gennaio no.', 'Il vostro team propone o esegue?', 'A progetto finito resta la fiducia.']
LUNGO = ['Quando il magazzino cambia sistema, gli ordini devono continuare a partire come prima.', 'Su cento ordini, dodici tornano indietro, e tre non li controlla nessuno.',
         'Partiamo da un caso semplice: lo stesso prodotto ha due prezzi, uno nel sito e uno in negozio.', 'Prima si decide chi comanda il dato, poi si scrive il codice.']
subprocess.run(['cp', '/tmp/tenuto.flac', '/tmp/ten-copia.flac'], check=True); SN = N.prepara_somiglianza()
if not os.path.exists('/tmp/tenuto.flac'): os.rename('/tmp/ten-copia.flac', '/tmp/tenuto.flac')
SO = O.prepara_somiglianza(); [os.remove(f) for f in ('/tmp/tenuto.flac', '/tmp/ten-copia.flac') if os.path.exists(f)]; assert SN and SO
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/rif.flac', '-af', N.PULIZIA, '/tmp/rif.wav'], check=True)
conta = []; vera = N.riporta
def spia(y, sr, canali=1):
    z = vera(y, sr, canali); k = int(.04 * sr); caso = 'intatta' if len(z) == len(y) else 'a 40 ms' if z == y[:k - 1] + y[k + 1:] else 'poco silenzio'
    resta = len(vera(z, sr, canali)) != len(z) or (len(z) > k and z[k - 2] == z[k]); conta.append((caso, resta)); return z
N.riporta = spia
sos = butter(4, 6000, 'high', fs=48000, output='sos')
def impulso(f, capo):
    x = sf.read(f)[0]; y = np.abs(sosfiltfilt(sos, x)); y = y if capo == 'testa' else y[::-1]; c = 1920; p = y[c - 48:c + 48].max(); v = np.sqrt((np.concatenate([y[c - 480:c - 72], y[c + 72:c + 480]]) ** 2).mean()); return float(20 * np.log10((p + 1e-7) / (v + 1e-7)))
def livelli(f):
    e = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-i', f, '-af', 'apad=whole_dur=4,ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('Summary:')[-1]
    return float(re.search(r'I:\s*(-?[\d.]+)', e)[1]), float(re.search(r'Peak:\s*(-?[\d.]+)', e)[1])
m = ChatterboxMultilingualTTS.from_pretrained(device='cpu'); wm = WhisperModel('medium', device='cpu', compute_type='int8'); R = []
leggi = lambda f: ' '.join(s.text for s in wm.transcribe(f, language='it', beam_size=5)[0])
for tipo, F in (('reel', REEL), ('lungo', LUNGO)):
    for j, t in enumerate(F):
        for k in range(3):
            torch.manual_seed(1000 + 10 * j + k); w = m.generate(N.pron(t), language_id='it', audio_prompt_path='/tmp/rif.wav', exaggeration=0.55, cfg_weight=0.4, temperature=0.6)
            if N.presa_vuota(w, m.sr): continue
            ta.save('/tmp/g.wav', w, m.sr); a = time.time(); O.rifinisci('/tmp/g.wav', '/tmp/p.wav'); b = time.time(); n0 = len(conta); N.rifinisci('/tmp/g.wav', '/tmp/d.wav'); c = time.time(); r = dict(tipo=tipo, tp=b - a, td=c - b, casi=conta[n0:])
            for q, f, S, V in (('p', '/tmp/p.wav', SO, O), ('d', '/tmp/d.wav', SN, N)):
                L, P = livelli(f); fi = V.scatto_fine(f); r[q] = dict(n=sf.info(f).frames, lu=L, picco=P, testa=impulso(f, 'testa'), coda=impulso(f, 'coda'), scatto=float(V.scatto(f)[0]), fine=float(fi[0]) if fi else 0., voto=float(V.voto(t, leggi(f))), sim=float(S(f)))
            R.append(r); p, d = r['p'], r['d']
            print('PRESA', tipo, j + 1, k + 1, [z for z, _ in r['casi']], 'resta' if any(z for _, z in r['casi']) else '', f"ms {(d['n'] - p['n']) / 48:+.3f} | LU {d['lu'] - p['lu']:+.2f} picco {d['picco'] - p['picco']:+.2f} | testa {p['testa']:.1f}>{d['testa']:.1f} coda {p['coda']:.1f}>{d['coda']:.1f} | scatto {p['scatto']:.1f}>{d['scatto']:.1f} fine {p['fine']:.1f}>{d['fine']:.1f} | voto {p['voto']:.2f}>{d['voto']:.2f} | sim {p['sim']:.3f}>{d['sim']:.3f}", flush=True)
for tipo in ('reel', 'lungo'):
    Q = [r for r in R if r['tipo'] == tipo]; D = lambda k: np.array([r['d'][k] - r['p'][k] for r in Q]); T = lambda q, k: sum(r[q][k] > 20 for r in Q); C = collections.Counter(z for r in Q for z, _ in r['casi']); s = lambda k: f'{D(k).min():+.3f}..{D(k).max():+.3f} (media {D(k).mean():+.3f})'
    print(f"ESITO {tipo}: prese {len(Q)}, tagli {dict(C)}, difetto rimasto {sum(z for r in Q for _, z in r['casi'])} | campioni a 48 kHz {s('n')} | LU {s('lu')} | picco dB {s('picco')} | impulsi oltre 20 dB: testa {T('p', 'testa')}>{T('d', 'testa')}, coda {T('p', 'coda')}>{T('d', 'coda')}, massimi {max(max(r['p']['testa'], r['p']['coda']) for r in Q):.1f}>{max(max(r['d']['testa'], r['d']['coda']) for r in Q):.1f} | scatto {s('scatto')}, oltre soglia {sum(r['p']['scatto'] >= N.SCATTO_MAX for r in Q)}>{sum(r['d']['scatto'] >= N.SCATTO_MAX for r in Q)} | fine {s('fine')} | voto {s('voto')}, sotto 0,9: {sum(r['p']['voto'] < .9 for r in Q)}>{sum(r['d']['voto'] < .9 for r in Q)}, scese sotto {sum(r['p']['voto'] >= .9 > r['d']['voto'] for r in Q)} | somiglianza {s('sim')}, sopra il minimo {sum(r['p']['sim'] >= N.SOMIGLIANZA_MIN for r in Q)}>{sum(r['d']['sim'] >= N.SOMIGLIANZA_MIN for r in Q)} | secondi per presa {np.mean([r['tp'] for r in Q]):.2f}>{np.mean([r['td'] for r in Q]):.2f}", flush=True)
