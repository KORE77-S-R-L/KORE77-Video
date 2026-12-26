"""Scarica da Poly Haven (CC0, https://polyhaven.com/license) solo le risorse elencate e ne controlla l'md5 dichiarato dalla loro API.
Uso: python3 blender/risorse.py cartella. Scrive cartella/FONTI.md con pagina, autore e licenza di ognuna."""
import json, os, sys, hashlib, urllib.request
OUT = sys.argv[1]
RIS = [('steel_frame_shelves_01', 'blend', '2k'), ('hangar_concrete_floor', 'tex', '2k'), ('white_plaster_02', 'tex', '2k'), ('studio_small_08', 'hdri', '2k')] if len(sys.argv) < 3 else [('walnut_veneer', 'tex', '2k'), ('studio_small_08', 'hdri', '2k')]
def leggi(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'scene-test/1.0'}), timeout=60).read()
def salva(v, p):
    d = leggi(v['url']); assert hashlib.md5(d).hexdigest() == v['md5'], 'md5 diverso: ' + p
    p = os.path.join(OUT, p); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(d)
righe = ['# Risorse di Poly Haven usate nella scena', '', 'Licenza di tutte: CC0, https://polyhaven.com/license (letta il 25/12/2026).', '', '| Risorsa | Tipo | Autore | Pagina |', '|---|---|---|---|']
for nome, tipo, ris in RIS:
    f = json.loads(leggi('https://api.polyhaven.com/files/' + nome)); i = json.loads(leggi('https://api.polyhaven.com/info/' + nome))
    if tipo == 'blend':
        b = f['blend'][ris]['blend']; salva(b, nome + '/' + nome + '.blend')
        for p, v in b.get('include', {}).items(): salva(v, nome + '/' + p)
    elif tipo == 'hdri': salva(f['hdri'][ris]['hdr'], nome + '.hdr')
    else:
        for m in ('Diffuse', 'Rough', 'nor_gl'): salva(f[m][ris]['jpg'], nome + '_' + m + '.jpg')
    righe.append('| %s (%s) | %s %s | %s | https://polyhaven.com/a/%s |' % (i['name'], nome, tipo, ris, ', '.join(i['authors']), nome))
open(os.path.join(OUT, 'FONTI.md'), 'w', encoding='utf8').write('\n'.join(righe) + '\n'); print('\n'.join(righe))
