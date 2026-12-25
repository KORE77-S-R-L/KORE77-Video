"""Scatti nati dopo le tracce (24/12, Orchestratore: Dino ha sentito "qualche click strano" nel tutorial A con le prese tutte sotto
il tetto). La voce montata e il letto musicale li controlla gia controllo_mix.py (job audio); qui si guarda cio che viene dopo, su
tutta la durata e quindi anche sulle giunture, con la STESSA misura di voce.py scatto() (blocchi di 2 ms, picco oltre 6 kHz contro
il piu forte dei blocchi da 4 a 8 ms prima e dopo, tetto V.SCATTO_MAX):
  - il mix (audio.wav: voce e musica sommate, volume finale): scatto oltre il tetto dove ne la voce sola ne la musica sola (allo
    stesso livello, +-VICINI blocchi) arrivano a tetto - MARGINE_DB. Un attacco di consonante o un colpo del brano stanno gia
    nelle tracce e non contano; il ricampionamento di loudnorm alza di circa 6 dB gli spigoli gia presenti (collaudo 51534507246,
    toni sintetici dell esempio), per questo il confronto e con il tetto e non con il valore della traccia. 24/12: regola rimessa
    (revert di 6952699, audit): lo scatto a 3:16.60 dell esempio (30,2 dB nel collaudo 51557761053) e nato davvero nel mix, circa
    20 dB sopra le tracce; nei KO si stampa il valore delle tracce in quel punto;
  - la codifica (audio del video contro audio.wav): scatto oltre il tetto e oltre MARGINE_DB sopra il mix nello stesso punto.
RISCHIO APERTO (audit, 24/12): dove voce o musica stanno gia sopra tetto - MARGINE_DB (24 dB, consonanti forti e colpi del
brano) un click nato nel mix non si vede, a qualsiasi altezza; nessun altro controllo automatico lo prende. Condizione per spegnere
il DRY-RUN dei video lunghi: almeno un video vero ascoltato per intero prima. I click nati nella voce li prendono voce.py (presa
rifatta), misura_tutorial.py (frase) e controllo_mix.py (voce montata, anche fra le frasi, e cuciture del loop).
24/12 sera (reel-linkedin, audit): le prese rifinite partono gia dallo zero digitale dopo il taglio con il silenzio tenuto, e
anche il brano ha silenzi; senza musica sotto (inizio, fine, pause del brano) anche il mix e zero prima dell attacco: contro lo zero ogni attacco valeva 40-60 dB nella traccia della voce e copriva uno scatto vero
del mix li vicino. Ora il riferimento dei blocchi vicini ha un pavimento fisso, FONDO_DB nella banda misurata (oltre 6 kHz), uguale
per mix, tracce e video. Sotto il pavimento un click non conta come scatto: serve un picco oltre 6 kHz di almeno FONDO_DB + tetto.
Con il pavimento un click nel silenzio vero conta solo sopra circa -30 dBFS: per questo (audit) dove voce e musica sono tutte e due
in silenzio (picco sotto FONDO_DB, a tutta banda, per SILENZIO_INTORNO s prima e dopo) il mix e il video non devono superare SILENZIO_DB
nella banda oltre 6 kHz: se no KO "rumore nel silenzio".
Nel log solo tempi e numeri.
24/12 (video lungo 51597525680, scatto di 32,1 dB a 0:23.82 nato nella codifica AAC, mix 19,2): prima della misura finale --codifica
rifa l audio del video con altre impostazioni dell encoder AAC, misurate con la stessa regola, e tiene la prima senza scatti nati
nella codifica (o la migliore) con il picco sotto -1 dBFS; la misura finale controlla comunque il video tenuto.
  python tutorial/scatti_mix.py mix/ video.mp4        python tutorial/scatti_mix.py --prova
  python tutorial/scatti_mix.py --codifica mix/ muto.mp4 video.mp4"""
import sys, os, json, subprocess
import numpy as np, soundfile as sf
sys.path.insert(0, 'video'); import voce as V

MARGINE_DB, VICINI, SR = 6.0, 5, 48000
FONDO_DB = -60.0; FONDO = 10 ** (FONDO_DB / 20)   # pavimento del riferimento (24/12 sera, audit)
SILENZIO_DB, SILENZIO_INTORNO = -50.0, 0.06   # rumore nel silenzio delle tracce: KO sopra, oltre 6 kHz (24/12 sera, audit)
# impulsi nelle pause della voce (25/12, audit): SOLO AVVISO nel log, nessun KO finche non ci sono i valori di almeno 3 lunghi o 10
# reel. Blocchi da 10 ms nella banda 300-5500 Hz; pausa dove la mediana di 210 ms della voce-sola sta sotto PAUSA_DB; mediana con il
# pavimento PAVIMENTO_PAUSA (il silenzio digitale a -120 darebbe eccessi falsi); AVVISO_PAUSA primo valore indicativo (respiri del
# DRY-RUN 51704546963 fino a -23,7 dB, tic di bm3 a -12 misurato sul video finito)
PAUSA_DB, PAVIMENTO_PAUSA, AVVISO_PAUSA = -45.0, -90.0, -18.0


def leggi(p):
    """Audio mono a 48 kHz (anche da un mp4)."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-vn', '-ac', '1', '-ar', str(SR), '-c:a', 'pcm_f32le', '/tmp/sx.wav'], check=True)
    x, _ = sf.read('/tmp/sx.wav', dtype='float32'); os.remove('/tmp/sx.wav'); return x


def curva(x, fondo=0.0):
    """r di voce.py scatto() per ogni blocco (stessa formula, senza il ciclo): -inf nei primi e negli ultimi 30 blocchi. Con fondo il
    riferimento dei blocchi vicini non scende sotto fondo (24/12 sera); con 0 la formula di voce.py, identica."""
    from scipy.signal import butter, sosfilt
    w = SR // 500; h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=SR, output='sos'), x)); n = len(h) // w
    r = np.full(n, -np.inf)
    if n < 70: return r
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1)) + 1e-6
    j = np.arange(30, n - 30)
    lato = np.max(np.stack([Q[j - 4], Q[j - 3], Q[j - 2], Q[j + 2], Q[j + 3], Q[j + 4]]), axis=0)
    lato = np.maximum(lato, fondo)
    r[30:n - 30] = 20 * np.log10(np.maximum(P[30:n - 30], 1e-12) / lato); return r


def vicino(r, n):
    """Massimo di r entro +-VICINI blocchi, lungo n (le tracce possono differire di qualche blocco in coda)."""
    r = np.concatenate([r[:n], np.full(max(0, n - len(r)), -np.inf)])
    return np.max(np.stack([np.roll(r, k) for k in range(-VICINI, VICINI + 1)]), axis=0)


def elenco(k, r, dove, rif=None):
    out, ultimo = [], -1.0
    for j in k:
        t = j / 500
        if t - ultimo > 0.05: out.append((t, float(r[j]), dove, float(rif[j]) if rif is not None and j < len(rif) else float('nan')))
        ultimo = t
    return out


DIAG = {}


def scatti(video, mix, voce, musica):
    """Scatti nati nel mix o nella codifica: [(secondi, dB, 'mix' o 'codifica')], e lo scatto piu forte del video."""
    # tracce allo stesso livello del mix (il piano di 1e-6 di scatto() fa salire r col volume): mix = a voce + b musica, minimi quadrati
    L_ = min(len(mix), len(voce), len(musica)); A = np.stack([voce[:L_], musica[:L_]], axis=1).astype(np.float64)
    a, b = np.linalg.lstsq(A, mix[:L_].astype(np.float64), rcond=None)[0]
    ra = curva(mix, FONDO); n = len(ra); rt = np.maximum(vicino(curva(voce * np.float32(abs(a)), FONDO), n), vicino(curva(musica * np.float32(abs(b)), FONDO), n))
    nel_mix = elenco(np.where((ra > V.SCATTO_MAX) & (rt < V.SCATTO_MAX - MARGINE_DB))[0], ra, 'mix', rt)
    # il punto del mix piu alto dove le tracce restano sotto tetto - margine (il primo a diventare KO): nel log, per tarare (audit, 24/12)
    k = np.where(np.isfinite(ra[:len(rt)]) & (rt < V.SCATTO_MAX - MARGINE_DB))[0]
    DIAG['mix'] = (k[int(np.argmax(ra[k]))] / 500, float(ra[k].max()), float(rt[k[int(np.argmax(ra[k]))]])) if len(k) else None
    rx = curva(video, FONDO); m = len(rx); ram = vicino(ra, m)
    nella_cod = elenco(np.where((rx > V.SCATTO_MAX) & (rx > ram + MARGINE_DB))[0], rx, 'codifica', ram)
    fin = rx[np.isfinite(rx)]
    if not len(fin): return sorted(nel_mix + nella_cod), 0.0, None
    # dove sta lo scatto piu forte del video e quanto valgono li il mix e le tracce allo stesso livello (24/12, audit: 47,6 dB nel video
    # lungo 51541037304 con 0 scatti nati nel mix e nella codifica: senza il tempo non si poteva ascoltare)
    jm = int(np.argmax(np.where(np.isfinite(rx), rx, -np.inf)))
    forte = (jm / 500, float(rx[jm]), float(ram[jm]), float(vicino(rt, m)[jm]))   # rt: la piu forte delle due tracce allo stesso livello
    return sorted(nel_mix + nella_cod), float(fin.max()), forte


def silenzio(video, mix, voce, musica):
    """Rumore nel silenzio (24/12 sera, audit): blocchi da 2 ms dove voce e musica, allo stesso livello del mix, restano sotto FONDO_DB
    (picco a tutta banda) per SILENZIO_INTORNO s prima e dopo; li il picco oltre 6 kHz di mix e video non deve superare SILENZIO_DB.
    [(secondi, dBFS, 'mix' o 'video')] e il piu alto trovato nel silenzio (per tarare)."""
    from scipy.signal import butter, sosfilt
    L_ = min(len(mix), len(voce), len(musica), len(video)); w = SR // 500; n = L_ // w
    A = np.stack([voce[:L_], musica[:L_]], axis=1).astype(np.float64)
    a, b = np.linalg.lstsq(A, mix[:L_].astype(np.float64), rcond=None)[0]
    blocchi = lambda x: np.abs(x[:n * w]).reshape(n, w).max(axis=1)
    tr = np.maximum(blocchi(voce[:L_] * abs(a)), blocchi(musica[:L_] * abs(b))); k = int(SILENZIO_INTORNO * 500)
    tr = np.max(np.stack([np.roll(np.concatenate([tr, np.full(k, np.inf)]), s)[:n] for s in range(-k, k + 1)]), axis=0)   # bordi: non silenzio
    zitto = tr < FONDO; hp = butter(4, 6000, 'hp', fs=SR, output='sos'); out, alto = [], None
    DIAG['silenzio'] = (int(np.sum(np.diff(np.concatenate([[0], zitto.astype(np.int8)])) == 1)), float(zitto.sum()) / 500)   # tratti e secondi (audit)
    for x, nome in ((mix, 'mix'), (video, 'video')):
        h = blocchi(sosfilt(hp, x[:L_].astype(np.float64))); d = 20 * np.log10(np.maximum(h, 1e-12))
        if zitto.any():
            j = int(np.argmax(np.where(zitto, d, -np.inf))); alto = max(alto or (-999, 0, ''), (float(d[j]), j / 500, nome))
        out += [(t_, x_, nome) for t_, x_, _, _ in elenco(np.where(zitto & (d > SILENZIO_DB))[0], d, nome)]
    return sorted(out), alto


def pause(mix, voce):
    """Impulsi nelle pause della voce (25/12, solo avviso): per voce-sola e mix il blocco da 10 ms piu forte nella banda 300-5500 Hz
    dove la voce-sola tace, [(nome, dB, eccesso sulla mediana, secondi) o None], i tratti della voce-sola sopra AVVISO_PAUSA
    [(secondi, dB)] e i secondi di pausa misurati."""
    from scipy.signal import butter, sosfilt
    from scipy.ndimage import median_filter
    bp = butter(4, [300, 5500], 'bp', fs=SR, output='sos'); w = SR // 100; n = min(len(mix), len(voce)) // w
    lv = lambda x: 10 * np.log10(np.maximum((sosfilt(bp, x[:n * w].astype(np.float64)).reshape(n, w) ** 2).mean(axis=1), 1e-12))
    lvv, lvm = lv(voce), lv(mix); zitta = median_filter(lvv, size=21, mode='nearest') < PAUSA_DB; out = []
    for nome, l in (('voce-sola', lvv), ('mix', lvm)):
        if not zitta.any(): out.append(None); continue
        med = np.maximum(median_filter(l, size=21, mode='nearest'), PAVIMENTO_PAUSA); j = int(np.argmax(np.where(zitta, l, -np.inf)))
        out.append((nome, float(l[j]), float(l[j] - med[j]), j / 100))
    alti, ultimo = [], -1.0
    for j in np.where(zitta & (lvv > AVVISO_PAUSA))[0]:
        if j / 100 - ultimo > 0.05: alti.append((j / 100, float(lvv[j])))
        elif alti and lvv[j] > alti[-1][1]: alti[-1] = (alti[-1][0], float(lvv[j]))
        ultimo = j / 100
    return out, alti, float(zitta.sum()) / 100


def controlla(mix_d, video):
    vi, mi, vo, mu = leggi(video), leggi(os.path.join(mix_d, 'audio.wav')), leggi(os.path.join(mix_d, 'voce-sola.wav')), leggi(os.path.join(mix_d, 'musica.wav'))
    s, mx, fo = scatti(vi, mi, vo, mu); zs, za = silenzio(vi, mi, vo, mu)
    print(f'rumore nel silenzio delle tracce: ' + (f'piu alto {za[0]:.1f} dBFS oltre 6 kHz a {int(za[1] // 60)}:{za[1] % 60:05.2f} nel {za[2]}' if za else 'nessun silenzio')
          + f' (KO sopra {SILENZIO_DB:.0f}); tratti di silenzio misurati {DIAG["silenzio"][0]}, {DIAG["silenzio"][1]:.1f} s; KO {len(zs)}', flush=True)
    try:   # solo avviso: un errore qui non cambia il verdetto
        pp, alti, sec = pause(mi, vo); mm = lambda t: f'{int(t // 60)}:{t % 60:05.2f}'
        print(f'impulsi nelle pause della voce (solo avviso, nessun KO): pause {sec:.1f} s; ' + '; '.join(
            f'{p[0]} piu forte {p[1]:.1f} dB a {mm(p[3])} ({p[2]:+.1f} sulla mediana)' for p in pp if p) + f'; sopra {AVVISO_PAUSA:.0f} dB {len(alti)}', flush=True)
        for t_, x_ in alti[:10]: print(f'impulso nella pausa {x_:.1f} dB a {mm(t_)} (voce-sola, avviso)', flush=True)
    except Exception as e_:
        print(f'impulsi nelle pause della voce: non misurati ({type(e_).__name__})', flush=True)
    dove = f' a {int(fo[0] // 60)}:{fo[0] % 60:05.2f} (mix li {fo[2]:.1f}, tracce allo stesso livello {fo[3]:.1f})' if fo else ''
    print(f'scatti del video finito: piu forte {mx:.1f} dB{dove}; nati nel mix {sum(x[2] == "mix" for x in s)}, nella codifica '
          f'{sum(x[2] == "codifica" for x in s)} (tetto {V.SCATTO_MAX:.0f}, margine {MARGINE_DB:.0f} dB)', flush=True)
    if DIAG.get('mix'):
        t, x, r = DIAG['mix']; print(f'scatti del mix: piu alto dove le tracce restano sotto {V.SCATTO_MAX - MARGINE_DB:.0f} a {int(t // 60)}:{t % 60:05.2f}, '
                                    f'{x:.1f} dB (tracce {r:.1f} dB, KO sopra {V.SCATTO_MAX:.0f})', flush=True)
    return [f'scatto nel video a {int(t // 60)}:{t % 60:05.2f}: {x:.1f} dB, nato nel{"la" if d == "codifica" else ""} {d} '
            f'({"mix" if d == "codifica" else "tracce"} {r:.1f} dB)' for t, x, d, r in s] + \
           [f'rumore nel silenzio a {int(t // 60)}:{t % 60:05.2f}: {x:.1f} dBFS oltre 6 kHz nel {d} (voce e musica in silenzio)' for t, x, d in zs]


PROVE_COD = (('fast', '192k'), ('twoloop', '256k'), ('fast', '256k'), ('twoloop', '320k'))   # coder e bitrate AAC provati in ordine


def picco(p):
    """True peak dell audio di p in dBFS (ebur128 di ffmpeg, come codifica.sh e la misura finale)."""
    import re
    e = subprocess.run(['ffmpeg', '-nostats', '-i', p, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', e)[-1])


def nati_cod(video, mix, voce, musica, dove=None):
    """Scatti nati nella codifica nel video: quanti e il piu forte. Con dove (cartella del mix) stampa per ognuno i dati per la causa
    (audit 24/12: cercarla nel video, senza allargare il controllo): frame AAC da 1024 campioni e posizione nel frame, distanza dal
    confine di scena piu vicino (tempi.json), livello del mix in dBFS nei 20 ms attorno e picco del mix li."""
    c = [x for x in scatti(leggi(video), mix, voce, musica)[0] if x[2] == 'codifica']
    if dove and c:
        try: sc = [s['start'] for s in json.load(open(os.path.join(dove, 'tempi.json'))).get('scene', [])]
        except Exception: sc = []
        for t_, x_, _, r_ in c:
            i = int(t_ * SR); w = mix[max(0, i - SR // 50):i + SR // 50]
            lv = 20 * np.log10(max(float(np.sqrt(np.mean(w ** 2))), 1e-9)); pk = 20 * np.log10(max(float(np.max(np.abs(w))), 1e-9))
            ds = min((t_ - s for s in sc), key=abs, default=float('nan'))
            print(f'codifica: scatto a {int(t_ // 60)}:{t_ % 60:05.2f}, {x_:.1f} dB (mix {r_:.1f}): frame AAC {i // 1024} al campione {i % 1024}, '
                  f'confine di scena a {ds:+.2f} s, mix {lv:.1f} dBFS (picco {pk:.1f})', flush=True)
    return len(c), max((x[1] for x in c), default=0.0)


def ricodifica(mix_d, muto, video, prove=PROVE_COD):
    """Se nel video ci sono scatti nati nella codifica, rifa l audio da audio.wav con le impostazioni di prove e tiene la prima senza
    (o quella con meno scatti, poi piu bassa) con picco <= -1 dBFS; se nessuna prova e migliore resta il video com era. Torna quanti ne restano."""
    mix, voce, musica = (leggi(os.path.join(mix_d, f)) for f in ('audio.wav', 'voce-sola.wav', 'musica.wav'))
    n, x = nati_cod(video, mix, voce, musica, mix_d)
    print(f'codifica: scatti nati nella codifica {n}' + (f', piu forte {x:.1f} dB' if n else ''), flush=True)
    if not n: return 0
    tieni = (n, x, None)
    for i, (coder, br) in enumerate(prove):
        out = f'{video}.c{i}.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', muto, '-i', os.path.join(mix_d, 'audio.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
                        '-c:a', 'aac', '-aac_coder', coder, '-b:a', br, '-ar', '48000', '-movflags', '+faststart', out], check=True)
        n2, x2 = nati_cod(out, mix, voce, musica); p2 = picco(out)
        print(f'codifica: prova {i + 1} ({coder}, {br}): scatti {n2}' + (f', piu forte {x2:.1f} dB' if n2 else '') + f', picco {p2:.1f} dBFS', flush=True)
        if p2 <= -1.0 and (n2, x2) < tieni[:2]:
            if tieni[2]: os.remove(tieni[2])
            tieni = (n2, x2, out)
        else: os.remove(out)
        if tieni[0] == 0: break
    if tieni[2]: os.replace(tieni[2], video); print(f'codifica: rifatta, scatti nati nella codifica {tieni[0]}', flush=True)
    else: print('codifica: nessuna prova migliore, tenuta la prima', flush=True)
    return tieni[0]


def prova_codifica():
    """Un video con un click solo nell audio del video (come uno scatto nato nella codifica): ricodifica() lo rifa da audio.wav e il
    click sparisce; un video pulito resta com e."""
    import tempfile
    d = tempfile.mkdtemp(); t = np.arange(int(6 * SR)) / SR
    frase = lambda a, b: np.clip(np.minimum((t - a) / 0.02, (b - t) / 0.02), 0, 1)
    voce = (0.2 * np.sin(2 * np.pi * 180 * t) * (frase(0.5, 2.5) + frase(3.0, 5.5))).astype(np.float32)
    musica = (0.05 * np.sin(2 * np.pi * 220 * t) * np.clip(np.minimum(t / 0.05, (6 - t) / 0.05), 0, 1)).astype(np.float32)
    mix = (voce + musica) * np.float32(2.5)
    for nome, x in (('audio.wav', mix), ('voce-sola.wav', voce), ('musica.wav', musica)): sf.write(os.path.join(d, nome), x, SR, subtype='FLOAT')
    clic = 0.5 * np.sign(np.sin(np.arange(96) * 1.7)).astype(np.float32); m2 = mix.copy(); m2[int(1.5 * SR):int(1.5 * SR) + 96] += clic
    sf.write(os.path.join(d, 'rotto.wav'), m2, SR, subtype='FLOAT')
    muto, video = os.path.join(d, 'muto.mp4'), os.path.join(d, 'video.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=320x180:d=6', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', muto], check=True)
    for sorg in ('rotto.wav', 'audio.wav'):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', muto, '-i', os.path.join(d, sorg), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac',
                        '-b:a', '192k', '-ar', '48000', video], check=True)
        prima = nati_cod(video, mix, voce, musica)[0]
        assert (prima > 0) == (sorg == 'rotto.wav'), f'{sorg}: scatti nati nella codifica prima {prima}'
        resta = ricodifica(d, muto, video)
        assert resta == 0 and nati_cod(video, mix, voce, musica)[0] == 0, f'{sorg}: scatti rimasti dopo la ricodifica {resta}'
    import shutil; shutil.rmtree(d)
    print('prova della codifica rifatta: ok (click solo nel video tolto, video pulito tenuto)', flush=True)


def prova():
    """Voce e musica sintetiche pulite, mix e video piu forti delle tracce: nessuno scatto. Poi un click di 2 ms dentro una frase e uno
    su una giuntura (fine di una frase), prima nel mix e poi solo nel video: tutti colti al tempo giusto. Infine curva() uguale a
    voce.py scatto() sullo stesso file."""
    t = np.arange(int(6 * SR)) / SR
    inv = np.clip(np.minimum(t / 0.05, (6 - t) / 0.05), 0, 1)
    frase = lambda a, b: np.clip(np.minimum((t - a) / 0.02, (b - t) / 0.02), 0, 1)   # frasi con 20 ms di attacco e di coda: giunture pulite
    voce = (0.2 * np.sin(2 * np.pi * 180 * t) * (0.6 + 0.4 * np.sin(2 * np.pi * 3 * t)) * (frase(0.5, 2.5) + frase(3.0, 5.5))).astype(np.float32)
    musica = (0.05 * np.sin(2 * np.pi * 220 * t) * inv).astype(np.float32)
    mix = (voce + musica) * np.float32(3.2)   # volume finale
    s, _, fo = scatti(mix, mix, voce, musica); assert s == [], f'mix pulito con scatti: {s}'
    clic = 0.5 * np.sign(np.sin(np.arange(96) * 1.7)).astype(np.float32)
    for dove, nome in ((1.5, 'dentro una frase'), (2.5, 'sulla giuntura')):
        a = int(dove * SR)
        m2 = mix.copy(); m2[a:a + 96] += clic
        for vid, mx_, dove_d in ((m2, m2, 'mix'), (m2, mix, 'codifica')):
            s, mx, fo = scatti(vid, mx_, voce, musica)
            assert abs(fo[0] - dove) < 0.01 and abs(fo[1] - mx) < 1e-9, f'scatto piu forte non al tempo del click: {fo}'   # 24/12: il tempo nel log
            assert len(s) == 1 and abs(s[0][0] - dove) < 0.01 and s[0][2] == dove_d, f'click {nome} ({dove_d}) non colto: {s}'
            print(f'prova degli scatti del video: click {nome} nato nel{"la" if dove_d == "codifica" else ""} {dove_d} a {dove:.2f} s colto ({s[0][1]:.1f} dB)', flush=True)
        if dove == 2.5:
            sf.write('/tmp/sp.wav', m2, SR, subtype='FLOAT'); a_, _ = V.scatto('/tmp/sp.wav'); os.remove('/tmp/sp.wav')
            r = curva(m2); assert abs(float(np.max(r[np.isfinite(r)])) - a_) < 0.01, 'curva diversa da voce.py scatto()'
    prova_margine()
    prova_zero()
    prova_silenzio()
    prova_pause()
    prova_codifica()
    print('prova degli scatti del video: ok', flush=True)


def prova_zero():
    """24/12 sera (prese che partono dallo zero digitale, audit): voce SENZA musica, zero vero prima dell attacco, rampa di 5 ms. 1) con una
    consonante a 3 ms nessun KO; 2) un click vero del mix sull attacco (rampa, senza consonante) preso come nato nel mix; 3) con la
    musica sotto, click 20 ms dopo l attacco preso. Senza il pavimento la traccia della voce all attacco copriva il click del 2)."""
    rng = np.random.default_rng(7); t = np.arange(int(4 * SR)) / SR; a = int(2.0 * SR); r5 = int(0.005 * SR); j = a // 96
    g = np.zeros(len(t), np.float32); g[a:a + r5] = 0.5 - 0.5 * np.cos(np.pi * np.arange(r5) / r5); g[a + r5:] = 1
    voce = (0.2 * np.sin(2 * np.pi * 180 * t) * g).astype(np.float32); zero = np.zeros(len(t), np.float32)
    clic = 0.5 * np.sign(np.sin(np.arange(96) * 1.7)).astype(np.float32)
    cons = voce.copy(); c = a + int(0.003 * SR); k = int(0.02 * SR)   # consonante: rumore oltre 6 kHz per 20 ms da 3 ms
    cons[c:c + k] += (0.05 * rng.standard_normal(k) * np.hanning(k)).astype(np.float32)
    s = scatti(cons * np.float32(3.2), cons * np.float32(3.2), cons, zero)[0]; assert s == [], f'1) consonante dopo lo zero senza musica: KO {s}'
    # 2) l attacco vero (collaudo rosso 51668200838 senza: una rampa di seno non ha nulla oltre 6 kHz e non copriva niente): 2 ms di
    # fiato all attacco, circa -40 dBFS oltre 6 kHz al volume del mix, contro lo zero prima e il seno pulito dopo, come nelle prese vere
    va = voce.copy(); va[a:a + 96] += (0.0008 * rng.standard_normal(96)).astype(np.float32); mix = va * np.float32(3.2)
    senza = float(np.max(curva(mix)[j - VICINI:j + VICINI + 4])); con = float(np.max(curva(mix, FONDO)[j - VICINI:j + VICINI + 4]))
    b = a + int(0.003 * SR); m2 = mix.copy(); m2[b:b + 96] += clic; s = scatti(m2, m2, va, zero)[0]
    assert any(abs(z[0] - b / SR) < 0.01 and z[2] == 'mix' for z in s), f'2) click del mix sull attacco dopo lo zero, senza musica, non preso (voce {senza:.1f} dB senza pavimento, {con:.1f} con): {s}'
    assert senza > V.SCATTO_MAX - MARGINE_DB, f'2) l attacco senza pavimento non copre ({senza:.1f} dB): la prova non prova niente'
    musica = (0.05 * np.sin(2 * np.pi * 220 * t)).astype(np.float32); mix = (voce + musica) * np.float32(3.2)
    assert scatti(mix, mix, voce, musica)[0] == [], 'presa dopo lo zero con la musica: falso scatto'
    b = a + int(0.02 * SR); m2 = mix.copy(); m2[b:b + 96] += clic; s = scatti(m2, m2, voce, musica)[0]
    assert any(abs(z[0] - b / SR) < 0.01 and z[2] == 'mix' for z in s), f'3) click del mix 20 ms dopo l attacco, con la musica, non preso: {s}'
    print(f'prova dello zero attorno alle prese: ok (consonante senza KO; click sull attacco preso, voce li {senza:.1f} dB senza pavimento e {con:.1f} con; click con la musica preso)', flush=True)


def prova_silenzio():
    """24/12 sera (audit): voce da 1 a 2 s con le rampe, musica assente, zero vero attorno. Pulito: nessun KO. Click a 3 s nel silenzio:
    a -40 dBFS KO nel mix e nel video, a -60 dBFS passa. Click nel solo video (codifica): KO nel video."""
    t = np.arange(int(4 * SR)) / SR; g = np.clip(np.minimum((t - 1.0) / 0.005, (2.0 - t) / 0.03), 0, 1)
    voce = (0.2 * np.sin(2 * np.pi * 180 * t) * g).astype(np.float32); zero = np.zeros(len(t), np.float32); mix = voce * np.float32(3.2)
    clic = np.sign(np.sin(np.arange(96) * 1.7)).astype(np.float32); a = int(3.0 * SR)
    zs, za = silenzio(mix, mix, voce, zero); assert zs == [], f'silenzio pulito con KO: {zs}'
    for db, atteso in ((-40.0, True), (-60.0, False)):
        m2 = mix.copy(); m2[a:a + 96] += np.float32(10 ** (db / 20)) * clic; zs, za = silenzio(m2, m2, voce, zero)
        presi = {d for t_, _, d in zs if abs(t_ - 3.0) < 0.01}
        assert (presi == {'mix', 'video'}) if atteso else not zs, f'click a {db:.0f} dBFS nel silenzio: {zs} (piu alto {za})'
        print(f'prova del rumore nel silenzio: click a {db:.0f} dBFS ' + ('preso' if atteso else 'passato') + f' (oltre 6 kHz {za[0]:.1f} dBFS)', flush=True)
    v2 = mix.copy(); v2[a:a + 96] += np.float32(0.01) * clic; zs, _ = silenzio(v2, mix, voce, zero)
    assert [d for _, _, d in zs] == ['video'], f'click nel solo video non preso: {zs}'


def prova_pause():
    """25/12 (audit): voce da 0,5 a 1,5 s e da 2,5 a 3,5 s, zero vero nella pausa. Pulita: nessun impulso sopra AVVISO_PAUSA. Un
    tono da 1 kHz di 10 ms a -12 dB a 2,0 s nella pausa: un avviso al tempo giusto, piu forte della voce-sola a 2,0 s."""
    t = np.arange(int(4 * SR)) / SR; g = lambda a, b: np.clip(np.minimum((t - a) / 0.02, (b - t) / 0.02), 0, 1)
    voce = (0.1 * np.sin(2 * np.pi * 180 * t) * (g(0.5, 1.5) + g(2.5, 3.5))).astype(np.float32); mix = voce * np.float32(3.2)
    pp, alti, sec = pause(mix, voce); assert alti == [] and sec > 1.5, f'pausa pulita con avvisi: {alti} ({sec} s)'
    a = int(2.0 * SR); v2 = voce.copy(); v2[a:a + SR // 100] += np.float32(0.35) * np.sin(2 * np.pi * 1000 * np.arange(SR // 100) / SR).astype(np.float32)
    pp, alti, sec = pause(v2 * np.float32(3.2), v2)
    assert len(alti) == 1 and abs(alti[0][0] - 2.0) < 0.02 and alti[0][1] > AVVISO_PAUSA, f'impulso nella pausa non segnalato: {alti}'
    assert pp[0][0] == 'voce-sola' and abs(pp[0][3] - 2.0) < 0.02, f'impulso piu forte non al tempo giusto: {pp}'
    print(f'prova degli impulsi nelle pause: pulita senza avvisi, tono a 2,00 s segnalato ({alti[0][1]:.1f} dB, {pp[0][2]:+.1f} sulla mediana)', flush=True)


def prova_margine():
    """Il margine vero (audit, 24/12): su un fondo con dettaglio acuto (rumore a code lunghe, come consonanti e piatti), click di 2 ms
    di ampiezza crescente nati nel mix: KO se e solo se sopra il tetto con le tracce sotto tetto - MARGINE_DB. Devono esserci click
    presi fra 4 e 8 dB sopra il tetto e click sotto il tetto che passano. Limite dichiarato: dove le tracce stanno gia sopra
    tetto - MARGINE_DB (24 dB) un click nato nel mix non si vede, a qualsiasi altezza (provato con uno spigolo gia nella voce nello stesso punto)."""
    rng = np.random.default_rng(7); t = np.arange(int(4 * SR)) / SR; a = int(2.0 * SR); j = a // 96
    clic = np.sign(np.sin(np.arange(96) * 1.7)).astype(np.float32)
    for spigolo, nome in ((0.0, 'tracce sotto'), (0.3, 'tracce sopra')):
        voce = (0.15 * np.sin(2 * np.pi * 170 * t) + 0.004 * rng.standard_t(3, len(t))).astype(np.float32)
        voce[a:a + 96] += np.float32(spigolo) * clic   # tracce sopra: uno spigolo gia nella voce (consonante forte) nello stesso punto
        musica = (0.04 * np.sin(2 * np.pi * 330 * t)).astype(np.float32); mix = voce + musica
        rif = float(np.max(curva(voce, FONDO)[j - VICINI:j + VICINI + 1]))
        presi, passati = [], []
        for amp in np.geomspace(0.002, 0.5, 60):
            m2 = mix.copy(); m2[a:a + 96] += np.float32(amp) * clic
            x = float(np.max(curva(m2, FONDO)[j - 1:j + 2])); s = scatti(m2, m2, voce, musica)[0]
            preso = any(abs(z[0] - 2.0) < 0.01 and z[2] == 'mix' for z in s)
            if abs(x - V.SCATTO_MAX) < 0.5 or abs(rif - (V.SCATTO_MAX - MARGINE_DB)) < 0.5: continue   # sul filo: non prova niente
            atteso = x > V.SCATTO_MAX and rif < V.SCATTO_MAX - MARGINE_DB
            assert preso == atteso, f'{nome}: click a {x:.1f} dB, tracce {rif:.1f}: preso {preso}, atteso {atteso}'
            (presi if preso else passati).append(round(x, 1))
        print(f'prova del margine ({nome}, tracce {rif:.1f} dB): presi {len(presi)} click da {min(presi, default=0)} dB, passati {len(passati)} fino a {max(passati, default=0)} dB', flush=True)
        if nome == 'tracce sotto':
            assert rif < V.SCATTO_MAX - MARGINE_DB and any(V.SCATTO_MAX + 4 <= x <= V.SCATTO_MAX + 8 for x in presi) and passati, 'margine non provato'
        else:
            assert rif > V.SCATTO_MAX - MARGINE_DB and not presi and any(x > V.SCATTO_MAX + 6 for x in passati), 'limite dichiarato non provato'


def silenzio_esempio(da, a, click='no'):
    """25/12 (audit): il mix vero dell esempio non ha mai voce e musica zitte insieme, quindi il rumore nel silenzio non misurava
    niente nel collaudo. Copia audio.wav, voce-sola.wav e musica.wav di da in a con 1 s di silenzio vero (10,0-11,0 s, dissolvenze di
    10 ms uguali nei tre file) e, con click in dBFS, un campione solo nel mix a 10,5 s: il collaudo li passa a controlla()."""
    os.makedirs(a, exist_ok=True)
    for nome in ('audio.wav', 'voce-sola.wav', 'musica.wav'):
        x, sr = sf.read(os.path.join(da, nome), dtype='float32', always_2d=True); i0, i1, r = int(10.0 * sr), int(11.0 * sr), int(0.01 * sr)
        x[i0 - r:i0] *= np.linspace(1, 0, r, dtype=np.float32)[:, None]; x[i0:i1] = 0
        x[i1:i1 + r] *= np.linspace(0, 1, r, dtype=np.float32)[:, None]
        if nome == 'audio.wav' and click != 'no': x[int(10.5 * sr)] = 10 ** (float(click) / 20)
        sf.write(os.path.join(a, nome), x, sr, subtype='FLOAT')


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    if sys.argv[1:2] == ['--silenzio']: silenzio_esempio(*sys.argv[2:5]); sys.exit(0)
    if sys.argv[1:2] == ['--codifica']: ricodifica(*sys.argv[2:5]); sys.exit(0)
    k = controlla(*sys.argv[1:3])
    for x in k: print('DIFETTO: ' + x, flush=True)
