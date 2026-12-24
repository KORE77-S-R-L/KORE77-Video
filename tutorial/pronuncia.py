"""
Pronuncia delle parole del dizionario (23/12 notte, dopo l ascolto di Dino: marketplace a 1:28 e 1:50 detto in due modi diversi).
Fonemi IPA con wav2vec2 espeak (pesi in /tmp/fonemi, revisione e sha256 fissati nel workflow) della parola tagliata con i tempi di
Whisper. Regola uguale per tutte le parole: le consonanti della grafia scelta, in ordine e senza altre in mezzo (la prima puo mancare
nel taglio, una in piu solo ai bordi, dalla parola vicina); per marketplace anche eI dopo la l (pleis, non plais).
Usata da voce_tutorial.py (scelta della presa) e da misura_tutorial.py (controllo bloccante), cosi la regola e una sola.
"""
import os, re, json, difflib, unicodedata

CL = {'p': 'p', 'b': 'b', 't': 't', 'd': 'd', 'k': 'k', 'g': 'g', 'm': 'm', 'n': 'n', 'l': 'l', 'r': 'r', 'ɹ': 'r', 'ɾ': 'r', 's': 's', 'z': 's',
      'ʃ': 'sh', 'tʃ': 'c', 'dʒ': 'j', 'f': 'f', 'v': 'v', 'ts': 'ts', 'dz': 'ts', 'ɲ': 'n', 'ŋ': 'n', 'ʎ': 'l', 'θ': 't', 'ð': 'd'}
VOCALE_DOPO = {'marketplace': ('l', ('eɪ', 'e', 'eː'))}
_M = {}


def disponibile(): return os.path.exists('/tmp/fonemi/pytorch_model.bin')


def fonemi(x16):
    import torch
    if not _M:
        from transformers import Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor
        _M['m'] = Wav2Vec2ForCTC.from_pretrained('/tmp/fonemi').eval(); _M['fe'] = Wav2Vec2FeatureExtractor.from_pretrained('/tmp/fonemi')
        _M['voc'] = {v: k for k, v in json.load(open('/tmp/fonemi/vocab.json', encoding='utf-8')).items()}
    with torch.no_grad(): lg = _M['m'](_M['fe'](x16, sampling_rate=16000, return_tensors='pt').input_values).logits[0]
    out, prec = [], None
    for k in lg.argmax(-1).tolist():
        if k != prec and _M['voc'].get(k, '') not in ('<pad>', '<s>', '</s>', '<unk>', ''): out.append(_M['voc'][k])
        prec = k
    return out


def sch_ipa(ph):
    out = []
    for p in ph:
        q = p.rstrip('ːˑ')
        if q in CL: out.append(CL[q])
        elif q.endswith('ɹ') or q.endswith('ɚ') or q == 'ɚ': out.append('r')   # vocali con la r (ɑːɹ, ɚ): la r c e
    return [c for j, c in enumerate(out) if j == 0 or c != out[j - 1]]   # doppie come nella grafia


def sch_grafia(g):
    g = ''.join(c for c in unicodedata.normalize('NFD', g.lower()) if unicodedata.category(c) != 'Mn'); out, i = [], 0
    while i < len(g):
        c, d = g[i], g[i + 1:i + 2]; e = g[i + 2:i + 3]
        if c in 'aeiouyhjw ' or not c.isalpha(): i += 1; continue
        if c == 's' and d == 'c' and e in ('e', 'i'): out.append('sh'); i += 2; continue
        if c in 'cg' and d == 'h': out.append('k' if c == 'c' else 'g'); i += 2; continue
        if c == 'c': out.append('c' if d in ('e', 'i') else 'k')
        elif c == 'g': out.append('j' if d in ('e', 'i') else 'g')
        elif c in 'qx': out += ['k'] if c == 'q' else ['k', 's']
        elif c == 'z': out.append('ts')
        else: out.append(c)
        i += 1
        while i < len(g) and g[i] == c: i += 1   # doppie
    return out


def regola(sk, att, ph, parola, intera=False):
    """Vero se le consonanti sentite sono quelle attese (vedi sopra). intera: la prima consonante deve esserci (taglio con margine)."""
    def dentro(a):
        for da in range(0, len(sk) - len(a) + 1):
            if sk[da:da + len(a)] == a and da <= 1 and len(sk) - da - len(a) <= 1 and len(sk) - len(a) <= 1: return True
        return False
    ok = bool(att) and (dentro(att) or (not intera and dentro(att[1:])))
    if parola in VOCALE_DOPO:
        c, v = VOCALE_DOPO[parola]; j = max((k for k, q in enumerate(ph) if q.rstrip('ːˑ') == c), default=None)
        ok = ok and j is not None and j + 1 < len(ph) and ph[j + 1] in v
    return ok


def parole(testo, diz, voce_re):
    """Voci del dizionario presenti nel testo, con la stessa regola di pron (ai e api solo in maiuscolo)."""
    out = []
    for p, gr in diz.items():
        if len(p) < 3 or not re.search(r'[a-z]', p): continue
        pat, fl = voce_re(p)
        if re.search(pat, testo, flags=fl): out.append((p, gr))
    return out


TEMPI = []   # tempi dell ultima controlla: [{parola, start, end, dopo}], il job della voce li salva per la presa scelta


class _Parola:
    def __init__(self, word, start, end): self.word, self.start, self.end = word, start, end


def controlla(x16, testo, wm, diz, voce_re, tempi=None):
    """[(parola, fonemi, consonanti, attese, ok)] per ogni voce del dizionario nel testo; x16 = la frase a 16 kHz.
    tempi (24/12, audit): quelli salvati dal job della voce per questa presa; la misura giudica lo stesso taglio, senza rifare Whisper."""
    global TEMPI
    TEMPI = []
    pr = parole(testo, diz, voce_re)
    if not pr: return []
    if tempi is not None:
        par = []
        for t in tempi:
            par.append(_Parola(t['parola'], t['start'], t['end']))
            if t['dopo'] < len(x16) / 16000 - 1e-3: par.append(_Parola('~', t['dopo'], t['dopo'] + 0.01))   # inizio della parola dopo
        par.sort(key=lambda w: w.start)
    else:
        par = [w for s in wm.transcribe(x16, language='it', beam_size=5, word_timestamps=True)[0] for w in (s.words or [])]
    norm = lambda q: re.sub(r'[^a-z0-9]', '', q.lower())
    out = []
    for p, gr in pr:
        att = sch_grafia(gr)
        if not par: out.append((p, [], [], att, False)); continue
        b = max(par, key=lambda w: difflib.SequenceMatcher(None, norm(w.word), norm(p)).ratio())
        k = par.index(b); TEMPI.append(dict(parola=p, start=round(b.start, 3), end=round(b.end, 3),
                                            dopo=round(par[k + 1].start if k + 1 < len(par) else len(x16) / 16000, 3)))
        ph = fonemi(x16[int(max(0, b.start - 0.03) * 16000):int((b.end + 0.03) * 16000)]); sk = sch_ipa(ph)
        ok = regola(sk, att, ph, p)
        if not ok:   # parola prima di un silenzio (audit 24/12, frase 1 senza la s): coda fino a 90 ms dopo il tempo di Whisper, non oltre la parola dopo
            k = par.index(b); fine = par[k + 1].start if k + 1 < len(par) else len(x16) / 16000
            if fine - b.end >= 0.06:
                ph2 = fonemi(x16[int(max(0, b.start - 0.03) * 16000):int(min(fine, b.end + 0.09) * 16000)]); sk2 = sch_ipa(ph2)
                if regola(sk2, att, ph2, p): ph, sk, ok = ph2, sk2, True
        if ok and not regola(sk, att, ph, p, True):   # manca la prima consonante (audit, brand letto rend): taglio con 90 ms prima, deve esserci
            # 24/12, run 51465128719: col taglio piu largo il modello dei fonemi cambia anche il resto (t fra k e p nelle frasi 7 e 15,
            # che al taglio stretto passavano): il resto l ha gia verificato il primo taglio, qui conta solo che la prima consonante ci sia
            # fra le prime due (una della parola prima puo stare al bordo)
            ph = fonemi(x16[int(max(0, b.start - 0.09) * 16000):int((b.end + 0.03) * 16000)]); sk = sch_ipa(ph)
            ok = att[0] in sk[:2]
        out.append((p, ph, sk, att, ok))
    return out


def prova():
    """Senza librerie: i casi veri dei tutorial A e B del 23/12."""
    att = sch_grafia('màrchepleis'); assert att == ['m', 'r', 'k', 'p', 'l', 's'], att
    casi = [('æ ɾ k ɪ p l eɪ s', True), ('a r k ɪ p l eɪ z', True), ('m ɑːɹ k ɪ p l eɪ s', True),
            ('a k i b l aː z', False), ('m æ ʃ ɪ p l eɪ z', False), ('aː r k i p l aɪ s', False), ('m ɑːɹ k ɪ t p l eɪ s', False),
            ('m ʌ l t ɪ p l eɪ', False), ('æ r k ɪ b l eɪ s', False)]
    for f, atteso in casi:
        ph = f.split(); assert regola(sch_ipa(ph), att, ph, 'marketplace') == atteso, (f, sch_ipa(ph))
    ph = 'ɪ ŋ s aɪ t s ð'.split(); assert regola(sch_ipa(ph), sch_grafia('insàits'), ph, 'insights')   # d della parola dopo, al bordo
    ph = 'ɹ ɛ n d'.split(); assert not regola(sch_ipa(ph), sch_grafia('brènd'), ph, 'brand', True)   # rend senza b: DIVERSA col margine
    ph = 'b ɹ ɛ n d'.split(); assert regola(sch_ipa(ph), sch_grafia('brènd'), ph, 'brand', True)
    # margine alla fine: la s cade dopo il tempo di Whisper (frase 1 di B, 24/12); a meta frase, senza silenzio dopo, resta DIVERSA
    global fonemi
    vero, P = fonemi, type('P', (), {})
    def parola(w, a, z): q = P(); q.word, q.start, q.end = w, a, z; return q
    class WM:
        def __init__(s_, ws): s_.ws = ws
        def transcribe(s_, *a, **k): g = P(); g.words = s_.ws; return [g], None
    fonemi = lambda x: ('m a r k i p l eː s' if len(x) > int(1.56 * 16000) - int(0.97 * 16000) + 160 else 'm a r k i p l eː').split()
    try:
        diz, vr = {'marketplace': 'màrchiplèis'}, lambda q: (re.escape(q), re.I)
        r = controlla([0.0] * 32000, 'sul marketplace', WM([parola(' sul', 0.6, 0.95), parola(' marketplace.', 1.0, 1.5)]), diz, vr)
        assert r[0][4] and r[0][1][-1] == 's', r
        r = controlla([0.0] * 32000, 'il marketplace oggi', WM([parola(' marketplace', 1.0, 1.5), parola(' oggi', 1.52, 1.8)]), diz, vr)
        assert not r[0][4], r
        # prima consonante col margine: m presente (anche se il taglio largo aggiunge una t) passa, m assente resta DIVERSA
        for largo, atteso in (('m ɑːɹ k ɪ t p l eɪ s', True), ('l ɑːɹ k ɪ p l eɪ s', False)):
            fonemi = lambda x, largo=largo: (largo if len(x) > int(1.53 * 16000) - int(0.97 * 16000) + 160 else 'ɑːɹ k ɪ p l eɪ s').split()
            r = controlla([0.0] * 32000, 'il marketplace oggi', WM([parola(' il', 0.7, 0.98), parola(' marketplace', 1.0, 1.5), parola(' oggi', 1.52, 1.8)]), diz, vr)
            assert r[0][4] == atteso, (largo, r)
        # tempi salvati: senza Whisper (wm None) la misura ritrova lo stesso taglio e la stessa risposta
        fonemi = lambda x: ('m a r k i p l eː s' if len(x) > int(1.56 * 16000) - int(0.97 * 16000) + 160 else 'm a r k i p l eː').split()
        r1 = controlla([0.0] * 32000, 'sul marketplace', WM([parola(' sul', 0.6, 0.95), parola(' marketplace.', 1.0, 1.5)]), diz, vr); t1 = list(TEMPI)
        r2 = controlla([0.0] * 32000, 'sul marketplace', None, diz, vr, tempi=t1)
        assert t1 == [dict(parola='marketplace', start=1.0, end=1.5, dopo=2.0)] and r1 == r2, (t1, r1, r2)
    finally:
        fonemi = vero
    print('prova della pronuncia: ok', flush=True)


if __name__ == '__main__': prova()
