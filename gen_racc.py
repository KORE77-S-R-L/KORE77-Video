"""Prese del brano: python gen_nat.py <oggi|zonos3> <giri>. piano.json: rif {nome: file}, testi {nome: [pezzo, pezzo]}, condizioni [[rif, testo, impostazioni]].
Un giro = una presa di ogni condizione; entro MINUTI. File: <condizione>-<pezzo>-<presa>.wav in /tmp/r/gen. Nel log solo tempi."""
import json, os, subprocess, sys, time
sys.path.insert(0, 'video'); import voce as V
motore, N = sys.argv[1], int(sys.argv[2]); P = json.load(open('piano.json', encoding='utf-8')); MIN = float(os.environ.get('MINUTI', '34')); O = '/tmp/r/gen'; os.makedirs(O, exist_ok=True); t0 = time.time(); z = '/tmp/z/'
if motore == 'oggi':
    import torch, soundfile as sf; from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    torch.set_num_threads(os.cpu_count()); m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
D = lambda n, p, t: (P.get('detti', {}).get(n) or {p: None})[p] or V.pron(t)   # grafia di K-Hub se c e, altrimenti quella di voce.py
fatte = 0; peggio = 0
for k in range(N):
    for c, (rif, testo, imp) in enumerate(P['condizioni'][motore]):
        for p, t in enumerate(P['testi'][testo]):
            if time.time() - t0 + peggio > MIN * 60: print(f'tempo finito: {fatte} prese', flush=True); raise SystemExit(0 if fatte else 1)
            a = time.time(); f = f'{O}/{c + 1}-{p + 1}-{k + 1}.wav'; g = f'/tmp/mat/{P["rif"][rif]}.wav'; s = 1000 * c + 100 * p + k + P.get('seme', 0)
            try:
                if motore == 'oggi':
                    torch.manual_seed(s); x = m.generate(D(testo, p, t), language_id='it', audio_prompt_path=g, **imp).squeeze().numpy(); sf.write(f, x, m.sr)
                else:
                    r = subprocess.run([z + 'bin/llama-tts', '-m', z + 'm.gguf', '-mm', z + 'mm.gguf', '--offline', '-t', str(os.cpu_count()), '--tts-lang', 'it', '--tts-speaker-file', g, '-s', str(s), *[str(v) for v in imp.get('extra', [])], '-p', D(testo, p, t), '--output', f], env=dict(os.environ, LD_LIBRARY_PATH=z + 'bin'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=420)
                    if r.returncode or not os.path.exists(f): raise RuntimeError(f'codice {r.returncode}')
                fatte += 1; print(f'cond {c + 1} pezzo {p + 1} presa {k + 1}: {time.time() - a:.0f} s per {V.durata(f):.1f} s', flush=True)
            except Exception as e: print(f'cond {c + 1} pezzo {p + 1} presa {k + 1}: errore {type(e).__name__}', flush=True)
            peggio = max(peggio, time.time() - a)
