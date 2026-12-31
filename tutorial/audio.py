"""
Prototipo dei video lunghi (23/12): tempi del montaggio dalla durata vera delle frasi e colonna sonora (voce di Dino sopra un
letto musicale di UN brano in loop (Dino, 23/12: la musica non deve cambiare di continuo), abbassato sotto la voce, -14 LUFS come i reel).

  python tutorial/audio.py tutorial/copione.json voce/ video/musica/ uscita/
Scrive uscita/tempi.json, uscita/audio.wav (mix finale), uscita/voce-sola.wav e uscita/musica.wav (la musica gia abbassata sotto
la voce, prima del volume finale: per misurare di quanto la voce sta sopra la musica) e uscita/letto.wav (il brano in loop prima di
abbassarlo, per il controllo dei salti).
"""
import sys, os, re, json, subprocess

LEAD, PAUSA, PAUSA_PUNTO, RESPIRO, CAPITOLO, CODA = 0.8, 0.35, 0.5, 0.6, 2.8, 4.5
CODA_LN_S = 4.0   # secondi di silenzio dopo la fine per loudnorm (vedi mix)
PAUSA_DOMANDA = 0.9   # dopo una domanda una pausa piu lunga: attesa prima della risposta (Dino, 23/12: ritmo piu vario)
LETTO = -27.0      # LUFS della musica da sola: letto sotto la voce (le frasi escono da voce.py a -16)
BATTUTE = 2       # dissolvenza incrociata del loop: 2 battute, giunture sul tempo del brano


def durata(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True, check=True).stdout)


def lufs(f, da=0, t=60):
    e = subprocess.run(['ffmpeg', '-nostats', '-ss', str(da), '-t', str(t), '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1])


def normalizza(f):
    # picco a -2,0 (24/12, audit: la codifica AAC aggiunge circa 0,5 dB, il video di B era a -1,0 con il controllo a -1,0)
    # seconda passata lineare a -14 LUFS (23/12): la sola loudnorm dinamica resta sotto di 0,5-0,7 LU sulle clip brevi (varianti da
    # 30 s: -14,6 e -14,7); con le misure della prima passata il guadagno e uno solo, senza pompare. Se il picco non lo consente,
    # loudnorm torna da sola dinamica, e la misura finale lo vede.
    e = subprocess.run(['ffmpeg', '-nostats', '-i', f, '-af', 'loudnorm=I=-14:TP=-2.0:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    j = json.loads(e[e.rindex('{'):e.rindex('}') + 1])
    filtro = (f'loudnorm=I=-14:TP=-2.0:LRA=11:linear=true:measured_I={j["input_i"]}:measured_TP={j["input_tp"]}:measured_LRA={j["input_lra"]}:'
              f'measured_thresh={j["input_thresh"]}:offset={j["target_offset"]}')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', filtro, '-ar', '48000', '-c:a', 'pcm_s16le', f + '.n.wav'], check=True)
    os.replace(f + '.n.wav', f)


# tempi decisi prima del mix (26/12, secondo video): copione.inizi = [[inizio, voce_da, voce_a] per frase], inizio contato dalla prima
# parola, voce_da e voce_a dentro la presa. Le pause sono quelle ascoltate con la voce, non quelle di sopra, e le immagini hanno gli stessi
# secondi (lungo/palco.js). Ogni presa si taglia a voce_da - TAGLIO_PRIMA e voce_a + TAGLIO_DOPO (consonanti deboli intere).
TESTA_FISSA, CODA_FISSA, TAGLIO_PRIMA, TAGLIO_DOPO = 0.3, 6.0, 0.03, 0.06
SEGNO_TAGLIO = '.tagliate'


def taglia(cop, voce):
    """Una volta sola per cartella (segno): taglia f-n.wav e orig-n.wav con dissolvenze di pochi ms, dentro il silenzio."""
    sg = os.path.join(voce, SEGNO_TAGLIO)
    if not cop.get('inizi') or os.path.exists(sg): return
    for n, (_, da, a) in enumerate(cop['inizi']):
        x = max(0.0, da - TAGLIO_PRIMA)
        for nome in (f'f-{n}.wav', f'orig-{n}.wav'):
            f = os.path.join(voce, nome)
            if not os.path.exists(f):
                if nome[0] == 'f': raise SystemExit(f'manca la presa della frase {n + 1}')
                continue
            d = durata(f)
            if a > d + 0.02: raise SystemExit(f'frase {n + 1}: la voce finisce a {a} s ma la presa dura {d:.3f} s (presa diversa da quella misurata)')
            y = min(d, a + TAGLIO_DOPO)
            subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', f, '-af', f'atrim={x:.4f}:{y:.4f},asetpts=PTS-STARTPTS,afade=t=in:d=0.005,afade=t=out:st={y - x - 0.005:.4f}:d=0.005',
                            '-c:a', 'pcm_s16le', f + '.t.wav'], check=True)
            os.replace(f + '.t.wav', f)
    open(sg, 'w').close()


def tempi_fissi(cop, voce):
    ini = cop['inizi']; testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
    if len(ini) != len(testi): raise SystemExit(f'inizi: {len(ini)} tempi per {len(testi)} frasi')
    frasi = []
    for n, (i, da, a) in enumerate(ini):
        v = [round(TESTA_FISSA + i, 3), round(TESTA_FISSA + i + a - da, 3)]
        if frasi and v[0] < frasi[-1]['voce'][1]: raise SystemExit(f'inizi: la frase {n + 1} comincia prima della fine della {n}')
        frasi.append({'start': round(v[0] - min(da, TAGLIO_PRIMA), 3), 'dur': round(durata(os.path.join(voce, f'f-{n}.wav')), 3), 'voce': v})
    dur = round(frasi[-1]['voce'][1] + CODA_FISSA, 3); scene, n, fine = [], 0, 0.0
    for s in cop['scene']:   # il capitolo e la pausa prima della sua prima frase; l ultima scena arriva alla fine
        k = len(s.get('frasi', []))
        if k: a, b = frasi[n]['voce'][0], frasi[n + k - 1]['voce'][1]; n += k
        else: a, b = fine, frasi[n]['voce'][0] if n < len(frasi) else dur
        scene.append({'start': round(a, 3), 'dur': round((dur if s is cop['scene'][-1] else b) - a, 3)}); fine = b
    return {'dur': dur, 'scene': scene, 'frasi': frasi}


def cartelli(cop, T):
    """copione.cartello (31/12, voto alla cieca: cinque cartelli di quasi 3 s): il cartello del capitolo dura cosi e la scena dopo comincia prima, nella stessa pausa.
    Frasi, durata e musica restano identiche: cambia solo quello che si vede. Senza il campo niente cambia."""
    c = float(cop.get('cartello') or 0)
    if not 1.2 <= c <= 3: return T
    for i, s in enumerate(cop['scene'][:-1]):
        x, y = T['scene'][i], T['scene'][i + 1]; d = round(x['dur'] - c, 3)
        if s['tipo'] == 'capitolo' and d > 0: x['dur'] = c; y['start'] = round(y['start'] - d, 3); y['dur'] = round(y['dur'] + d, 3)
    return T


def tempi(cop, voce):
    return cartelli(cop, tempi_veri(cop, voce))


def tempi_veri(cop, voce):
    if cop.get('inizi'): return tempi_fissi(cop, voce)
    if cop.get('metodo') == 5: return tempi_vari(cop, voce)   # voce nuova (29/12): pause diverse, pause5.py
    t, scene, frasi, n = LEAD, [], [], 0
    cartello = 2.0 if any(s.get('mostra') for s in cop['scene']) else CAPITOLO   # con le immagini della libreria il cartello muto dura meno (25/12)
    for s in cop['scene']:
        if s['tipo'] == 'capitolo':
            scene.append({'start': round(t, 3), 'dur': cartello}); t += cartello; continue
        st = t
        for f in s.get('frasi', []):
            d = durata(os.path.join(voce, f'f-{n}.wav'))
            frasi.append({'start': round(t, 3), 'dur': round(d, 3)})
            t += d + (PAUSA_DOMANDA if f.rstrip().endswith('?') else PAUSA_PUNTO if f.rstrip().endswith(('.', '!')) else PAUSA); n += 1
        t += RESPIRO
        if s['tipo'] == 'finale': t += CODA + min(6.0, max(0.0, float(s.get('coda') or 0)))
        scene.append({'start': round(st, 3), 'dur': round(t - st, 3)})
    return {'dur': round(t, 3), 'scene': scene, 'frasi': frasi}


def tempi_vari(cop, voce):
    """Come tempi(), con le pause di pause5.py misurate da voce a voce: la coda naturale delle prese nuove non le allunga."""
    import pause5 as P
    t, scene, frasi, n, prima = LEAD, [], [], 0, None; cartello = 2.0 if any(s.get('mostra') for s in cop['scene']) else CAPITOLO
    for s in cop['scene']:
        if s['tipo'] == 'capitolo':
            scene.append({'start': round(t, 3), 'dur': cartello}); t += cartello; continue
        st, testi = t, s.get('frasi', [])
        for k, f in enumerate(testi):
            w = os.path.join(voce, f'f-{n}.wav'); d = durata(w); testa, coda = P.bordi_file(w)
            if k: t = max(frasi[-1]['start'] + frasi[-1]['dur'] + P.STACCO, t - testa)   # t: dove deve cominciare la voce
            frasi.append({'start': round(t, 3), 'dur': round(d, 3)}); n += 1
            prima = P.pausa(f, testi[k + 1] if k + 1 < len(testi) else None, prima); t += d - coda + prima
        if testi: t = max(t, frasi[-1]['start'] + frasi[-1]['dur'] + P.STACCO)
        else: t += RESPIRO
        if s['tipo'] == 'finale': t += CODA + min(6.0, max(0.0, float(s.get('coda') or 0)))
        scene.append({'start': round(st, 3), 'dur': round(t - st, 3)})
    return {'dur': round(t, 3), 'scene': scene, 'frasi': frasi}


# volume fra frasi vicine (23/12 notte, misura di B: giunture 7-8, 18-19, 19-20, 24-25 oltre 3,5 dB). Stessa misura della giuntura
# (90 percentile dei livelli su 0,4 s): nella stessa scena una frase lontana piu di LIVELLA_DB dalla mediana della scena torna al
# bordo di quella fascia, con il guadagno limitato dal picco (-1 dBFS) e al massimo LIVELLA_MAX. Un guadagno, nessuna compressione.
LIVELLA_DB, LIVELLA_MAX = 1.5, 5.0
# musica piu bassa sotto le frasi rilette male con la musica (24/12): musica_giu del copione piu MUSICA_GIU del workflow (frasi da 1,
# scelte da sotto_musica.py), un solo abbassamento di GIU_DB con rampe di GIU_RAMPA s, fermo prima che la frase cominci
GIU_DB, GIU_RAMPA = 4.0, 1.5
# 24/12 (audit, video lungo 51597525680: frase 32 ancora a 0,85 con 4 dB): MUSICA_GIU accetta anche frase:dB (gradini 4, 7, 10 scelti
# dal workflow), mai oltre GIU_MAX_DB; una frase senza :dB scende di GIU_DB come prima
GIU_MAX_DB = 10.0
DISS_IN, DISS_OUT = 0.8, 4.5   # dissolvenze della musica in testa e in coda (secondi), lette anche da sotto_musica.py
# musica giu fino alla fine della frase (25/12, audit; DRY-RUN 51704546963 a 4:22 e 4:48): le ultime sillabe deboli (-35/-40 nella banda
# della voce) restavano sotto la soglia del sidechain e la musica risaliva mentre la voce parlava ancora (voce e musica alla pari per
# 250 ms). La chiave del sidechain riceve, oltre alla voce, un tono a TIENI_DB (RMS) solo sulla coda: dagli ultimi TIENI_CODA s della
# frase a fine frase piu TIENI_S, e nelle pause sotto TIENI_PAUSA fino alla frase dopo (niente su e giu fra frasi vicine). Il corpo
# della frase resta al sidechain di sempre (il tono su tutta la frase abbassava il letto sotto il parlato: PROVA giu a -51 dBFS). Poi il
# compressore risale con il suo release di sempre (700 ms), mai un gradino; il tono sta solo nella chiave, mai nel suono. Rimix dei 17
# brani sul DRY-RUN 51727554821: code da -1,4/5,2 a 9,8/14,4 dB nella banda della voce, corpo uguale entro 0,3 dB, salti e scatti uguali.
TIENI_S, TIENI_PAUSA, TIENI_DB, TIENI_CODA = 0.15, 0.6, -12.0, 0.4


def tenuta(frasi):
    """[(inizio, fine)] in secondi dei tratti in cui la musica resta giu: coda della frase piu TIENI_S, pause sotto TIENI_PAUSA unite."""
    fr = sorted(frasi, key=lambda f: f['start']); out = []
    for i, f in enumerate(fr):   # solo la coda (ultimi TIENI_CODA s), il corpo della frase resta al sidechain di sempre
        e = f['start'] + f['dur']; a, b = max(f['start'], e - TIENI_CODA), e + TIENI_S
        if i + 1 < len(fr) and fr[i + 1]['start'] - e < TIENI_PAUSA: b = max(b, fr[i + 1]['start'])
        if out and a <= out[-1][1]: out[-1] = (out[-1][0], max(out[-1][1], b))
        else: out.append((a, b))
    return out


def chiave(tratti, dur, p):
    """Il tono della chiave (1 kHz, RMS TIENI_DB) nei tratti, zero altrove: wav mono a 48 kHz in p."""
    import array, math, wave
    n = int(dur * 48000) + 48000; a = array.array('h', bytes(2 * n)); A = 10 ** (TIENI_DB / 20) * math.sqrt(2) * 32767
    per = array.array('h', [int(round(A * math.sin(2 * math.pi * k / 48))) for k in range(48)])
    for x, y in tratti:
        i, j = int(x * 48000) // 48 * 48, min(n, int(y * 48000)) // 48 * 48
        if j > i: a[i:j] = per * ((j - i) // 48)
    w = wave.open(p, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); w.writeframes(a.tobytes()); w.close()


def rampa(db):
    """Secondi di rampa per un abbassamento di db: GIU_RAMPA fino a GIU_DB, poi in proporzione (stessa pendenza)."""
    return GIU_RAMPA * max(1.0, db / GIU_DB)


def livelli_giu(cop, env):
    """{frase da 1: dB piu bassi} da musica_giu del copione (GIU_DB) e da env 'n' o 'n:dB' separati da virgole; il piu profondo vince."""
    d = {}
    for x in [str(k) for k in cop.get('musica_giu', [])] + env.split(','):
        k, _, v = x.strip().partition(':')
        if not k.isdigit(): continue
        try: db = float(v) if v else GIU_DB
        except ValueError: continue
        d[int(k)] = min(GIU_MAX_DB, max(d.get(int(k), 0.0), db))
    return d


def livello(f):
    import array, math
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'aformat=sample_rates=48000:channel_layouts=mono', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    x = array.array('h'); x.frombytes(raw[:len(raw) // 2 * 2])
    b = []
    for i in range(0, max(1, len(x) - 19200), 4800):
        z = x[i:i + 19200]; e = sum(v * v for v in z) / max(1, len(z))
        b.append(10 * math.log10(e / 32768 ** 2 + 1e-12))
    b.sort(); picco = max((abs(v) for v in x), default=1) / 32768
    return b[min(len(b) - 1, int(0.9 * (len(b) - 1) + 0.5))], 20 * math.log10(picco + 1e-9)


SEGNO_LIVELLA = '.livellate.json'   # 25/12 (Orchestratore): impronte delle prese gia livellate, cosi un secondo giro non le alza di nuovo


def impronte(cop, voce):
    import hashlib
    n = sum(len(s.get('frasi', [])) for s in cop['scene'])
    return {f'f-{i}.wav': hashlib.sha256(open(os.path.join(voce, f'f-{i}.wav'), 'rb').read()).hexdigest() for i in range(n)}


def livella(cop, voce):
    """Idempotente (25/12): con il segno, solo le prese con l impronta cambiata o nuova (presa copiata sopra) ricevono il guadagno, con
    la mediana della scena misurata sulle prese di adesso; le altre restano intatte, mai un secondo guadagno (audit). Segno illeggibile:
    tutte le prese come prima volta."""
    sg = os.path.join(voce, SEGNO_LIVELLA); solo = None
    if os.path.exists(sg):
        try: vecchie = json.load(open(sg))
        except Exception: vecchie = {}; print('audio: livella: segno illeggibile, tutte le prese livellate', flush=True)
        if vecchie:
            ora = impronte(cop, voce); solo = {int(k[2:-4]) for k, v in ora.items() if vecchie.get(k) != v}
            if not solo: return ['prese gia livellate (segno con le stesse impronte), nessun guadagno in piu']
            print(f'audio: livella: segno presente, livellate solo le prese cambiate {sorted(i + 1 for i in solo)}', flush=True)
    righe = livella_prese(cop, voce, solo)
    json.dump(impronte(cop, voce), open(sg, 'w'))
    return righe


def livella_prese(cop, voce, solo=None):
    righe, n = [], 0
    for s in cop['scene']:
        idx = list(range(n, n + len(s.get('frasi', [])))); n += len(idx)
        if len(idx) < 2: continue
        L_ = {i: livello(os.path.join(voce, f'f-{i}.wav')) for i in idx}
        med = sorted(v[0] for v in L_.values())[len(idx) // 2]
        # se una frase piu bassa non puo salire (picco), la fascia scende: le piu forti si abbassano (23/12 notte, guadagni fermi a +0,5)
        su = {i: min(LIVELLA_MAX, -1.0 - L_[i][1]) for i in idx}
        med = min([med] + [L_[i][0] + su[i] + LIVELLA_DB for i in idx if L_[i][0] < med - LIVELLA_DB])
        for i in idx:
            v, pk = L_[i]; d = v - med
            if abs(d) <= LIVELLA_DB or (solo is not None and i not in solo): continue
            g = -(d - LIVELLA_DB) if d > 0 else (-d - LIVELLA_DB)
            g = max(-LIVELLA_MAX, min(LIVELLA_MAX, g, -1.0 - pk))
            if abs(g) < 0.1: continue
            f = os.path.join(voce, f'f-{i}.wav')
            subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', f, '-af', f'volume={g:.2f}dB', '-c:a', 'pcm_s16le', f + '.l.wav'], check=True)
            os.replace(f + '.l.wav', f)
            fo = os.path.join(voce, f'orig-{i}.wav')   # lo stesso guadagno alla presa prima di adeclick: la misura confronta solo adeclick
            if os.path.exists(fo):
                subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', fo, '-af', f'volume={g:.2f}dB', '-c:a', 'pcm_s16le', fo + '.l.wav'], check=True); os.replace(fo + '.l.wav', fo)
            righe.append(f'frase {i + 1}: livello {v:.1f} dB, mediana della scena {med:.1f}, guadagno {g:+.1f} dB')
    return righe


def main(cop_f, voce, musica, out):
    cop = json.load(open(cop_f, encoding='utf-8'))
    taglia(cop, voce)
    for r in livella(cop, voce): print('audio: livella ' + r, flush=True)   # 24/12: giunture fra prese con volume diverso
    os.makedirs(out, exist_ok=True)
    T = tempi(cop, voce)
    brani = []
    for nome in cop['musica'][:1]:   # un brano solo, in loop
        f = os.path.join(musica, nome + '.mp3'); j = json.load(open(os.path.join(musica, nome + '.json')))
        if not os.path.exists(f): continue
        da = float(j.get('da', 0)); brani.append({'nome': nome, 'f': f, 'da': da, 'len': durata(f) - da - 1, 'gain': LETTO - lufs(f, da + 10, 60), 'bpm': float(j.get('bpm', 120))})
    seg = []
    if brani:   # copie dello stesso brano, lunghe un numero intero di battute, unite con acrossfade di BATTUTE battute
        b = brani[0]; bat = 4 * 60 / b['bpm']; L = int(b['len'] / bat) * bat; X = BATTUTE * bat
        giri = 1
        while giri * (L - X) + X < T['dur'] + 1: giri += 1
        seg = [(b, L, X, giri)]
    T['musica'] = [{'brano': b['nome'], 'giri': g, 'loop': round(L, 2), 'incrocio': round(X, 2)} for b, L, X, g in seg]
    T['brani_voluti'] = 1
    # cuciture del loop (23/12, audit): inizio di ogni incrocio fra un giro e il successivo, per il controllo del mix
    T['cuciture'] = [round(k * (L - X), 3) for b, L, X, g in seg for k in range(1, g)]
    json.dump(T, open(os.path.join(out, 'tempi.json'), 'w'), indent=1)
    clip = [os.path.join(voce, f'f-{n}.wav') for n in range(len(T['frasi']))]
    # 24/12 (audit, scatto a 3:16.60 dell esempio, 2,9 s dalla fine, 20 dB sopra le tracce): loudnorm dinamico guarda 3 s avanti e
    # alla fine del flusso cambia il guadagno di colpo. Silenzio in coda (dopo la dissolvenza) prima di loudnorm e taglio dopo: il
    # salto cade nel silenzio tolto
    # Nota di audit: il collaudo di f338229 su main (run 51566768610) era rosso solo per lo spigolo di loudnorm all esempio a 3:16.60
    # (30.5 dB, nato nel mix, tracce 7.9); unito lo stesso con l OK di audit
    CODA_LN = f'apad=pad_dur={CODA_LN_S},loudnorm=I=-14:TP=-2.0,atrim=0:{T["dur"]}'
    ing, fc = [], ''
    for j, f in enumerate(clip):
        ing += ['-i', f]; fc += f'[{j}]adelay={round(T["frasi"][j]["start"] * 1000)}:all=1[s{j}];'
    n = len(clip)
    fc += ''.join(f'[s{j}]' for j in range(n)) + f'amix=inputs={n}:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur={T["dur"]}[v];'
    if seg:
        b, L, X, giri = seg[0]
        for k in range(giri): ing += ['-ss', str(b['da']), '-t', f'{L:.3f}', '-i', b['f']]
        cat = f'[{n}]aformat=sample_rates=48000:channel_layouts=stereo[c0];'
        for k in range(1, giri):
            cat += f'[{n + k}]aformat=sample_rates=48000:channel_layouts=stereo[i{k}];[c{k - 1}][i{k}]acrossfade=d={X:.3f}:c1=qsin:c2=qsin[c{k}];'
        lv = {k: db for k, db in sorted(livelli_giu(cop, os.environ.get('MUSICA_GIU', '')).items()) if 1 <= k <= len(T['frasi'])}
        # rampe lunghe in proporzione ai dB (24/12, video lungo 51621597095: 10 dB in 1,5 s davano salti di 6,7 e 7,4 dB fra due secondi
        # vicini al controllo del letto, soglia 6): pendenza sempre quella dei 4 dB in GIU_RAMPA, circa 2,7 dB al secondo
        S = [f"{1 - 10 ** (-db / 20):.4f}*clip((t-{T['frasi'][k - 1]['start'] - rampa(db):.3f})/{rampa(db):.3f},0,1)*clip(({T['frasi'][k - 1]['start'] + T['frasi'][k - 1]['dur'] + rampa(db):.3f}-t)/{rampa(db):.3f},0,1)"
             for k, db in lv.items()]
        piu = S[0] if S else ''
        for s_ in S[1:]: piu = f'max({piu},{s_})'   # frasi vicine non sommano: vale la piu profonda, mai oltre GIU_MAX_DB
        giu_f = f",volume='1-{piu}':eval=frame" if S else ''
        if S: print('audio: musica piu bassa sotto le frasi ' + ', '.join(f'{k} di {db:.0f} dB' for k, db in lv.items()), flush=True)
        fc += cat + f'[c{giri - 1}]volume={b["gain"]:.2f}dB{giu_f},afade=t=in:d={DISS_IN},afade=t=out:st={T["dur"] - DISS_OUT:.3f}:d={DISS_OUT},apad=whole_dur={T["dur"]},atrim=0:{T["dur"]},asplit=2[mu][letto];'
        tr = tenuta(T['frasi']); ck = os.path.join(out, 'chiave.wav'); chiave(tr, T['dur'], ck); ing += ['-i', ck]
        print(f'audio: musica giu fino alla fine delle frasi piu {TIENI_S} s, {len(tr)} tratti (pause sotto {TIENI_PAUSA} s unite)', flush=True)
        fc += f'[{n + giri}]aformat=sample_rates=48000:channel_layouts=stereo[tk];'
        fc += '[v]asplit=3[v1][v2][v3];[v1][tk]amix=inputs=2:normalize=0:duration=first[key];'
        fc += '[mu][key]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=700:makeup=1,asplit=2[md][mm];'
        fc += f'[md][v2]amix=inputs=2:normalize=0:duration=first,atrim=0:{T["dur"]},{CODA_LN}[out]'
    else:
        fc += f'[v]asplit=2[v2][v3];[v2]atrim=0:{T["dur"]},{CODA_LN}[out]'
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ing + ['-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'audio.wav'),
                    '-map', '[v3]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'voce-sola.wav')]
                   + (['-map', '[mm]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'musica.wav'),
                      '-map', '[letto]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'letto.wav')] if seg else []), check=True)
    normalizza(os.path.join(out, 'audio.wav'))
    if os.path.exists(os.path.join(out, 'chiave.wav')): os.remove(os.path.join(out, 'chiave.wav'))   # serve solo al mix
    if seg:   # il brano originale, un giro solo e senza loop, con lo stesso guadagno: il controllo confronta le cuciture con questo
        b, L, X, giri = seg[0]
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(b['da']), '-t', f'{L:.3f}', '-i', b['f'], '-af', f'volume={b["gain"]:.2f}dB,aformat=sample_rates=48000:channel_layouts=stereo',
                        '-c:a', 'pcm_s16le', os.path.join(out, 'brano.wav')], check=True)
    print(f'audio: {T["dur"]:.1f} s, {n} frasi, musica ' + ', '.join(f'{m["brano"]} in loop ({m["giri"]} giri da {m["loop"]} s, incrocio {m["incrocio"]} s)' for m in T['musica']), flush=True)


def prova_tempi():
    """Prese finte (toni): voce che comincia e finisce dove dicono gli inizi, taglio una volta sola, numeri che non tornano fermano."""
    import tempfile
    d = tempfile.mkdtemp(); presa = ((0.5, 0.2, 1.2), (0.6, 0.02, 0.58), (1.5, 0.1, 1.47))
    for n, (dur, _, _) in enumerate(((1.5, 0, 0), (0.6, 0, 0), (1.5, 0, 0))):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'sine=f=300:r=24000:d={dur}', '-c:a', 'pcm_s16le', os.path.join(d, f'f-{n}.wav')], check=True)
    cop = {'scene': [{'tipo': 'titolo', 'frasi': ['a.']}, {'tipo': 'capitolo'}, {'tipo': 'finale', 'frasi': ['b.', 'c.']}], 'inizi': [[0, 0.2, 1.2], [2.55, 0.02, 0.58], [3.46, 0.1, 1.47]]}
    taglia(cop, d); taglia(cop, d); T = tempi(cop, d)
    assert [f['voce'] for f in T['frasi']] == [[0.3, 1.3], [2.85, 3.41], [3.76, 5.13]] and T['dur'] == 11.13, T
    assert [f['start'] for f in T['frasi']] == [0.27, 2.83, 3.73] and all(abs(f['dur'] - x) < 0.005 for f, x in zip(T['frasi'], (1.09, 0.6, 1.43))), T['frasi']
    assert T['scene'] == [{'start': 0.3, 'dur': 1.0}, {'start': 1.3, 'dur': 1.55}, {'start': 2.85, 'dur': 8.28}], T['scene']
    os.remove(os.path.join(d, SEGNO_TAGLIO))
    for cattivi in ([[0, 0.2, 3.0], [4, 0, 0.5], [5, 0, 0.5]], [[0, 0, 1.0], [0.5, 0, 0.5], [5, 0, 0.5]], [[0, 0, 1.0]]):
        try: taglia(dict(cop, inizi=cattivi), d); tempi(dict(cop, inizi=cattivi), d)
        except SystemExit: pass
        else: raise AssertionError('tempi sbagliati passati')
        if os.path.exists(os.path.join(d, SEGNO_TAGLIO)): os.remove(os.path.join(d, SEGNO_TAGLIO))
    print('prova dei tempi fissi: ok', flush=True)


def prova_vari():
    """Prese finte con testa e coda diverse: la pausa sentita e quella di pause5, mai una presa sopra l altra; senza metodo 5 i tempi di sempre."""
    import tempfile, pause5 as P
    d = tempfile.mkdtemp(); presa = ((0.06, 1.0, 0.1), (0.06, 1.2, 0.35), (0.1, 0.8, 0.6), (0.06, 1.0, 0.2))
    for n, (a, v, z) in enumerate(presa):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'sine=f=300:r=48000:d={v}', '-af', f'adelay={round(a * 1000)}:all=1,apad=pad_dur={z}', '-c:a', 'pcm_s16le', os.path.join(d, f'f-{n}.wav')], check=True)
    testi = ['Il prezzo cambia su ogni canale di vendita.', 'Quale e quello giusto per chi compra?', 'Nessuno dei due.', 'Ecco come si comincia a sistemare.']
    cop = {'scene': [{'tipo': 'titolo', 'frasi': testi[:3]}, {'tipo': 'capitolo'}, {'tipo': 'finale', 'frasi': testi[3:]}]}
    T, V = tempi(cop, d), tempi(dict(cop, metodo=5), d); fr = V['frasi']; ini = [f['start'] + p[0] for f, p in zip(fr, presa)]; fin = [i + p[1] for i, p in zip(ini, presa)]
    assert abs(T['frasi'][1]['start'] - T['frasi'][0]['start'] - T['frasi'][0]['dur'] - PAUSA_PUNTO) < 0.002, T
    p1 = P.pausa(testi[0], testi[1]); p2 = P.pausa(testi[1], testi[2], p1); assert abs(ini[1] - fin[0] - p1) < 0.03 and abs(ini[2] - fin[1] - p2) < 0.03, (ini, fin, p1, p2)
    assert all(b['start'] - a['start'] - a['dur'] >= P.STACCO - 0.002 for a, b in zip(fr, fr[1:]))
    s = V['scene']; assert all(abs(a['start'] + a['dur'] - b['start']) < 0.003 for a, b in zip(s, s[1:])) and abs(s[-1]['start'] + s[-1]['dur'] - V['dur']) < 0.003 and s[2]['start'] == fr[3]['start'], V
    C = tempi(dict(cop, metodo=5, cartello=1.8), d); assert C['frasi'] == fr and C['dur'] == V['dur'] and C['scene'][1] == dict(s[1], dur=1.8) and abs(C['scene'][2]['start'] - s[1]['start'] - 1.8) < 0.002 and abs(C['scene'][2]['start'] + C['scene'][2]['dur'] - V['dur']) < 0.003, C   # cartello corto: stessa voce, stessa durata
    print('prova delle pause della voce nuova: ok', flush=True)


def prova():
    assert livelli_giu({}, '') == {} and livelli_giu({'musica_giu': [3]}, '') == {3: GIU_DB}
    assert livelli_giu({}, '32,21:7') == {32: GIU_DB, 21: 7.0} and livelli_giu({'musica_giu': [5]}, '5:10,5:7, x:3,6:15') == {5: 10.0, 6: GIU_MAX_DB}
    assert rampa(4) == GIU_RAMPA and rampa(2) == GIU_RAMPA and abs(rampa(10) - 3.75) < 1e-9
    print('prova dei gradini della musica: ok', flush=True)
    prova_tempi(); prova_vari()
    fr = [{'start': 1.0, 'dur': 1.0}, {'start': 2.4, 'dur': 1.0}, {'start': 5.0, 'dur': 1.0}, {'start': 6.7, 'dur': 0.5}]
    t_ = tenuta(fr); assert [(round(x, 3), round(y, 3)) for x, y in t_] == [(1.6, 2.4), (3.0, 3.55), (5.6, 6.15), (6.8, 7.35)], t_
    import math, tempfile, wave; p = os.path.join(tempfile.mkdtemp(), 'k.wav'); chiave([(0.5, 1.0)], 2.0, p); w = wave.open(p)
    import array; a = array.array('h', w.readframes(w.getnframes())); w.close(); os.remove(p)
    rms = lambda i, j: (sum(x * x for x in a[i:j]) / (j - i)) ** 0.5 / 32767
    assert abs(20 * math.log10(rms(24000, 48000)) - TIENI_DB) < 0.1 and rms(0, 23900) == 0 and rms(48100, 96000) == 0
    print('prova della musica giu fino alla fine della frase: ok (pause sotto 0,6 s unite, tono a TIENI_DB solo nei tratti)', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    main(*sys.argv[1:5])
