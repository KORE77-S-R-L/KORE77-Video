"""Rifa avatar/pacchetti.json: i pacchetti Python della sessione di Kaggle a versione e impronta fisse, indirette comprese. Serve solo se cambia COMFY in sessione.py.
   python avatar/pacchetti.py            legge i metadati di PyPI, non scarica e non installa niente
   python avatar/pacchetti.py --prova    scelta dei pacchetti con una macchina finta, senza rete
Torch e numpy restano quelli della macchina di Kaggle. La sessione installa solo cio che li manca (mancanti in sessione.py)."""
import json, os, re, sys, urllib.request as U
from pip._vendor.packaging.requirements import Requirement as Q
from pip._vendor.packaging.utils import canonicalize_name as C, parse_wheel_filename as W
from pip._vendor.packaging.specifiers import SpecifierSet
from pip._vendor.packaging.version import Version as V, InvalidVersion
try:
    from pip._vendor import truststore; truststore.inject_into_ssl()
except Exception: pass
QUI = os.path.dirname(os.path.abspath(__file__)); PY = ('3.11', '3.12', '3.13'); FERMI = {'torch', 'torchvision', 'torchaudio', 'numpy'}; memo = {}
def giu(u): return U.urlopen(u, timeout=60).read()
def info(n, v=''):
    k = n + '/' + v
    if k not in memo: memo[k] = json.loads(giu(f'https://pypi.org/pypi/{n}/{v + "/" if v else ""}json'))
    return memo[k]
def adatti(files):   # ruote per Linux x86_64 e Python 3.11-3.13
    o = {}
    for f in files:
        if f['packagetype'] != 'bdist_wheel' or f['yanked']: continue
        for t in W(f['filename'])[3]:
            m = re.match(r'(?:manylinux_2_(\d+)|manylinux(?:1|2010|2014)|linux)_x86_64$', t.platform)
            if t.platform != 'any' and not (m and int(m[1] or 0) <= 35): continue
            for p in PY:
                if not SpecifierSet(f.get('requires_python') or '').contains(p + '.9'): continue   # una ruota py3 può chiedere un Python più nuovo
                c = 'cp' + p.replace('.', ''); abi3 = t.abi == 'abi3' and re.match(r'cp3\d+$', t.interpreter) and int(t.interpreter[3:]) <= int(p[2:])
                if t.interpreter in ('py3', 'py2.py3') or (t.interpreter == c and t.abi in (c, 'none')) or abi3: o.setdefault(p, set()).add(f['digests']['sha256'])
    return set().union(*o.values()) if set(o) == set(PY) else set()
def vale(q, extra, p):
    a = dict(python_version=p, python_full_version=p + '.0', sys_platform='linux', platform_system='Linux', os_name='posix', platform_machine='x86_64', implementation_name='cpython', platform_python_implementation='CPython')
    return not q.marker or any(q.marker.evaluate(dict(a, extra=e)) for e in [''] + sorted(extra))
def risolvi(radici):
    vincoli, extra, scelte = {}, {}, {}
    for giro in range(30):
        vincoli, ext2, coda, visti = {}, {}, [(Q(r), 'ComfyUI') for r in radici], set()
        while coda:
            q, da = coda.pop(0); n = C(q.name)
            if n in FERMI: continue
            vincoli.setdefault(n, []).append(q.specifier); ext2.setdefault(n, set()).update(q.extras)
            if n in visti or n not in scelte: continue
            visti.add(n); coda += [(d, n) for d in map(Q, info(n, scelte[n])['info']['requires_dist'] or []) if any(vale(d, ext2[n], p) for p in PY)]
        nuove = {}
        for n, sp in vincoli.items():
            vv = []
            for v, f in info(n)['releases'].items():
                try: x = V(v)
                except InvalidVersion: continue
                if not x.is_prerelease and all(x in s for s in sp) and adatti(f): vv.append((x, v))
            if not vv: sys.exit(f'nessuna versione di {n} va bene: {[str(s) for s in sp]}')
            nuove[n] = max(vv)[1]
        if nuove == scelte and ext2 == extra: return scelte, extra
        scelte, extra = nuove, ext2
    sys.exit('le versioni non si fermano')
def prova():
    s = open(os.path.join(QUI, 'sessione.py'), encoding='utf8').read(); b = json.load(open(os.path.join(QUI, 'pacchetti.json'), encoding='utf8')); g = {}
    assert b['comfy'] == re.search(r"COMFY='([0-9a-f]{40})'", s)[1], 'COMFY cambiato: rifare pacchetti.json'
    exec(re.search(r'^def mancanti.*?(?=^def )', s, re.S | re.M)[0], g); m = g['mancanti']; nomi = lambda t: [r.split('==')[0] for r in t.splitlines()]
    tutti = m(b, lambda n: None); assert set(nomi(tutti)) <= set(b['pacchetti']) and len(nomi(tutti)) > 60 and all(re.fullmatch(r'[a-z0-9-]+==[\w.]+( --hash=sha256:[0-9a-f]{64})+', r) for r in tutti.splitlines())
    assert m(b, lambda n: b['pacchetti'][n]['v']) == '', 'macchina gia a posto: niente da installare'
    v = lambda n: '4.0.0' if n == 'transformers' else b['pacchetti'][n]['v']; assert nomi(m(b, v)) == ['transformers'], 'versione vecchia: solo quella'
    w = lambda rp: [dict(packagetype='bdist_wheel', yanked=False, filename='x-1.0-py3-none-any.whl', digests=dict(sha256='a'), requires_python=rp)]
    assert adatti(w(None)) == adatti(w('>=3.9')) == {'a'} and not adatti(w('>=3.13')), 'requires_python non guardato'
    print('pacchetti.py: prova ok,', len(b['pacchetti']), 'pacchetti')
def scrivi(rad, file, chiave, valore):
    """Versioni e impronte di quelle radici e di tutto cio che serve loro (usata anche da cadenza/pacchetti.py)."""
    sc, ex = risolvi(rad); p = {}
    for n in sorted(sc):
        r = []
        for d in map(Q, info(n, sc[n])['info']['requires_dist'] or []):
            si = [vale(d, ex[n], v) for v in PY]
            if C(d.name) in FERMI or not any(si): continue
            if not all(si) or 'python' in str(d.marker or ''): r.append(f'{d.name}{d.specifier}; {d.marker}')
            else: r.append(f'{d.name}{d.specifier}')
        p[n] = dict(v=sc[n], r=r, h=sorted(adatti(info(n)['releases'][sc[n]])))
    with open(file, 'w', encoding='utf8', newline='\n') as f: f.write('{"%s": "%s", "radici": %s, "pacchetti": {\n' % (chiave, valore, json.dumps(rad)) + ',\n'.join(f' {json.dumps(n)}: {json.dumps(x)}' for n, x in p.items()) + '\n}}\n')
    print(len(p), 'pacchetti:', ' '.join(f'{n}=={x["v"]}' for n, x in p.items()))
if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
elif __name__ == '__main__':
    s = open(os.path.join(QUI, 'sessione.py'), encoding='utf8').read(); comfy = re.search(r"COMFY='([0-9a-f]{40})'", s)[1]
    rad = [r.strip() for r in giu(f'https://raw.githubusercontent.com/Comfy-Org/ComfyUI/{comfy}/requirements.txt').decode().splitlines() if r.strip() and not r.startswith('#')] + ['gguf>=0.13.0']; rad = [r for r in rad if C(Q(r).name) not in FERMI]
    scrivi(rad, os.path.join(QUI, 'pacchetti.json'), 'comfy', comfy)
