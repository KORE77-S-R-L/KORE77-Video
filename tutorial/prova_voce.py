"""Collaudo del job della voce dei video lunghi senza modelli (24/12, audit: NameError di CM in produzione nel run 51505670945,
la prova di prima non passava da main). Esegue davvero voce_tutorial.main su due frasi con modelli finti: la generazione
V.genera e sostituita da prese sintetiche (tono con pause, la prima presa della frase 1 con il fondo sporco), tutto il resto e
quello vero (scelta delle prese, piatto_frase, fondo_presa, presa_ok, file e voti). Servono ffmpeg, numpy e librosa.
  python3 tutorial/prova_voce.py [percorso di voce_tutorial.py]"""
import sys, os, json, types, tempfile, subprocess, importlib.util, io, contextlib
sys.path.insert(0, 'video'); sys.path.insert(0, 'tutorial')
import voce as V

# modelli finti: nessun peso scaricato
for nome, attr in (('chatterbox', {}), ('chatterbox.mtl_tts', {'ChatterboxMultilingualTTS': types.SimpleNamespace(from_pretrained=lambda **k: types.SimpleNamespace(sr=24000))}),
                   ('faster_whisper', {'WhisperModel': lambda *a, **k: None}), ('somiglianza', {'somiglianza': lambda f: 0.6})):
    sys.modules[nome] = types.SimpleNamespace(**attr)

d = tempfile.mkdtemp(); prese = []


def presa(sporca):
    f = os.path.join(d, f'presa-{len(prese)}.wav'); prese.append(sporca)
    voce = "0.9*sin(2*PI*220*t)*lt(mod(t\\,1.0)\\,0.7)"   # 0,7 s di tono e 0,3 s di pausa; rumore sporco a circa -38 dB, sotto la soglia di silenzio (voce - 30 dB) e sopra -44
    rumore = "+0.044*(random(0)-0.5)" if sporca else "+0.0005*(random(0)-0.5)"
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f"aevalsrc='{voce}{rumore}':s=48000:d=3", '-c:a', 'pcm_s16le', f], check=True)
    return f


def genera(m, wm, testi, nome, solo=None, tentativi=3):
    V.FRASI.append({'voto': 1.0})
    return [presa(len(prese) == 0)]   # la prima presa in assoluto (frase 1, giro 1) ha il fondo sporco


def main(percorso):
    V.genera = genera
    spec = importlib.util.spec_from_file_location('voce_tutorial_prova', percorso); vt = importlib.util.module_from_spec(spec); spec.loader.exec_module(vt)
    cop = os.path.join(d, 'copione.json'); json.dump({'diz': [['team', 'tiim'], ['marketplace', 'marchetto'], ['lock-in', 'lochin']], 'dino': ['lock-in'], 'scene': [{'tipo': 'testo', 'frasi': ['Prima frase di prova.', 'Seconda frase di prova.']}]}, open(cop, 'w'))
    rif = os.path.join(d, 'rif.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=200:d=2', rif], check=True)
    out = os.path.join(d, 'uscita'); log = io.StringIO()
    os.environ['SCEGLI'] = '1'
    with contextlib.redirect_stdout(log): vt.main(cop, 0, 1, rif, out)
    t = log.getvalue(); print(t, end='')
    assert os.path.exists(os.path.join(out, 'f-0.wav')) and os.path.exists(os.path.join(out, 'f-1.wav')), os.listdir(out)
    assert json.load(open(os.path.join(out, 'voti-0.json'))) == {'0': 1.0, '1': 1.0}
    assert 'frase 1 giro 2' in t and 'frase 2 giro 2' not in t, 'la presa sporca si rifa, quella pulita no'
    assert prese[:2] == [True, False]
    # la presa tenuta della frase 1 e quella pulita
    assert vt.fondo_presa(os.path.join(out, 'f-0.wav')) <= vt.FONDO_MAX
    # 24/12: il dizionario del copione vale (team) ma non cambia le scelte di Dino (marketplace): prima il copione era ignorato
    D = dict(V.DIZ); assert D['team'] == 'tiim', 'dizionario del copione ignorato'
    assert D['marketplace'] == V.SCELTE['marketplace'], 'scelta di Dino cambiata dal copione'
    assert D['lock-in'] == 'lochin', 'conferma a mano di Dino (dino) ignorata'   # 24/12
    print('prova del job della voce: ok', flush=True)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'tutorial/voce_tutorial.py')
