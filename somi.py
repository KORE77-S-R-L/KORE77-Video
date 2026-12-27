"""Somiglianza alle registrazioni vere con la STESSA funzione della produzione (voce.py prepara_somiglianza), sul campione ricomposto. Nel log solo numeri."""
import glob, json, os, subprocess, sys
sys.path.insert(0, 'video'); import voce as V
c = lambda a, b: subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', a, '-ar', '48000', '-ac', '1', b], check=True)
c('/tmp/mat/tenuto.ogg', '/tmp/ten48.flac'); f = V.prepara_somiglianza('/tmp/ten48.flac'); assert f; R = {}
for w in sorted(glob.glob('/tmp/mat/old_*.ogg') + glob.glob('/tmp/mat/v?_?.ogg') + glob.glob('/tmp/mat/w1.ogg')):
    c(w, '/tmp/y.wav'); V.rifinisci('/tmp/y.wav', '/tmp/yr.wav'); R[os.path.basename(w)[:-4]] = [f('/tmp/y.wav'), f('/tmp/yr.wav')]
for w in sorted(glob.glob('/tmp/r/gen/*.wav')): R[os.path.basename(w)[:-4]] = [f(w)]
json.dump(R, open('/tmp/fin/somi.json', 'w')); print('SOMI', len(R), flush=True)
