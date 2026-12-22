"""
Voce narrante dei reel con la voce di Dino (2026-12-22): Chatterbox Multilingual (MIT) clona la voce da un riferimento cifrato
(video/voce/rif.flac.enc, chiave nel secret VOCE_CHIAVE) e legge una frase per scena scritta da Claude in K-Hub.

Uso nel workflow (passo "Voce", solo se K-Hub manda "voce" nei dati e l interruttore di K-Hub e acceso):
  python video/voce.py lavoro/voce.json rif.flac [lora.pt]
  lavoro/voce.json (scritto da video/prepara.js): { testi: [5 frasi], testiTt: [5 frasi o vuoto] }
  Per ogni video gia montato (reel.mp4, reel-45.mp4 con le frasi di testi; reel-tt.mp4 con testiTt) scrive accanto la versione
  <nome>-voce.mp4: stesso video (copiato), audio rifatto con la voce sopra la musica abbassata. La voce si genera una volta sola
  per reel e 4:5 (stessi tempi della regia). Scrive sempre voce.json: { esito: 'ok', file: [...] } oppure
  { esito: 'paracadute', motivo }: in quel caso nessun file -voce, K-Hub usa i video solo musica e avvisa Dino.
  python video/voce.py --prova   (controlli senza modelli: dizionario, tempi delle scene, esito)
  lora.pt (facoltativo, cifrato in video/voce/lora.pt.enc): adattamento LoRA del modello alla voce di Dino, addestrato su Kaggle
  dalle sue interviste e dai suoi vocali (pochi MB, il modello intero da 2 GB non serve); senza, la voce clonata dal solo riferimento.

Impostazioni scelte da Dino sui video di prova del 22/12: espressivita 0.45, cfg 0.4, temperatura 0.6, riferimento del telefono
con pulizia leggera (il podcast suonava metallico), musica abbassata sotto la voce, -14 LUFS. Ogni frase: migliore di 3 tentativi
riletti da Whisper; sotto SOGLIA il paracadute, cosi non esce mai una frase sbagliata. Nel log solo i voti, mai i testi
(repository pubblico: i testi non sono ancora pubblicati).
Parole imparate (2026-12-22): quando una frase e bocciata, voce.json porta anche parole: [...] con le parole straniere sbagliate
in tutti i tentativi (confronto fra testo e trascrizione); K-Hub le aggiunge da solo alle parole da evitare nel parlato.
"""
import sys, os, re, json, difflib, unicodedata, subprocess

SOGLIA = 0.9
PULIZIA = 'highpass=f=80,afftdn=nr=12:nf=-35:tn=1'
# pronunce scelte da Dino a orecchio (prove del 21-22/12); le parole si cercano intere, senza distinguere maiuscole;
# prodotti K-: la K si legge chèi (Dino, 22/12)
DIZ = [('kore77.com', 'kòre settantasette puntocòm'), ('kore77', 'kòre settantasette'), ('shopify', 'sciopifài'), ('brand', 'brènd'),
       ('fashion', 'fescion'), ('luxury', 'làkshuri'), ('digital core', 'digital còr'), ('kpi', 'kèipiài'), ('api', 'èi pi ài'),
       ('b2b', 'bi tu bì'), ('roi', 'ròi'), ('seo', 'sèo'), ('lock-in', 'lòk-in'), ('know-how', 'nou-àu'), ('tech', 'tèk'),
       ('e-commerce', 'i-còmmers'), ('team', 'tìm'), ('ai', 'intelligenza artificiale'),
       ('k-hub', 'chèi-hab'), ('k-orchestrator', 'chèi-orchestrèitor'), ('k-platform', 'chèi-plàtform')]
VIDEO = [('reel.mp4', 'testi'), ('reel-45.mp4', 'testi'), ('reel-tt.mp4', 'testiTt')]


def pron(t):
    for a, b in DIZ:
        t = re.sub(r'(?<![\w-])' + re.escape(a) + r'(?![\w-])', b, t, flags=re.I)
    return t


def norm(t):
    t = unicodedata.normalize('NFKD', t.lower()); t = ''.join(c for c in t if not unicodedata.combining(c))
    t = t.replace('kore 77', 'kore77').replace('core 77', 'kore77').replace('core77', 'kore77')
    return re.sub(r'[^a-z0-9 ]+', ' ', t).split()


def inizi(tempi):
    """Secondo in cui parte ogni frase: copertina, 3 punti, chiusura (tagli di video/hf-reel.js: COP, +PUNTO, +2 PUNTI, [sequenza
    rapida], C0 = inizio della chiusura, FINE)."""
    t = [float(x) for x in tempi.get('tagli', [])]
    if len(t) < 5: return None
    return [0.4] + [round(x + 0.2, 2) for x in (t[0], t[1], t[2], t[-2])]


def esito(dati):
    with open('voce.json', 'w') as f: json.dump(dati, f)
    print('voce:', dati.get('esito'), dati.get('motivo', ''), ' '.join(dati.get('file', [])), flush=True)


class Paracadute(Exception):
    def __init__(self, msg, parole=None):
        super().__init__(msg); self.parole = parole or []


# forme italiane tronche che finiscono in consonante: mai fra le parole da evitare (revisione di audit-dicembre, 22/12)
TRONCHE = {'alcun', 'allor', 'amor', 'ancor', 'andar', 'aver', 'bel', 'ben', 'buon', 'ciascun', 'cuor', 'dir', 'dottor',
           'dover', 'esser', 'far', 'fin', 'gran', 'han', 'ingegner', 'mal', 'nessun', 'nord', 'ognun', 'ovest', 'poter',
           'professor', 'pur', 'qual', 'qualcun', 'quel', 'san', 'saper', 'signor', 'son', 'tal', 'tener', 'veder', 'voler'}


def straniera(p):
    """Parola da imparare: nel dizionario, sigla, con lettere non italiane o finale in consonante (piu di 3 lettere).
    Le parole italiane comuni e i numeri non finiscono mai fra quelle da evitare."""
    q = ''.join(c for c in unicodedata.normalize('NFKD', p.lower()) if not unicodedata.combining(c))
    if any(q == a for a, _ in DIZ): return True
    if re.fullmatch(r'[0-9.,%]+', q) or q in TRONCHE: return False
    if re.search(r'[A-Z].*[A-Z0-9]', p) and len(p) >= 2: return True
    return bool(re.search(r'[kwxyj]', q)) or (len(q) > 3 and q[-1] not in 'aeiou')


def sbagliate(testo, sentito):
    """Parole straniere del testo che la trascrizione non ritrova (sostituite o mancanti)."""
    pezzi = []   # (parola normalizzata, parola originale)
    for tok in testo.split():
        orig = tok.strip('.,;:!?"()\'')
        for n in norm(tok): pezzi.append((n, orig))
    ok = difflib.SequenceMatcher(None, [n for n, _ in pezzi], norm(sentito), autojunk=False).get_opcodes()
    out = []
    for op, i1, i2, _, _ in ok:
        if op in ('replace', 'delete'):
            for _, orig in pezzi[i1:i2]:
                if orig and straniera(orig) and orig not in out: out.append(orig)
    return out


def durata(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True, check=True).stdout)


def genera(m, wm, testi, nome):
    import torchaudio as ta
    clip = []
    for i, testo in enumerate(testi):
        migliore, sbagli = None, None
        for k in range(3):
            w = m.generate(pron(testo), language_id='it', audio_prompt_path='/tmp/rif.wav', exaggeration=0.45, cfg_weight=0.4, temperature=0.6)
            ta.save('/tmp/f.wav', w, m.sr)
            seg, _ = wm.transcribe('/tmp/f.wav', language='it', beam_size=5)
            sentito = ' '.join(s.text for s in seg)
            voto = difflib.SequenceMatcher(None, norm(testo), norm(sentito)).ratio()
            try: sb = sbagliate(testo, sentito)   # solo diagnostica: non deve mai far cadere la voce
            except Exception: sb = []
            sbagli = sb if sbagli is None else [p for p in sbagli if p in sb]   # sbagliate in tutti i tentativi
            print(f'{nome} frase {i + 1} tentativo {k + 1}: {voto:.2f}', flush=True)
            if not migliore or voto > migliore[0]: migliore = (voto, w)
            if voto >= 0.97: break
        if migliore[0] < SOGLIA:
            raise Paracadute(f'frase {i + 1} di {nome} non capita ({migliore[0]:.2f})', sbagli)
        ta.save('/tmp/g.wav', migliore[1], m.sr)
        out = f'/tmp/voce-{nome}-{i}.wav'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/g.wav', '-af', PULIZIA + ',silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5', '-ar', '48000', out], check=True)
        clip.append(out)
    return clip


def mixa(video, tempi, clip, uscita):
    start = inizi(tempi)
    if not start: raise Paracadute('tempi delle scene mancanti per ' + video)
    ing, d, fine, n = ['-i', video], '', 0.0, len(clip)
    for j, f in enumerate(clip):
        s = max(start[j], fine + 0.3)   # mai due frasi sovrapposte: se una sfora, la successiva slitta
        fine = s + durata(f)
        ing += ['-i', f]; d += f'[{j + 1}]adelay={round(s * 1000)}:all=1[s{j}];'
    if fine > float(tempi.get('dur', 0)) - 0.5: raise Paracadute(f'voce di {video} lunga {fine:.1f} s oltre il reel')
    fc = (d + ''.join(f'[s{j}]' for j in range(n)) + f'amix=inputs={n}:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo,volume=1.4,apad[v];'
          '[v]asplit[v1][v2];[0:a]aformat=sample_rates=48000:channel_layouts=stereo[mu];'
          '[mu][v1]sidechaincompress=threshold=0.015:ratio=10:attack=15:release=450:makeup=1[md];'
          '[md][v2]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5[out]')
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + ing + ['-filter_complex', fc, '-map', '0:v', '-map', '[out]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', uscita], check=True)


def adatta(m, lora):
    """Applica al modello l adattamento LoRA addestrato su Kaggle (stessa configurazione di prova-kaggle/addestra.py) e lo fonde."""
    import torch
    from peft import LoraConfig, get_peft_model
    t3 = m.t3
    t3.tfmr = get_peft_model(t3.tfmr, LoraConfig(r=32, lora_alpha=64, lora_dropout=0.0,
                             target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj']))
    r = t3.tfmr.load_state_dict(torch.load(lora, map_location='cpu'), strict=False)
    mancano = [k for k in r.missing_keys if 'lora_' in k]
    if mancano: raise Paracadute(f'adattamento della voce incompleto ({len(mancano)} pesi mancanti)')
    t3.tfmr = t3.tfmr.merge_and_unload(); t3.eval()
    print('voce addestrata caricata', flush=True)


def main(voce_f, rif, lora=None):
    v = json.load(open(voce_f))
    lavori = []   # (video, tempi, chiave dei testi)
    for video, chiave in VIDEO:
        testi = v.get(chiave) or []
        if os.path.exists(video) and len(testi) == 5:
            tf = video[:-4] + '.tempi.json'
            if not os.path.exists(tf): raise Paracadute('tempi delle scene mancanti per ' + video)
            lavori.append((video, json.load(open(tf)), chiave))
    if not any(c == 'testi' for _, _, c in lavori): raise Paracadute('nessun reel montato con i tempi della regia')
    import torch  # noqa: F401
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', rif, '-af', PULIZIA, '/tmp/rif.wav'], check=True)
    m = ChatterboxMultilingualTTS.from_pretrained(device='cpu')
    if lora: adatta(m, lora)
    wm = WhisperModel('medium', device='cpu', compute_type='int8')
    fatti, parole = [], []
    # prima reel e 4:5 (voce generata una volta sola, stessi tempi): se non riesce, paracadute per tutti
    clip = genera(m, wm, v['testi'], 'reel')
    for video, tempi, chiave in lavori:
        if chiave == 'testi':
            uscita = video[:-4] + '-voce.mp4'; mixa(video, tempi, clip, uscita); fatti.append(uscita)
    # poi TikTok, a parte: se una sua frase non passa il controllo resta solo musica, gli altri reel tengono la voce
    for video, tempi, chiave in lavori:
        if chiave == 'testiTt':
            try:
                uscita = video[:-4] + '-voce.mp4'; mixa(video, tempi, genera(m, wm, v['testiTt'], 'tt'), uscita); fatti.append(uscita)
            except Paracadute as e:
                if os.path.exists(uscita): os.remove(uscita)
                print('TikTok senza voce:', e, flush=True)
                parole = e.parole
    esito(dict({'esito': 'ok', 'file': fatti}, **({'parole': parole} if parole else {})))


def prova():
    assert pron('Il brand KORE77 su kore77.com') == 'Il brènd kòre settantasette su kòre settantasette puntocòm'
    assert pron('AI e API nel team B2B') == 'intelligenza artificiale e èi pi ài nel tìm bi tu bì'
    assert pron('Said, aida, brandy') == 'Said, aida, brandy'   # solo parole intere
    assert pron('K-Hub e K-Orchestrator') == 'chèi-hab e chèi-orchestrèitor'
    assert norm("L'articolo è su Core 77.com") == ['l', 'articolo', 'e', 'su', 'kore77', 'com']
    assert inizi({'tagli': [5.6, 10.1, 14.6, 19.1, 22.5]}) == [0.4, 5.8, 10.3, 14.8, 19.3]
    assert inizi({'tagli': [5.6, 10.1, 14.6, 19.1, 22.3, 25.7]})[4] == 22.5   # con la sequenza rapida la chiusura e il penultimo taglio
    assert inizi({'tagli': [3.0]}) is None
    assert sbagliate('Per un brand B2B contano i numeri.', 'per un brand bitubi contano i numeri') == ['B2B']
    assert sbagliate('Lavoriamo con il luxury, nel fashion.', 'lavoriamo con il lacsuri nel fescion') == ['luxury', 'fashion']
    assert sbagliate('Il sito non ha mai rallentato.', 'il sito non ha rallentato') == []   # parole italiane mai imparate
    assert sbagliate('Ordini in 2500 giorni.', 'ordini in duemila giorni') == []
    assert sbagliate('Il know-how resta.', 'il nou au resta') == ['know-how']
    assert not straniera('per') and not straniera('Il') and straniera('KPI') and straniera('Shopify') and straniera('checkout') and not straniera('città')
    assert not straniera('nessun') and not straniera('quel') and not straniera('Signor') and straniera('Julian')
    print('prova della voce: ok')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
    try: main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 and os.path.exists(sys.argv[3]) else None)
    except Paracadute as e:
        for f in os.listdir('.'):
            if f.endswith('-voce.mp4'): os.remove(f)
        esito(dict({'esito': 'paracadute', 'motivo': str(e)}, **({'parole': e.parole} if e.parole else {})))
    except Exception as e:
        for f in os.listdir('.'):
            if f.endswith('-voce.mp4'): os.remove(f)
        esito({'esito': 'paracadute', 'motivo': 'errore: ' + type(e).__name__ + ' ' + str(e)[:200]})
