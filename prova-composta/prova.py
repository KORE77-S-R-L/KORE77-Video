"""Prova temporanea della voce 4 frase per frase (28/12): lo stesso giro di un reel (Voce4.genera, due pezzi), poi il cambio di un pezzo. Nel log solo numeri."""
import json, os, shutil, subprocess, sys, time
sys.path.insert(0, 'video'); import numpy as np, torch, librosa, voce as V, voce4 as V4
from faster_whisper import WhisperModel
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
GIRO = open('prova-composta/GIRO').read().strip(); T = json.load(open('prova-composta/testi.json', encoding='utf-8'))[GIRO]; D, O = '/tmp/voce4', '/tmp/r/gen'; [os.makedirs(d, exist_ok=True) for d in (D, O, '/tmp/fin')]
ff = lambda *a: subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', *a], check=True)
ff('-i', '/tmp/mat/w1w.wav', '-c:a', 'flac', D + '/rif.flac'); ff('-i', '/tmp/mat/tenuto.ogg', '-ar', '48000', '-ac', '1', '/tmp/ten48.flac'); V.SIM['f'] = V.prepara_somiglianza('/tmp/ten48.flac'); assert V.SIM['f']
json.dump([1.0] * 192, open(D + '/centro.json', 'w')); v = V4.Voce4(V, D + '/rif.flac', D + '/centro.json'); U = np.mean([v._emb(librosa.load(f'/tmp/mat/{q}.ogg', sr=16000, mono=True)[0]) for q in ('u1', 'u2', 'u3')], axis=0); v.U = U / np.linalg.norm(U)
V4.prova(V); V.AVVIO[0] = T0 = time.monotonic(); torch.set_num_threads(os.cpu_count()); torch.manual_seed(281200 + int(GIRO)); m = V4.carica(ChatterboxMultilingualTTS); wm = WhisperModel('medium', device='cpu', compute_type='int8'); esito = {'giro': GIRO, 'macchina': open('/proc/cpuinfo').read().split('model name')[1].split('\n')[0][3:]}
print('macchina', esito['macchina'], flush=True)
try: v.genera(m, wm, T, 'reel'); esito['reel'] = 'ok'
except V.Paracadute as e: esito['reel'] = str(e)
esito['minuti'] = round((time.monotonic() - T0) / 60, 1); P = v.tenute['reel']; num = lambda r: {k: x for k, x in r.items() if k not in ('tagliate', 'g', 'file')}
print('REEL', esito['reel'], esito['minuti'], 'minuti', flush=True)
for i, p in enumerate(P['prese']):
    b = [r for r in p if not r['ko']]; print(f'ESITO pezzo {i + 1}: valide {len(b)}, intere {sum("prese" not in r for r in b)}, composte {sum("prese" in r for r in b)}, su {sum("prese" not in r for r in p)} prese e {sum("prese" in r for r in p)} composte', flush=True)
if esito['reel'] == 'ok':
    a = time.monotonic()
    try: v.genera(m, wm, T, 'reel', solo=0); esito['cambio'] = 'ok'
    except V.Paracadute as e: esito['cambio'] = str(e)
    print('CAMBIO del pezzo 1', esito['cambio'], f'{(time.monotonic() - a) / 60:.1f} minuti', flush=True)
esito['pezzi'] = []
for i, p in enumerate(P['prese']):
    for k, r in enumerate(p):
        if r.get('g'): shutil.copyfile(r['g'], f'{O}/grezza-p{i + 1}-{k + 1}.wav')
        if not r['ko']: r['audio'] = f'valida-p{i + 1}-{k + 1}.wav'; shutil.copyfile(r['file'][0][:-6] + '.wav', f'{O}/{r["audio"]}')
    esito['pezzi'].append([dict(num(r), frasi_giuste=[{k: c[k] for k in ('i', 's', 't', 'vera', 'scatto')} for c in r.get('tagliate', ())]) for r in p])
json.dump(esito, open('/tmp/fin/esito.json', 'w'), default=lambda x: float(x) if hasattr(x, 'dtype') else str(x))
