"""
Prototipo dei video lunghi (23/12): tempi del montaggio dalla durata vera delle frasi e colonna sonora (voce di Dino sopra un
letto musicale che cambia brano all inizio di un capitolo, abbassato sotto la voce, -14 LUFS come i reel).

  python tutorial/audio.py tutorial/copione.json voce/ video/musica/ uscita/
Scrive uscita/tempi.json, uscita/audio.wav (mix finale), uscita/voce-sola.wav e uscita/musica.wav (la musica gia abbassata sotto
la voce, prima del volume finale: per misurare di quanto la voce sta sopra la musica).
"""
import sys, os, re, json, subprocess

LEAD, PAUSA, PAUSA_PUNTO, RESPIRO, CAPITOLO, CODA = 0.8, 0.35, 0.5, 0.6, 2.8, 4.5
LETTO = -27.0      # LUFS della musica da sola: letto sotto la voce (le frasi escono da voce.py a -16)
INCROCIO = 3.0     # secondi di dissolvenza incrociata fra due brani


def durata(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True, check=True).stdout)


def lufs(f, da=0, t=60):
    e = subprocess.run(['ffmpeg', '-nostats', '-ss', str(da), '-t', str(t), '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1])


def tempi(cop, voce):
    t, scene, frasi, n = LEAD, [], [], 0
    for s in cop['scene']:
        if s['tipo'] == 'capitolo':
            scene.append({'start': round(t, 3), 'dur': CAPITOLO}); t += CAPITOLO; continue
        st = t
        for f in s.get('frasi', []):
            d = durata(os.path.join(voce, f'f-{n}.wav'))
            frasi.append({'start': round(t, 3), 'dur': round(d, 3)})
            t += d + (PAUSA_PUNTO if f.rstrip().endswith(('.', '?', '!')) else PAUSA); n += 1
        t += RESPIRO
        if s['tipo'] == 'finale': t += CODA
        scene.append({'start': round(st, 3), 'dur': round(t - st, 3)})
    return {'dur': round(t, 3), 'scene': scene, 'frasi': frasi}


def cambi(T, cop, brani):
    """Dove cambiare brano: all inizio del capitolo piu lontano che il brano copre ancora, altrimenti alla fine del brano."""
    capi = [T['scene'][i]['start'] for i, s in enumerate(cop['scene']) if s['tipo'] == 'capitolo']
    seg, s, k = [], 0.0, 0
    while s < T['dur']:
        b = brani[k % len(brani)]; resta = b['len'] - INCROCIO
        if s + resta >= T['dur']: seg.append((b, s, T['dur'] - s)); break
        ok = [c for c in capi if s + 20 < c <= s + resta]
        e = max(ok) if ok else s + resta
        seg.append((b, s, e - s)); s = e; k += 1
    return seg


def main(cop_f, voce, musica, out):
    cop = json.load(open(cop_f, encoding='utf-8'))
    os.makedirs(out, exist_ok=True)
    T = tempi(cop, voce)
    brani = []
    for nome in cop['musica']:
        f = os.path.join(musica, nome + '.mp3'); j = json.load(open(os.path.join(musica, nome + '.json')))
        if not os.path.exists(f): continue
        da = float(j.get('da', 0)); brani.append({'nome': nome, 'f': f, 'da': da, 'len': durata(f) - da - 1, 'gain': LETTO - lufs(f, da + 10, 60)})
    seg = cambi(T, cop, brani) if brani else []
    T['musica'] = [{'brano': b['nome'], 'da': round(s, 2), 'per': round(L, 2)} for b, s, L in seg]
    json.dump(T, open(os.path.join(out, 'tempi.json'), 'w'), indent=1)
    clip = [os.path.join(voce, f'f-{n}.wav') for n in range(len(T['frasi']))]
    ing, fc = [], ''
    for j, f in enumerate(clip):
        ing += ['-i', f]; fc += f'[{j}]adelay={round(T["frasi"][j]["start"] * 1000)}:all=1[s{j}];'
    n = len(clip)
    fc += ''.join(f'[s{j}]' for j in range(n)) + f'amix=inputs={n}:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur={T["dur"]}[v];'
    if seg:
        for k, (b, s, L) in enumerate(seg):
            ing += ['-ss', str(b['da']), '-t', str(L + INCROCIO), '-i', b['f']]
            fi = 'afade=t=in:d=0.8' if k == 0 else f'afade=t=in:d={INCROCIO}'
            fo = f'afade=t=out:st={L + INCROCIO - 4.5}:d=4.5' if k == len(seg) - 1 else f'afade=t=out:st={L}:d={INCROCIO}'
            fc += f'[{n + k}]aformat=sample_rates=48000:channel_layouts=stereo,volume={b["gain"]:.2f}dB,{fi},{fo},adelay={round(s * 1000)}:all=1[m{k}];'
        fc += ''.join(f'[m{k}]' for k in range(len(seg))) + f'amix=inputs={len(seg)}:normalize=0,apad=whole_dur={T["dur"]},atrim=0:{T["dur"]}[mu];'
        fc += '[v]asplit=3[v1][v2][v3];[mu][v1]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=700:makeup=1,asplit=2[md][mm];'
        fc += f'[md][v2]amix=inputs=2:normalize=0:duration=first,atrim=0:{T["dur"]},loudnorm=I=-14:TP=-1.5[out]'
    else:
        fc += f'[v]asplit=2[v2][v3];[v2]atrim=0:{T["dur"]},loudnorm=I=-14:TP=-1.5[out]'
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ing + ['-filter_complex', fc, '-map', '[out]', '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'audio.wav'),
                    '-map', '[v3]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'voce-sola.wav')]
                   + (['-map', '[mm]', '-t', str(T['dur']), '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(out, 'musica.wav')] if seg else []), check=True)
    print(f'audio: {T["dur"]:.1f} s, {n} frasi, brani ' + ' > '.join(f'{m["brano"]} da {m["da"]}s' for m in T['musica']), flush=True)


if __name__ == '__main__':
    main(*sys.argv[1:5])
