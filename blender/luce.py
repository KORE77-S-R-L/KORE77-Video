"""Scarica una luce da studio di Poly Haven (CC0, https://polyhaven.com/license) e ne controlla l md5 dichiarato dalla loro API. Uso: python3 blender/luce.py nome cartella"""
import json, os, sys, hashlib, urllib.request
def leggi(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'scene-test/1.0'}), timeout=60).read()
nome, out = sys.argv[1:3]; v = json.loads(leggi('https://api.polyhaven.com/files/' + nome))['hdri']['2k']['hdr']; d = leggi(v['url'])
assert hashlib.md5(d).hexdigest() == v['md5'], 'md5 diverso'
os.makedirs(out, exist_ok=True); open(os.path.join(out, nome + '.hdr'), 'wb').write(d); print(nome, len(d))
