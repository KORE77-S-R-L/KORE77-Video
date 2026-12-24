"""
Prototipo dei video lunghi (23/12): tempi del montaggio dalla durata vera delle frasi e colonna sonora (voce di Dino sopra un
letto musicale di UN brano in loop (Dino, 23/12: la musica non deve cambiare di continuo), abbassato sotto la voce, -14 LUFS come i reel).

  python tutorial/audio.py tutorial/copione.json voce/ video/musica/ uscita/
Scrive uscita/tempi.json, uscita/audio.wav (mix finale), uscita/voce-sola.wav e uscita/musica.wav (la musica gia abbassata sotto
la voce, prima del volume finale: per misurare di quanto la voce sta sopra la musica) e uscita/letto.wav (il brano in loop prima di
abbassarlo, per il controllo dei salti).
"""
import sys, os, re, json, subprocess, shutil

LEAD, PAUSA, PAUSA_PUNTO, RESPIRO, CAPITOLO, CODA = 0.8, 0.35, 0.5, 0.6, 2.8, 4.5
PAUSA_DOMANDA = 0.9   # dopo una domanda una pausa piu lunga: attesa prima della risposta (Dino, 23/12: ritmo piu vario)
LETTO = -27.0      # LUFS della musica da sola: letto sotto la voce (le frasi escono da voce.py a -16)
GIU_DB, GIU_RAMPA = 4.0, 1.5   # 23/12 sera, audit: musica piu bassa sotto le frasi del copione in musica_giu (rilette male con la musica)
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


def tempi(cop, voce):
    t, scene, frasi, n = LEAD, [], [], 0
    for s in cop['scene']:
        if s['tipo'] == 'capitolo':
            scene.append({'start': round(t, 3), 'dur': CAPITOLO}); t += CAPITOLO; continue
        st = t
        for f in s.get('frasi', []):
            d = durata(os.path.join(voce, f'f-{n}.wav'))
            frasi.append({'start': round(t, 3), 'dur': round(d, 3)})
            t += d + (PAUSA_DOMANDA if f.rstrip().endswith('?') else PAUSA_PUNTO if f.rstrip().endswith(('.', '!')) else PAUSA); n += 1
        t += RESPIRO
        if s['tipo'] == 'finale': t += CODA
        scene.append({'start': round(st, 3), 'dur': round(t - st, 3)})
    return {'dur': round(t, 3), 'scene': scene, 'frasi': frasi}


# click dentro le frasi (23/12 sera, dopo l ascolto di Dino): picco sopra 6 kHz in blocchi di 0,5 ms contro la mediana dei 41 blocchi
# vicini, fuori dai primi 60 ms dall attacco e dagli ultimi 30 ms. Le registrazioni vere di Dino (campione tenuto, 17 tratti)
# arrivano a 39,2 dB: oltre CLICK_MAX la frase passa da adeclick di ffmpeg, che toglie solo gli impulsi brevi.
CLICK_MAX = 45.2
PAV_HF = 10 ** (-70 / 20)


def click_interno(f):
    import array, math
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'aformat=sample_rates=48000:channel_layouts=mono,highpass=f=6000:poles=2,highpass=f=6000:poles=2',
                          '-f', 's16le', '-'], capture_output=True, check=True).stdout
    h = array.array('h'); h.frombytes(raw[:len(raw) // 2 * 2])
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'aformat=sample_rates=48000:channel_layouts=mono', '-f', 's16le', '-'], capture_output=True, check=True).stdout
    x = array.array('h'); x.frombytes(raw[:len(raw) // 2 * 2])
    w = 24; n = len(h) // w
    if n < 200: return 0.0, 0.0
    P = [max(abs(v) for v in h[j * w:(j + 1) * w]) / 32768 for j in range(n)]
    Q = [math.sqrt(sum(v * v for v in h[j * w:(j + 1) * w]) / w) / 32768 for j in range(n)]
    soglia = 32768 * 10 ** (-50 / 20); k0 = next((i for i, v in enumerate(x) if abs(v) > soglia), 0) // w
    da, a = k0 + int(0.06 * 48000 / w), n - int(0.03 * 48000 / w)
    best, tb = -99.0, 0.0
    for j in range(max(da, 20), min(a, n - 20)):
        if Q[j] <= 1e-4: continue
        loc = max(sorted(Q[j - 20:j + 21])[20], PAV_HF)   # pavimento: senza alte frequenze attorno (toni del collaudo) il rapporto non vale
        v = 20 * math.log10((P[j] + 1e-9) / (loc + 1e-9))
        if v > best: best, tb = v, j * w / 48000
    return best, tb


def togli_click(voce, n):
    """Le frasi con un click oltre CLICK_MAX passano da adeclick (in place) e si rimisurano; ritorna le righe per il log."""
    righe = []
    for i in range(n):
        f = os.path.join(voce, f'f-{i}.wav'); v, t = click_interno(f)
        if v <= CLICK_MAX: continue
        shutil.copyfile(f, os.path.join(voce, f'orig-{i}.wav'))   # la presa prima di adeclick: la misura confronta voce e spettro (audit)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', 'adeclick', '-c:a', 'pcm_s16le', f + '.d.wav'], check=True)
        os.replace(f + '.d.wav', f); v2, _ = click_interno(f)
        righe.append(f'frase {i + 1}: click {v:.1f} dB a {t:.2f} s, dopo adeclick {v2:.1f}')
    return righe


# volume fra frasi vicine (23/12 notte, misura di B: giunture 7-8, 18-19, 19-20, 24-25 oltre 3,5 dB). Stessa misura della giuntura
# (90 percentile dei livelli su 0,4 s): nella stessa scena una frase lontana piu di LIVELLA_DB dalla mediana della scena torna al
# bordo di quella fascia, con il guadagno limitato dal picco (-1 dBFS) e al massimo LIVELLA_MAX. Un guadagno, nessuna compressione.
LIVELLA_DB, LIVELLA_MAX = 1.5, 5.0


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


def livella(cop, voce):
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
            if abs(d) <= LIVELLA_DB: continue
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


# frase rifatta allungata alla durata della presa che sostituisce (24/12, audit: frase 2 di B da 4,4 a 4,7 s): la linea del tempo,
# il brano sotto le frasi e i pezzi dell avatar restano quelli del run di prima. In coda silenzio vero (campioni a zero), come le
# pause fra le frasi, che nel mix sono silenzio sotto la musica. Il workflow scrive lungo-N.txt (campioni della presa sostituita).
def allunga(voce):
    import wave
    righe = []
    for g in sorted(x for x in os.listdir(voce) if re.fullmatch(r'lungo-\d+\.txt', x)):
        i = int(g[6:-4]); n = int(open(os.path.join(voce, g)).read().strip())
        for f in (os.path.join(voce, f'f-{i}.wav'), os.path.join(voce, f'orig-{i}.wav')):
            if not os.path.exists(f): continue
            w = wave.open(f, 'rb'); p = w.getparams(); dati = w.readframes(p.nframes); w.close()
            if p.nframes >= n: righe.append(f'frase {i + 1}: {p.nframes} campioni, gia lunga almeno {n}'); continue
            # 24/12, audit: niente silenzio in coda (pausa 2-3 la piu lunga del video, gradino a fine presa), la frase rallentata con atempo
            r = p.nframes / n
            subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', f, '-af', f'atempo={r:.6f},apad=whole_len={n},atrim=end_sample={n}',
                            '-ar', str(p.framerate), '-ac', str(p.nchannels), '-c:a', 'pcm_s16le', f + '.t.wav'], check=True)
            os.replace(f + '.t.wav', f)
            w = wave.open(f, 'rb'); m = w.getnframes(); w.close()
            if m != n: raise SystemExit(f'allunga: {os.path.basename(f)} {m} campioni invece di {n}')
            righe.append(f'{os.path.basename(f)}: da {p.nframes / p.framerate:.3f} a {n / p.framerate:.3f} s, rallentata a {r:.3f}')
    return righe


def pause(cop, voce, T):
    """Pausa vera fra frasi vicine della stessa scena: spazio del montaggio + silenzio in coda e in testa alle prese (sotto -45 dB)."""
    import array, math
    def bordi(f):
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'aformat=sample_rates=48000:channel_layouts=mono', '-f', 's16le', '-'], capture_output=True, check=True).stdout
        x = array.array('h'); x.frombytes(raw[:len(raw) // 2 * 2]); s = 32768 * 10 ** (-45 / 20)
        a = next((k for k, v in enumerate(x) if abs(v) > s), len(x)); z = next((k for k in range(len(x) - 1, -1, -1) if abs(x[k]) > s), 0)
        return a / 48000, (len(x) - 1 - z) / 48000
    pause.bordi = bordi
    B, out, n = {}, [], 0
    for s in cop['scene']:
        idx = list(range(n, n + len(s.get('frasi', [])))); n += len(idx)
        for i in idx[:-1]:
            for k in (i, i + 1):
                if k not in B: B[k] = bordi(os.path.join(voce, f'f-{k}.wav'))
            sp = T['frasi'][i + 1]['start'] - T['frasi'][i]['start'] - T['frasi'][i]['dur']
            out.append((i + 1, round(sp + B[i][1] + B[i + 1][0], 2)))
    return out


def prova_allunga():
    """Con ffmpeg, senza librerie: durata esatta al campione, presa rallentata e non allungata con il silenzio (coda non a zero)."""
    import wave, tempfile, math, random
    d = tempfile.mkdtemp(); f = os.path.join(d, 'f-1.wav'); random.seed(1)
    orig = bytes(b for _ in range(24000) for b in int(random.uniform(-3000, 3000)).to_bytes(2, 'little', signed=True))
    w = wave.open(f, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(orig); w.close()
    open(os.path.join(d, 'lungo-1.txt'), 'w').write('31200\n')
    allunga(d)
    w = wave.open(f, 'rb'); n = w.getnframes(); x = w.readframes(n); w.close()
    assert n == 31200, n
    coda = [int.from_bytes(x[k:k + 2], 'little', signed=True) for k in range(len(x) - 4800, len(x) - 1200, 2)]
    rms = math.sqrt(sum(v * v for v in coda) / len(coda)) / 32768
    assert 20 * math.log10(rms + 1e-12) > -40, rms   # rumore della presa fino in fondo: rallentata, non silenzio aggiunto
    assert allunga(d) == ['frase 2: 31200 campioni, gia lunga almeno 31200']   # una seconda volta non cambia nulla
    print('prova di allunga: ok', flush=True)


def main(cop_f, voce, musica, out):
    cop = json.load(open(cop_f, encoding='utf-8'))
    os.makedirs(out, exist_ok=True)
    nf = sum(len(s.get('frasi', [])) for s in cop['scene'])
    for r in allunga(voce): print('audio: allunga ' + r, flush=True)
    for r in togli_click(voce, nf): print('audio: ' + r, flush=True)
    for r in livella(cop, voce): print('audio: livella ' + r, flush=True)
    T = tempi(cop, voce)
    pa = pause(cop, voce, T)
    # velocita (24/12, audit): sillabe al secondo di parlato (senza il silenzio in testa e in coda), posto dal piu lento
    testi = [x for s in cop['scene'] for x in s.get('frasi', [])]; vel = []
    for i, tx in enumerate(testi):
        b = pause.bordi(os.path.join(voce, f'f-{i}.wav')); sill = len(re.findall(r'[aeiouàèéìíòóùú]+', tx.lower()))
        vel.append(sill / max(0.3, T['frasi'][i]['dur'] - b[0] - b[1]))
    ordine = sorted(range(len(vel)), key=lambda k: vel[k])
    print(f'audio: velocita sillabe al secondo mediana {sorted(vel)[len(vel) // 2]:.2f}, min {min(vel):.2f}, max {max(vel):.2f}', flush=True)
    for g in os.listdir(voce):
        if re.fullmatch(r'lungo-\d+\.txt', g):
            k = int(g[6:-4]); print(f'audio: velocita della frase allungata {k + 1}: {vel[k]:.2f} sillabe al secondo, posto {ordine.index(k) + 1} su {len(vel)} dal piu lento', flush=True)
    if pa:
        v = sorted(p for _, p in pa); lunghe = sorted(pa, key=lambda x: -x[1])[:3]
        print(f'audio: pause fra frasi della stessa scena {len(v)}, mediana {v[len(v) // 2]:.2f} s, massimo {v[-1]:.2f} s; le piu lunghe: ' + ', '.join(f'{a}-{a + 1} {p:.2f} s' for a, p in lunghe), flush=True)
        for a, p in pa:
            if a in [int(g[6:-4]) + 1 for g in os.listdir(voce) if re.fullmatch(r'lungo-\d+\.txt', g)]: print(f'audio: pausa dopo la frase allungata {a}: {a}-{a + 1} {p:.2f} s, posto {v.index(p) + 1} su {len(v)}', flush=True)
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
        giu = [T['frasi'][k - 1] for k in cop.get('musica_giu', []) if 1 <= k <= len(T['frasi'])]
        g = 1 - 10 ** (-GIU_DB / 20); R_ = GIU_RAMPA
        S = '+'.join(f"clip((t-{f['start'] - R_:.3f})/{R_},0,1)*clip(({f['start'] + f['dur'] + R_:.3f}-t)/{R_},0,1)" for f in giu)
        giu_f = f",volume='1-{g:.4f}*min(1,{S})':eval=frame" if giu else ''   # rampe di mezzo secondo, niente salti nella musica
        if giu: print(f'audio: musica {GIU_DB:.0f} dB piu bassa sotto le frasi {cop["musica_giu"]}', flush=True)
        fc += cat + f'[c{giri - 1}]volume={b["gain"]:.2f}dB{giu_f},afade=t=in:d=0.8,afade=t=out:st={T["dur"] - 4.5:.3f}:d=4.5,apad=whole_dur={T["dur"]},atrim=0:{T["dur"]},asplit=2[mu][letto];'
        fc += '[v]asplit=3[v1][v2][v3];[mu][v1]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=700:makeup=1,asplit=2[md][mm];'
        fc += f'[md][v2]amix=inputs=2:normalize=0:duration=first,atrim=0:{T["dur"]},loudnorm=I=-14:TP=-2.0[out]'
    else:
        fc += f'[v]asplit=2[v2][v3];[v2]atrim=0:{T["dur"]},loudnorm=I=-14:TP=-2.0[out]'
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ing + ['-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'audio.wav'),
                    '-map', '[v3]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'voce-sola.wav')]
                   + (['-map', '[mm]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'musica.wav'),
                      '-map', '[letto]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'letto.wav')] if seg else []), check=True)
    normalizza(os.path.join(out, 'audio.wav'))
    if seg:   # il brano originale, un giro solo e senza loop, con lo stesso guadagno: il controllo confronta le cuciture con questo
        b, L, X, giri = seg[0]
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(b['da']), '-t', f'{L:.3f}', '-i', b['f'], '-af', f'volume={b["gain"]:.2f}dB,aformat=sample_rates=48000:channel_layouts=stereo',
                        '-c:a', 'pcm_s16le', os.path.join(out, 'brano.wav')], check=True)
    print(f'audio: {T["dur"]:.1f} s, {n} frasi, musica ' + ', '.join(f'{m["brano"]} in loop ({m["giri"]} giri da {m["loop"]} s, incrocio {m["incrocio"]} s)' for m in T['musica']), flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova_allunga(); sys.exit(0)
    main(*sys.argv[1:5])
