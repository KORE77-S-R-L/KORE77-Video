"""
Riferimento della voce 4 dai cinque segreti VOCE4_RIF_1..5 (27/12, condizioni di audit): solo libreria standard, un passo a parte del
workflow che e l unico a vederli. python3 -I -S video/riferimento.py <cartella fuori dal lavoro>
I segreti in fila sono il base64 di uno zip con rif.flac (10,1 s) e centro.json (il centro del timbro, 192 numeri). Lo sha256 e scritto
qui: un pezzo che manca, scambiato o vecchio non passa. Nel log solo "riferimento 4: ok" o "riferimento 4: manca"; se manca voce.py va
nel paracadute con il motivo, che K-Hub avvisa: mai la voce vecchia di nascosto.
"""
import base64, hashlib, io, os, shutil, sys, zipfile

SHA = '7e397be738430634afe098c13fa6eeeef8cf84694e847c3a8575b416b48d6b76'   # sha256 dello zip caricato nei segreti
NOMI = ('rif.flac', 'centro.json')


def apri(pezzi, cartella, sha):
    if not all(pezzi): return False
    try: b = base64.b64decode(''.join(p.strip() for p in pezzi), validate=True)
    except ValueError: return False
    if hashlib.sha256(b).hexdigest() != sha: return False
    shutil.rmtree(cartella, ignore_errors=True); os.makedirs(cartella, mode=0o700)
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        for n in NOMI:
            with open(os.open(os.path.join(cartella, n), os.O_WRONLY | os.O_CREAT, 0o600), 'wb') as f: f.write(z.read(n))
    return True


def prova():
    import tempfile
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n in NOMI: z.writestr(n, 'finto ' + n)
    b = b.getvalue(); s = base64.b64encode(b).decode(); q = len(s) // 5 + 1; p = [s[i * q:(i + 1) * q] for i in range(5)]; sha = hashlib.sha256(b).hexdigest()
    with tempfile.TemporaryDirectory() as t:
        d = os.path.join(t, 'v')
        assert apri(p, d, sha) and sorted(os.listdir(d)) == sorted(NOMI) and open(os.path.join(d, 'rif.flac')).read() == 'finto rif.flac'
        shutil.rmtree(d)
        for x in (p[:4] + [''], [p[1], p[0]] + p[2:], [p[0][:-1] + '*'] + p[1:]): assert not apri(x, d, sha) and not os.path.exists(d)
        assert not apri(p, d, '1' * 64) and not os.path.exists(d)
    print('riferimento.py: prova ok')


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    ok = apri([os.environ.pop(f'VOCE4_RIF_{i}', '') for i in range(1, 6)], sys.argv[1], SHA)
    print('riferimento 4:', 'ok' if ok else 'manca')
