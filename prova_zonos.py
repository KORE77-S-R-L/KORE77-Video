"""Prova temporanea (27/12): ZONOS3-Mini con il programma ufficiale contro il motore della voce 4, voce PUBBLICA Lorenzo (Apache 2.0).
Nessuna voce di Dino. prova_zonos.py genera zonos|chatterbox; prova_zonos.py misura zonos|chatterbox. Nel log solo numeri."""
import glob, json, os, re, subprocess, sys, time
sys.path.insert(0, 'prova')
T = ["Intanto una taglia esaurita sembra ancora disponibile, e c'è chi la ordina.",
     "Poi fatevi spiegare se la pagina chiede quei dati ogni volta, o li trova già pronti.",
     "Per le risposte basta una tabella di tre righe.",
     "La pagina si è aperta subito, ma l'ordine va annullato.",
     "No, il problema non era il sito: era il listino, aggiornato a mano."]
R, Z, O = '/tmp/lor/Lorenzo_it_M_1', '/tmp/z3/servers/ggml', '/tmp/prese'
cosa, M = sys.argv[1:3]; os.makedirs(O, exist_ok=True)

if cosa == 'genera' and M == 'zonos':
    COD = ['--reference-codes', R + '.codes.npy', '--zac', 'gguf/zac.gguf']
    for nome, a, n in [('impronta', ['--speaker-embedding', R + '.embedding.npy', '--zac', 'gguf/zac-keep2.gguf'], 6), ('riferimento', COD, 6), ('guidata', COD + ['--cfg-scale', '1.5'], 4)]:
        t0 = time.time(); k = 0
        for p in range(n):
            for j, t in enumerate(T):
                if time.time() - t0 > 7 * 60: break
                r = subprocess.run(['./build/zonos3-cli', 'gguf/backbone-ptq.gguf', '--tts', t, f'{O}/{nome}-{j + 1}-{p + 1}.wav', *a, '--seed', str(1000 * j + p)], cwd=Z, capture_output=True, text=True, timeout=300)
                if r.returncode: print(nome, j + 1, p + 1, 'errore', r.returncode, (r.stderr or r.stdout).strip()[-200:], flush=True)
                else: k += 1
        print(nome, k, 'prese,', round((time.time() - t0) / max(k, 1), 1), 's a presa', flush=True)
elif cosa == 'genera':
    import torch, torchaudio
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS as C
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', R + '.mp3', '-t', '10.1', '-ac', '1', '-ar', '48000', '/tmp/rif.wav'], check=True)
    torch.set_num_threads(os.cpu_count()); m = C.from_pretrained(device='cpu'); t0 = time.time(); k = 0
    for p in range(6):
        for j, t in enumerate(T):
            if time.time() - t0 > 22 * 60: break
            torch.manual_seed(1000 * j + p)
            w = m.generate(t, language_id='it', audio_prompt_path='/tmp/rif.wav', exaggeration=.55, cfg_weight=.4, temperature=.6)
            torchaudio.save(f'{O}/ricetta4-{j + 1}-{p + 1}.wav', w, m.sr); k += 1
    print('ricetta4', k, 'prese,', round((time.time() - t0) / max(k, 1), 1), 's a presa', flush=True)
else:
    import numpy as np, torch, librosa, voce as V, voce4 as V4
    from faster_whisper import WhisperModel
    from speechbrain.inference.speaker import EncoderClassifier
    ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
    u = lambda a: a / np.linalg.norm(a)
    w16 = lambda f: librosa.load(f, sr=16000, mono=True)[0]
    emb = lambda x: u(ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy())
    ref = w16(R + '.mp3'); E = emb(ref); W = {n: WhisperModel(n, device='cpu', compute_type='int8') for n in ('medium', 'large-v3')}

    def leggi(n, f):
        s, _ = W[n].transcribe(f, language='it', beam_size=5, word_timestamps=True)
        w = [(x.word.strip(), x.start, x.end) for z in s for x in z.words]
        return ' '.join(x[0] for x in w), w

    w0 = leggi('medium', R + '.mp3')[1]; print('VERO Lorenzo: ritmo', V4.ritmo(w0), 'enfasi', V4.enfasi(ref, w0), flush=True)
    righe = []; t0 = time.time(); g = '/tmp/m.wav'
    for f in sorted(glob.glob(O + '/*.wav'), key=lambda f: (f.rsplit('-', 1)[1], f)):
        if time.time() - t0 > 21 * 60: print('tempo finito', flush=True); break
        nome, j, p = re.match(r'.*/(\w+)-(\d)-(\d)\.wav', f).groups(); t = T[int(j) - 1]
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', 'highpass=f=60,loudnorm=I=-20:TP=-2', '-ac', '1', '-ar', '48000', g], check=True)
        a, wa = leggi('medium', g); b, _ = leggi('large-v3', g); x = w16(g)
        r = dict(m=nome, f=int(j), p=int(p), s=round(len(x) / 16000, 2), ok=[bool(V4.uguale(V, t, a)), bool(V4.uguale(V, t, b))], voto=round(min(V.voto(t, a), V.voto(t, b)), 3),
                 voce=round(float(emb(x) @ E), 3), ritmo=V4.ritmo(wa), enf=V4.enfasi(x, wa))
        righe.append(r); print('PRESA', json.dumps(r, default=float), flush=True)
    for n in sorted({r['m'] for r in righe}):
        S = [r for r in righe if r['m'] == n]; md = lambda k: round(float(np.median([r[k] for r in S if r[k] is not None] or [0])), 3)
        print('TOTALE', n, 'prese', len(S), 'parole giuste', sum(all(r['ok']) for r in S), 'parole ed enfasi', sum(all(r['ok']) and (r['enf'] or 0) <= 5.5 for r in S),
              'voce', md('voce'), 'ritmo', md('ritmo'), 'enfasi', md('enf'), flush=True)
