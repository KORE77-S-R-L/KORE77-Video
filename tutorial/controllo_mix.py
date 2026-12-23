"""
Controllo automatico di tutto il mix del video lungo (23/12, dopo l ascolto di Dino: rumore a 3:42 e musica che cambiava). Ferma il
job (exit 1) prima del montaggio se trova:
  - un rumore nella traccia della voce: almeno RUMORE_S secondi di suono piatto (flatness alta, come un fruscio) sopra il livello
    della voce meno 20 dB (a 3:42 era la coda di una frase con un secondo di rumore dopo l ultima parola);
  - un picco improvviso nel mix, sulle sole alte frequenze (sopra 4 kHz, dove stanno scatti e click): una finestra che supera di
    PICCO_DB tutto quello che sta nel mezzo secondo prima e dopo (scatti alle giunture, clipping, un pezzo corrotto);
  - un salto nel letto musicale (prima che si abbassi sotto la voce): due finestre di 200 ms vicine con piu di SALTO_DB di
    differenza, fuori da dissolvenza iniziale e finale;
  - piu brani della musica di quanti ne chiede il copione, o campioni a fondo scala.
Usa solo ffmpeg e il Python di sistema. Nel log solo tempi e numeri.
  python3 tutorial/controllo_mix.py mix/
"""
import sys, os, json, subprocess

FIN = 1024 / 48000          # una finestra di analisi del mix (21 ms)
FIN_V = 512 / 16000         # una finestra della voce (32 ms)
RUMORE_S, RUMORE_PIATTO = 0.30, 0.30
PICCO_DB = 12.0
SALTO_DB = 6.0


def stats(f, spettro=True, prima=''):
    # la voce si guarda a 16 kHz (finestre di 512 = 32 ms): le frasi nascono a 24 kHz e sopra 12 kHz non c e niente, che a 48 kHz
    # schiaccerebbe la flatness anche di un fruscio vero
    sr, n = (16000, 512) if spettro else (48000, 1024)
    filtro = prima + f'aformat=sample_rates={sr}:channel_layouts=mono,asetnsamples=n={n}:p=0,' + (f'aspectralstats=win_size={n}:overlap=0:measure=flatness,' if spettro else '') + \
        'astats=metadata=1:reset=1:measure_overall=RMS_level+Peak_level+Number_of_samples:measure_perchannel=none,ametadata=print:file=/tmp/st.txt'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', filtro, '-f', 'null', '-'], check=True)
    righe, cur = [], {}
    for l in open('/tmp/st.txt'):
        if l.startswith('frame:'):
            if cur: righe.append(cur)
            cur = {}
        elif '=' in l:
            k, v = l.strip().split('=', 1)
            try: cur[k.rsplit('.', 1)[-1]] = float(v)
            except ValueError: cur[k.rsplit('.', 1)[-1]] = -120.0
    if cur: righe.append(cur)
    os.remove('/tmp/st.txt')
    return righe


def mmss(t): return f'{int(t // 60)}:{t % 60:05.2f}'


def main(d):
    T = json.load(open(os.path.join(d, 'tempi.json')))
    difetti = []
    # 1. rumore nella voce
    v = stats(os.path.join(d, 'voce-sola.wav'))
    liv = sorted(r.get('RMS_level', -120) for r in v if r.get('RMS_level', -120) > -60)
    voce = liv[int(len(liv) * 0.95)] if liv else -20
    run, da, peggiore = 0, 0, 0
    for i, r in enumerate(v + [{}]):
        if r.get('flatness', 0) >= RUMORE_PIATTO and r.get('RMS_level', -120) > voce - 20:
            if not run: da = i
            run += 1
        else:
            if run * FIN_V >= RUMORE_S: difetti.append(f'rumore nella voce a {mmss(da * FIN_V)} per {run * FIN_V:.2f} s')
            peggiore = max(peggiore, run * FIN_V); run = 0
    if os.environ.get('PROFILO'):   # solo per tarare: flatness e livello della voce in un intervallo, es. PROFILO=216:223
        a, b = (float(x) for x in os.environ['PROFILO'].split(':'))
        print('profilo:', ' '.join(f'{i * FIN_V:.2f}:{r.get("flatness", 0):.2f}/{r.get("RMS_level", -120):.0f}' for i, r in enumerate(v) if a <= i * FIN_V <= b), flush=True)
    print(f'voce: livello {voce:.1f} dBFS, tratto piatto piu lungo {peggiore:.2f} s (soglia {RUMORE_S})', flush=True)
    # 2. picchi improvvisi nel mix
    m = stats(os.path.join(d, 'audio.wav'), spettro=False)
    pieno = sum(1 for r in m if r.get('Peak_level', -120) > -0.1)
    h = stats(os.path.join(d, 'audio.wav'), spettro=False, prima='highpass=f=4000:poles=2,highpass=f=4000:poles=2,')
    pk = [r.get('Peak_level', -120) for r in h]; w = int(0.5 / FIN); mx = 0
    for i in range(len(pk)):
        intorno = pk[max(0, i - w):max(0, i - 1)] + pk[i + 2:i + w]
        if not intorno: continue
        ecc = pk[i] - max(intorno); mx = max(mx, ecc)
        if ecc > PICCO_DB: difetti.append(f'picco improvviso a {mmss(i * FIN)}: +{ecc:.1f} dB sul mezzo secondo attorno')
    if pieno: difetti.append(f'{pieno} finestre a fondo scala nel mix')
    print(f'mix: finestre a fondo scala {pieno}, alte frequenze: scarto massimo sul mezzo secondo attorno {mx:.1f} dB (soglia {PICCO_DB})', flush=True)
    # 3. letto musicale
    lf = os.path.join(d, 'letto.wav')
    if os.path.exists(lf):
        l = stats(lf, spettro=False); g = int(0.2 / FIN)
        rms = [sum(10 ** (r.get('RMS_level', -120) / 10) for r in l[i:i + g]) / g for i in range(0, len(l) - g, g)]
        import math
        db = [10 * math.log10(x + 1e-12) for x in rms]; sm = 0
        for i in range(1, len(db)):
            t = i * 0.2
            if t < 2 or t > T['dur'] - 6 or max(db[i], db[i - 1]) < -60: continue
            s = abs(db[i] - db[i - 1]); sm = max(sm, s)
            if s > SALTO_DB: difetti.append(f'salto nella musica a {mmss(t)}: {s:.1f} dB in 200 ms')
        print(f'musica: salto massimo {sm:.1f} dB in 200 ms (soglia {SALTO_DB}), brani {len(T.get("musica", []))}', flush=True)
    elif T.get('musica') and not os.environ.get('SENZA_LETTO'):   # solo il collaudo sul primo prototipo (senza letto.wav) lo salta
        difetti.append('manca letto.wav: il salto della musica non si puo controllare')
    if len(T.get('musica', [])) > T.get('brani_voluti', 1):
        difetti.append(f'{len(T["musica"])} brani nella musica, il copione ne vuole {T.get("brani_voluti", 1)}')
    for x in difetti[:20]: print('DIFETTO:', x, flush=True)
    if difetti:
        print(f'controllo del mix: {len(difetti)} difetti, il video si ferma qui', flush=True); sys.exit(1)
    print('controllo del mix: nessun difetto', flush=True)


if __name__ == '__main__':
    main(sys.argv[1])
