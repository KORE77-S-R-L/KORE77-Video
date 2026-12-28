"""
Riferimento della voce 4 dai sette segreti VOCE4_RIF_1..7 (27/12, condizioni di audit): solo libreria standard, un passo a parte del
workflow che e l unico a vederli. Sette e non cinque (28/12): 222 KB in base64 non entrano in cinque segreti da 48 KB, il massimo di GitHub. python3 -I -S video/riferimento.py <cartella fuori dal lavoro>
I segreti in fila sono il base64, cifrato (KV1, video/cifra.py) con la chiave propria VOCE4_CHIAVE, di uno zip con rif.flac (10,1 s) e centro.json (il centro del timbro, 192 numeri). Lo sha256 e scritto
qui: un pezzo che manca, scambiato o vecchio non passa. Nel log solo "riferimento 4: ok" o "riferimento 4: manca"; se manca voce.py va
nel paracadute con il motivo, che K-Hub avvisa: mai la voce vecchia di nascosto.
"""
import base64, hashlib, io, os, shutil, sys, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cifra as C

SHA = '7e397be738430634afe098c13fa6eeeef8cf84694e847c3a8575b416b48d6b76'   # sha256 dello zip caricato nei segreti
NOMI = ('rif.flac', 'centro.json')
PEZZI = 7


def apri(pezzi, chiave, cartella, sha):
    if not all(pezzi) or len(chiave.strip()) != 64: return False
    try: b = C.decifra(bytes.fromhex(chiave.strip()), base64.b64decode(''.join(p.strip() for p in pezzi), validate=True))   # chiave o firma sbagliata: ValueError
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
    b = b.getvalue(); k = '5a' * 32; s = base64.b64encode(C.cifra(bytes.fromhex(k), b)).decode(); q = len(s) // PEZZI + 1; p = [s[i * q:(i + 1) * q] for i in range(PEZZI)]; sha = hashlib.sha256(b).hexdigest()
    with tempfile.TemporaryDirectory() as t:
        d = os.path.join(t, 'v')
        assert apri(p, k, d, sha) and sorted(os.listdir(d)) == sorted(NOMI) and open(os.path.join(d, 'rif.flac')).read() == 'finto rif.flac'
        shutil.rmtree(d)
        for x in (p[:-1] + [''], [p[1], p[0]] + p[2:], [p[0][:-1] + '*'] + p[1:]): assert not apri(x, k, d, sha) and not os.path.exists(d)
        for x in ('', 'a5' * 32, 'zz' * 32): assert not apri(p, x, d, sha) and not os.path.exists(d)
        assert not apri(p, k, d, '1' * 64) and not os.path.exists(d)
    print('riferimento.py: prova ok')


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    ok = apri([os.environ.pop(f'VOCE4_RIF_{i}', '') for i in range(1, PEZZI + 1)], os.environ.pop('VOCE4_CHIAVE', ''), sys.argv[1], SHA)
    print('riferimento 4:', 'ok' if ok else 'manca')
