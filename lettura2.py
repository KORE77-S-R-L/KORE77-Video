"""Seconda lettura delle prese, con un modello diverso e senza testo atteso. Nel log solo numeri, le parole nel file cifrato."""
import glob, json, os
from faster_whisper import WhisperModel
if json.load(open('piano.json', encoding='utf-8')).get('due'):
    m = WhisperModel('large-v3', device='cpu', compute_type='int8'); R = {}
    for f in sorted(glob.glob('/tmp/r/gen/*.wav')): R[os.path.basename(f)[:-4]] = ' '.join(s.text.strip() for s in m.transcribe(f, language='it', beam_size=5, condition_on_previous_text=False)[0]); print('LETTURA2', len(R), flush=True)
    json.dump(R, open('/tmp/fin/lettura2.json', 'w'))
