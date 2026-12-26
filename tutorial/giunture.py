"""Giunture fra frasi vicine (24/12, video lungo 51541037304: 2-3 a +4,4 st e 33-34 a +4,2 st, fermato alla finale). Una sola misura
per tutti: misura_tutorial.py (finale, bloccante), il job audio (prima del montaggio, sceglie le frasi da rifare) e voce_tutorial.py
(sceglie fra le prese quella che si attacca meglio alle vicine). Intonazione di inizio e fine frase: mediana di pyin sui primi e sugli
ultimi 60 punti con voce (16 kHz, da 60 a 300 Hz), salto in semitoni fra la fine di una frase e l inizio della seguente, solo dentro
la stessa scena (fra due scene c e il cambio di quadro). Nel log solo numeri.
  python tutorial/giunture.py copione.json cartella-frasi uscita.txt [frasi-da-rifare]      python tutorial/giunture.py --prova
  python tutorial/giunture.py --durate cartella-frasi 12,33      python tutorial/giunture.py --matrice mire.txt cartella-frasi
  python tutorial/giunture.py --sotto cartella-frasi"""
import sys, os, json
import numpy as np

SR = 16000
TETTO_ST = 4.0     # soglia della finale (misura_tutorial.py)
MIRA_ST = 3.0      # una presa rifatta deve stare entro questo salto dalle vicine: margine sotto il tetto
RIPARA_MAX = 4     # frasi rifatte al massimo in un run (job audio): oltre, nessuna riparazione e la finale decide


def bordi(x):
    """(intonazione di inizio, di fine) in Hz di un audio mono a 16 kHz; None dove non c e voce."""
    import librosa
    f, _, _ = librosa.pyin(x, fmin=60, fmax=300, sr=SR); f = f[~np.isnan(f)]
    return (float(np.median(f[:60])), float(np.median(f[-60:]))) if len(f) else (None, None)


def bordi_file(p):
    import librosa
    return bordi(librosa.load(p, sr=SR, mono=True)[0])


def salto(fine, inizio):
    """Semitoni dalla fine di una frase all inizio della seguente (nan se manca la voce in uno dei due)."""
    return 12 * np.log2(inizio / fine) if fine and inizio else float('nan')


def scene_di(cop):
    out = []
    for k, s in enumerate(cop['scene']):
        out += [k] * len(s.get('frasi', []))
    return out


def salti(B, scene):
    """[(i, st)] per ogni giuntura i-(i+1) dentro la stessa scena, i da 0. B: [(inizio, fine)] per frase."""
    return [(i, salto(B[i][1], B[i + 1][0])) for i in range(len(B) - 1) if scene[i] == scene[i + 1]]


def da_rifare(B, scene, voce=()):
    """Frasi da rifare (da 0) con le intonazioni a cui mirare: {k: (inizio, fine)}, None dove non c e una vicina da seguire.
    Per ogni giuntura oltre il tetto si rifa la frase gia da rifare per la voce, se una delle due lo e, altrimenti la seconda; le
    mire vengono dalle vicine che restano (una vicina rifatta anche lei non da una mira)."""
    rif = set(voce)
    for i, st in salti(B, scene):
        if not np.isnan(st) and abs(st) > TETTO_ST and i not in rif and i + 1 not in rif: rif.add(i + 1)
    out = {}
    for k in sorted(rif):
        ini = B[k - 1][1] if k > 0 and scene[k - 1] == scene[k] and k - 1 not in rif else None
        fin = B[k + 1][0] if k + 1 < len(B) and scene[k + 1] == scene[k] and k + 1 not in rif else None
        out[k] = (ini, fin)
    return out


def errore(b, mira):
    """Salto peggiore in semitoni fra i bordi b di una presa e le mire (0 se non c e nulla da seguire)."""
    e = [abs(salto(m, x)) for x, m in ((b[0], mira[0]), (b[1], mira[1])) if m and x]
    return max(e) if e else (0.0 if not any(mira) else float('inf'))


def scrivi_mire(d):
    """{k: (inizio, fine)} -> testo per la variabile MIRE di voce_tutorial.py: '12:182.5:-,33:-:170.1' (frasi da 1)."""
    f = lambda v: f'{v:.1f}' if v else '-'
    return ','.join(f'{k + 1}:{f(a)}:{f(b)}' for k, (a, b) in sorted(d.items()))


def leggi_mire(s):
    out = {}
    for p in [x for x in (s or '').split(',') if x.strip()]:
        n, a, b = p.split(':'); out[int(n) - 1] = tuple(None if v == '-' else float(v) for v in (a, b))
    return out


def durate(frasi_d, frasi):
    """'12:5.90,33:4.80': secondi delle prese di prima delle frasi da rifare (da 1), per DURATE di voce_tutorial.py (24/12, audit)."""
    import soundfile as sf
    return ','.join(f'{n}:{sf.info(os.path.join(frasi_d, f"f-{int(n) - 1}.wav")).duration:.2f}' for n in frasi.split(',') if n.strip())


def matrice(mire, frasi_d):
    """'12:182.5:-' -> [{frase, mira, durata, prima}], un job di riparazione per frase (26/12): durata e prima (salto dalle mire, in st)
    sono della presa di prima, cosi ripara non deve aprire la voce intera. Mai oltre RIPARA_MAX job: main() a quel punto scrive gia mire
    vuote, qui si ferma comunque. prima si ferma a 99: senza voce il salto e infinito, che in JSON non esiste."""
    d = leggi_mire(mire)
    if len(d) > RIPARA_MAX: raise SystemExit(f'matrice: {len(d)} frasi, oltre {RIPARA_MAX}')
    m = [{'frase': k + 1, 'mira': scrivi_mire({k: v}), 'durata': durate(frasi_d, str(k + 1)),
          'prima': f'{k + 1}:{min(99.0, errore(bordi_file(os.path.join(frasi_d, f"f-{k}.wav")), v)):.2f}'} for k, v in sorted(d.items())]
    return m


def migliora(eg, prima):
    """La presa rifatta, a eg semitoni dalle mire, puo prendere il posto di quella di prima (a prima semitoni): sotto il tetto o piu vicina.
    Una frase rifatta per una giuntura parte sempre oltre il tetto; una rifatta per la voce puo partire da 0 e non deve scendere."""
    return eg <= TETTO_ST or eg < prima


def sotto(frasi_d):
    """Frasi (da 1) con il voto sotto soglia nei voti-*.json, letti nell ordine della finale: '12,33' (26/12)."""
    import glob; sys.path.insert(0, 'video'); import voce as V
    v = {}
    for f in sorted(glob.glob(os.path.join(frasi_d, 'voti-*.json'))): v.update({int(k): x for k, x in json.load(open(f, encoding='utf-8')).items()})
    return ','.join(str(k + 1) for k in sorted(v) if v[k] < V.SOGLIA)


def main(cop_f, frasi_d, uscita, voce=''):
    cop = json.load(open(cop_f, encoding='utf-8')); sc = scene_di(cop)
    B = [bordi_file(os.path.join(frasi_d, f'f-{i}.wav')) for i in range(len(sc))]
    S = salti(B, sc); oltre = [(i, st) for i, st in S if not np.isnan(st) and abs(st) > TETTO_ST]
    print(f'giunture: {len(S)}, intonazione max {np.nanmax([abs(s) for _, s in S]) if S else 0:.1f} st, oltre {TETTO_ST:.0f}: '
          + (', '.join(f'{i + 1}-{i + 2} {st:+.1f}' for i, st in oltre) or 'nessuna'), flush=True)
    d = da_rifare(B, sc, [int(x) - 1 for x in voce.split(',') if x.strip()])
    if len(d) > RIPARA_MAX:
        print(f'giunture: {len(d)} frasi da rifare, oltre il tetto di {RIPARA_MAX}: nessuna riparazione', flush=True); d = {}
    open(uscita, 'w').write(scrivi_mire(d))
    if d: print('frasi da rifare (con le mire in Hz): ' + scrivi_mire(d), flush=True)


def prova():
    sc = [0, 0, 0, 0, 1, 1]
    B = [(150, 150), (150, 200), (150, 150), (150, 150), (150, 150), (150, 150)]   # 2-3 a -5 st; 4-5 di scene diverse non conta
    assert abs(salto(200, 150) + 4.98) < 0.01
    assert [i for i, st in salti(B, sc) if abs(st) > TETTO_ST] == [1]
    assert da_rifare(B, sc) == {2: (200, 150)}, da_rifare(B, sc)   # si rifa la seconda, mirando alla fine della 2 e all inizio della 4
    assert da_rifare(B, sc, [1]) == {1: (150, 150)}, da_rifare(B, sc, [1])   # la 2 gia da rifare per la voce: basta lei
    B2 = [(150, 150), (150, 150), (150, 150), (150, 150), (220, 150), (150, 150)]
    assert da_rifare(B2, sc) == {}, 'fra due scene il salto non conta'
    assert da_rifare(B, sc, [2, 3]) == {2: (200, None), 3: (None, None)}   # vicina rifatta: nessuna mira da lei
    assert leggi_mire(scrivi_mire({2: (200, None), 11: (182.46, 170.0)})) == {2: (200.0, None), 11: (182.5, 170.0)}
    assert migliora(3.9, 4.2) and migliora(4.6, 5.0) and not migliora(5.0, 4.2) and not migliora(float('inf'), 99.0) and migliora(1.0, 0.0)
    assert errore((150, 150), (150, None)) == 0 and abs(errore((150, 200), (None, 150)) - 4.98) < 0.01 and errore((None, None), (150, None)) == float('inf')
    # intonazione vera su toni sintetici: 150 Hz che finisce a 200
    t = np.arange(int(2 * SR)) / SR; f = np.where(t < 1, 150, 200); x = 0.3 * np.sin(2 * np.pi * np.cumsum(f) / SR)
    import soundfile as sf, tempfile
    dd = tempfile.mkdtemp(); sf.write(os.path.join(dd, 'f-11.wav'), np.zeros(int(5.9 * 48000), np.float32), 48000); sf.write(os.path.join(dd, 'f-32.wav'), np.zeros(48000 * 4, np.float32), 48000)
    assert durate(dd, '12,33') == '12:5.90,33:4.00', durate(dd, '12,33')
    # matrice dai file veri: frase 1 (150 Hz che sale a 200) con la vicina dopo a 150, circa 5 st; frase 12 muta, salto infinito fermato a 99
    sf.write(os.path.join(dd, 'f-0.wav'), x.astype(np.float32), SR); r = matrice('12:182.5:-,1:-:150.0', dd)
    assert [y['frase'] for y in r] == [1, 12] and r[0]['mira'] == '1:-:150.0' and r[0]['durata'] == '1:2.00' and abs(float(r[0]['prima'][2:]) - 4.98) < 0.6, r
    assert r[1] == {'frase': 12, 'mira': '12:182.5:-', 'durata': '12:5.90', 'prima': '12:99.00'} and matrice('', dd) == [], r
    for n in range(RIPARA_MAX + 1): sf.write(os.path.join(dd, f'f-{n}.wav'), np.zeros(800, np.float32), SR)
    try: matrice(','.join(f'{n}:-:-' for n in range(1, RIPARA_MAX + 2)), dd); raise AssertionError('matrice oltre il tetto')
    except SystemExit: pass
    for n, v in (('voti-0.json', {'0': 0.8, '2': 1.0}), ('voti-1.json', {'11': 0.85}), ('voti-r0.json', {'0': 0.95})): json.dump(v, open(os.path.join(dd, n), 'w'))
    assert sotto(dd) == '12', sotto(dd)   # la 1 e stata rifatta: vale l ultimo voto
    a, b = bordi(x.astype(np.float32)); assert abs(salto(150, a)) < 0.6 and abs(salto(200, b)) < 0.6, (a, b)   # pyin ha passi di circa mezzo semitono
    print('prova delle giunture: ok', flush=True)


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    if sys.argv[1:2] == ['--durate']: print(durate(sys.argv[2], sys.argv[3])); sys.exit(0)
    if sys.argv[1:2] == ['--matrice']: print('matrice=' + json.dumps(matrice(open(sys.argv[2]).read(), sys.argv[3]), separators=(',', ':'))); sys.exit(0)
    if sys.argv[1:2] == ['--sotto']: print(sotto(sys.argv[2])); sys.exit(0)
    main(*sys.argv[1:5])
