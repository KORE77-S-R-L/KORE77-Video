"""Misure delle prese del brano: python misura_nat.py <motore>. Parole giuste, voce vicina a quella dell intervista, e gli stessi tratti misurati sul parlato vero. Nel log solo numeri."""
import difflib, glob, json, os, re, sys, numpy as np, librosa, torch
sys.path.insert(0, 'video'); import voce as V, tratti as TR
from faster_whisper import WhisperModel
from speechbrain.inference.speaker import EncoderClassifier
P = json.load(open('piano.json', encoding='utf-8')); mot = sys.argv[1]; os.makedirs('/tmp/fin', exist_ok=True)
ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'}); u = lambda a: a / np.linalg.norm(a)
emb = lambda x: u(ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy()); w16 = lambda f: librosa.load(f, sr=16000, mono=True)[0]
C = u(np.mean([emb(x[i:i + 80000]) for f in sorted(glob.glob('/tmp/mat/m[123].ogg')) for x in [w16(f)] for i in range(0, len(x) - 80000, 80000) if np.sqrt(np.mean(x[i:i + 80000] ** 2)) > .01], axis=0))
wm = WhisperModel('medium', device='cpu', compute_type='int8'); R = []
for f in sorted(glob.glob('/tmp/r/gen/*.wav')):
    c, p, k = map(int, re.findall(r'\d+', os.path.basename(f))); rif, testo, imp = P['condizioni'][mot][c - 1]; t = P['testi'][testo][p - 1]; r = dict(cond=c, rif=rif, testo=testo, pezzo=p, presa=k)
    try:
        g = '/tmp/fin/x.wav'; V.rifinisci(f, g); x = w16(g); W = [(w.word.strip(), float(w.start), float(w.end)) for s in wm.transcribe(g, language='it', beam_size=5, word_timestamps=True)[0] for w in s.words]; s = ' '.join(w[0] for w in W); a, b = V.norm(t), V.norm(s)
        r.update(testo_letto=s, parole=W, voto=round(float(V.voto(t, s)), 2), grave=V.manca_grave(t, s), sim=round(float(emb(x) @ C), 3), scatto=round(float(V.scatto(g)[0]), 1), durata=round(len(x) / 16000, 2), diverse=[(' '.join(a[o[1]:o[2]]), ' '.join(b[o[3]:o[4]])) for o in difflib.SequenceMatcher(None, a, b).get_opcodes() if o[0] != 'equal'])
        G, SI, n = TR.gruppi(x, W); dur = np.array([d for _, d, _ in SI]); m = lambda q: round(float(np.mean([z[q] for z in G])), 2)
        loc = [sum(TR.sill(z[0]) for z in w) / max(w[-1][2] - w[0][1], .1) for w in (W[i:i + 5] for i in range(len(W) - 4)) if max(q[1] - o[2] for o, q in zip(w, w[1:])) < .12]
        r.update(sillabe_s=round(float(np.median(loc)), 2), vel_var=round(float(np.std(loc) / np.mean(loc)), 2), pause=[round(float(d), 2) for d in dur], respiri=int(sum(z[2] for z in SI)),
                 sil_gruppo=[z['sil'] for z in G], est=m('est'), fin=m('fin'), pend=m('pend'), spicco_st=m('spicco_st'), var_db=m('var_db'))
    except Exception as e: r['errore'] = type(e).__name__
    R.append(r); print('PRESA', c, p, k, 'voto', r.get('voto'), 'grave', bool(r.get('grave')), 'diverse', len(r.get('diverse', [])), 'sim', r.get('sim'), 'scatto', r.get('scatto'), r.get('errore', ''), flush=True)   # nel log solo numeri: parole e testo nell artefatto cifrato
for f in sorted(glob.glob('/tmp/mat/let_*.ogg')):   # controllo di chi rilegge: parole vere o gia confermate
    s = ' '.join(z.text.strip() for z in wm.transcribe(f, language='it', beam_size=5)[0]); R.append(dict(lettore=os.path.basename(f)[4:-4], testo_letto=s)); print('LETTORE', len(R), flush=True)
json.dump(R, open('/tmp/fin/misure.json', 'w'))
