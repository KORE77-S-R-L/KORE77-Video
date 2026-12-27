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
if P.get('modo') == 'rimisura':   # prese gia fatte: solo misure e seconda lettura
    import glob
    for w in sorted(glob.glob('/tmp/mat/ri_*.ogg')): subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', w, '-ar', '24000', '-ac', '1', f'{O}/{os.path.basename(w)[3:-4]}.wav'], check=True)
    raise SystemExit(0)
if P.get('modo') == 'converti':   # prese gia scelte portate sul timbro del riferimento, con la conversione dello stesso motore; l ultima condizione e la presa com era
    import glob, re; from chatterbox.vc import ChatterboxVC
    vc = ChatterboxVC(m.s3gen, 'cpu')
    for src in sorted(glob.glob('/tmp/mat/src_*.ogg')):
        _, p, k = re.findall(r'\d+', os.path.basename(src)); w = src[:-4] + '.wav'; subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', src, '-ar', '24000', '-ac', '1', w], check=True)
        for c, (rif, _, _) in enumerate(P['condizioni']['oggi']):
            a = time.time(); f = f'{O}/{c + 1}-{p}-{k}.wav'
            if rif == 'c': x = sf.read(w)[0]
            else: torch.manual_seed(1); x = vc.generate(w, target_voice_path=f'/tmp/mat/{P["rif"][rif]}.wav').squeeze().numpy()
            sf.write(f, x, 24000); print(f'converti {c + 1}-{p}-{k}: {time.time() - a:.0f} s', flush=True)
    raise SystemExit(0)
if P.get('modo') == 'converti2':   # secondo giro: condizioni 1-4 conversione semplice, 5-8 ripetuta sul risultato; prese 1 e 2 con semi diversi
    import glob, re; from chatterbox.vc import ChatterboxVC
    vc = ChatterboxVC(m.s3gen, 'cpu')
    for src in sorted(glob.glob('/tmp/mat/src_*.ogg')):
        p = re.findall(r'\d+', os.path.basename(src))[1]; w = src[:-4] + '.wav'; subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', src, '-ar', '24000', '-ac', '1', w], check=True)
        for c, (rif, _, _) in enumerate(P['condizioni']['oggi'][:4]):
            g = f'/tmp/mat/{P["rif"][rif]}.wav'
            for k in (1, 2):
                da = w
                for giro in (0, 1):
                    f = f'{O}/{c + 1 + 4 * giro}-{p}-{k}.wav'; torch.manual_seed(10 * k + giro); x = vc.generate(da, target_voice_path=g).squeeze().numpy(); sf.write(f, x, 24000); da = f
                print(f'converti {c + 1}-{p}-{k}', flush=True)
    raise SystemExit(0)
if P.get('modo') == 'conferma':   # condizione 3 = prese della ricetta della 2; condizione 1 = le stesse convertite una volta sul timbro della 1; condizione 2 = ricetta della 2 con il racconto della 1
    from chatterbox.vc import ChatterboxVC
    vc = ChatterboxVC(m.s3gen, 'cpu'); C = P['condizioni']['oggi']; t = P['testi']['parlato'][0]
    def presa(c, k):
        f = f'{O}/{c + 1}-1-{k + 1}.wav'; torch.manual_seed(P['seme'] + 1000 * c + k); x = m.generate(D('parlato', 0, t), language_id='it', audio_prompt_path=f'/tmp/mat/{P["rif"][C[c][0]]}.wav', **C[c][2]).squeeze().numpy(); sf.write(f, x, m.sr); print(f'cond {c + 1} presa {k + 1}: {time.time() - t0:.0f} s', flush=True); return f
    for k in range(3):
        w = presa(2, k)
        for j in (0, 1): torch.manual_seed(10 * (j + 1)); x = vc.generate(w, target_voice_path=f'/tmp/mat/{P["rif"][C[0][0]]}.wav').squeeze().numpy(); sf.write(f'{O}/1-1-{2 * k + j + 1}.wav', x, 24000)
    for k in range(9): presa(1, k)
    raise SystemExit(0)
if P.get('modo') == 'finale':   # condizione 4 = file montati, presa = numero; condizioni 1-3 = KORE77 sulle due strade (3 = prese di partenza della 1)
    import glob; from chatterbox.vc import ChatterboxVC
    for w in sorted(glob.glob('/tmp/mat/mnt_*.ogg')): subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', w, '-ar', '48000', '-ac', '1', f'{O}/4-1-{w[-5]}.wav'], check=True)
    vc = ChatterboxVC(m.s3gen, 'cpu'); C = P['condizioni']['oggi']
    def presa(c, p, k):
        f = f'{O}/{c + 1}-{p + 1}-{k + 1}.wav'; torch.manual_seed(P['seme'] + 1000 * c + 100 * p + k); t = P['testi']['kore'][p]; x = m.generate(D('kore', p, t), language_id='it', audio_prompt_path=f'/tmp/mat/{P["rif"][C[c][0]]}.wav', **C[c][2]).squeeze().numpy(); sf.write(f, x, m.sr); print(f'cond {c + 1} pezzo {p + 1} presa {k + 1}: {time.time() - t0:.0f} s', flush=True); return f
    for p in (() if P.get('solo') else (0, 1)):
        for k in range(4):
            w = presa(2, p, k); torch.manual_seed(10); x = vc.generate(w, target_voice_path=f'/tmp/mat/{P["rif"][C[0][0]]}.wav').squeeze().numpy(); sf.write(f'{O}/1-{p + 1}-{k + 1}.wav', x, 24000); presa(1, p, k)
    raise SystemExit(0)
if P.get('modo') == 'dodici':   # ultimo giro: file montati (condizione 4) e conversioni semplici della presa gia ascoltata, semi 101 in poi
    import glob, re
    for w in sorted(glob.glob('/tmp/mat/mnt_*.ogg')):
        p, n = re.findall(r'\d+', os.path.basename(w)); subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', w, '-ar', '48000', '-ac', '1', f'{O}/4-{p}-{n}.wav'], check=True)
    if P.get('poi'):   # KORE77 con la ricetta scelta, 6 prese per frase
        for k in range(6):
            for p, t in enumerate(P['testi']['kore']): torch.manual_seed(P['seme'] + 100 * p + k); x = m.generate(D('kore', p, t), language_id='it', audio_prompt_path='/tmp/mat/w1w.wav', **P['condizioni']['oggi'][0][2]).squeeze().numpy(); sf.write(f'{O}/1-{p + 1}-{k + 1}.wav', x, m.sr); print(f'kore {p + 1} {k + 1}: {time.time() - t0:.0f} s', flush=True)
    if P['quante']:
        from chatterbox.vc import ChatterboxVC
        vc = ChatterboxVC(m.s3gen, 'cpu'); w = '/tmp/mat/src.wav'; subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/mat/src_1-1-8.ogg', '-ar', '24000', '-ac', '1', w], check=True)
        for k in range(P['quante']): torch.manual_seed(101 + k); x = vc.generate(w, target_voice_path='/tmp/mat/r4w.wav').squeeze().numpy(); sf.write(f'{O}/1-1-{k + 1}.wav', x, 24000); print(f'converti {k + 1}: {time.time() - t0:.0f} s', flush=True)
    raise SystemExit(0)
mista = {}
if P.get('modo') == 'mista':   # ritmo e intonazione dal riferimento dell intervista, timbro dal racconto di oggi
    from chatterbox.mtl_tts import Conditionals
    m.prepare_conditionals(f'/tmp/mat/{P["rif"][P["ritmo"]]}.wav', exaggeration=.75); t3 = m.conds.t3
    for rif, _, _ in P['condizioni']['oggi']: m.prepare_conditionals(f'/tmp/mat/{P["rif"][rif]}.wav', exaggeration=.75); mista[rif] = Conditionals(t3, m.conds.gen)
for k in range(N):
    for c, (rif, testo, imp) in enumerate(P['condizioni'][motore]):
        for p, t in enumerate(P['testi'][testo]):
            if time.time() - t0 + peggio > MIN * 60: print(f'tempo finito: {fatte} prese', flush=True); raise SystemExit(0 if fatte else 1)
            a = time.time(); f = f'{O}/{c + 1}-{p + 1}-{k + 1}.wav'; g = f'/tmp/mat/{P["rif"][rif]}.wav'; s = 1000 * c + 100 * p + k + P.get('seme', 0)
            try:
                if motore == 'oggi':
                    m.conds = mista.get(rif, m.conds); torch.manual_seed(s); x = m.generate(D(testo, p, t), language_id='it', **(dict() if mista else dict(audio_prompt_path=g)), **imp).squeeze().numpy(); sf.write(f, x, m.sr)
                else:
                    r = subprocess.run([z + 'bin/llama-tts', '-m', z + 'm.gguf', '-mm', z + 'mm.gguf', '--offline', '-t', str(os.cpu_count()), '--tts-lang', 'it', '--tts-speaker-file', g, '-s', str(s), *[str(v) for v in imp.get('extra', [])], '-p', D(testo, p, t), '--output', f], env=dict(os.environ, LD_LIBRARY_PATH=z + 'bin'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=420)
                    if r.returncode or not os.path.exists(f): raise RuntimeError(f'codice {r.returncode}')
                fatte += 1; print(f'cond {c + 1} pezzo {p + 1} presa {k + 1}: {time.time() - a:.0f} s per {V.durata(f):.1f} s', flush=True)
            except Exception as e: print(f'cond {c + 1} pezzo {p + 1} presa {k + 1}: errore {type(e).__name__}', flush=True)
            peggio = max(peggio, time.time() - a)
