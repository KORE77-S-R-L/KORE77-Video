"""
Riferimento della voce nuova (metodo 5, 29/12) dai segreti VOCE5_RIF_1..8: solo libreria standard, un passo a parte del workflow che e
l unico a vederli. python3 -I -S video/riferimento.py /tmp/voce5   scrive /tmp/voce5/rif.flac.
I segreti in fila sono il base64 di rif.flac (10,15 s) cifrato (KV1, video/cifra.py) con VOCE5_CHIAVE; sono otto (42 KB l uno) perche un segreto di
GitHub tiene al massimo 48 KB. Lo sha256 del file scelto da Dino e scritto qui: un pezzo che manca, scambiato o vecchio non passa. Se manca,
voce.py va nel paracadute con il motivo: mai la voce di prima di nascosto. La voce non sta mai nel repository, nemmeno cifrata.
I nove segreti stanno nell ambiente GitHub voce-5 (limitato al ramo main), non fra quelli del repository, che sono quasi 100 su 100: il lavoro
video di video.yml lo usa solo con il metodo 5. Ognuno si carica da file:   gh secret set VOCE5_RIF_1 -e voce-5 -R KORE77-S-R-L/KORE77-Video < pezzo-1.txt
Sul PC, una volta sola: python video/riferimento.py --prepara rif.flac <cartella nuova>   scrive chiave.txt e pezzo-1..8.txt (non li stampa)
"""
import base64, hashlib, os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cifra as C

SHA = 'b3846162888a2642a17cd7a6bc95428f67f33d8c867baf2638afc471762a414e'   # sha256 di rif.flac
PEZZI, PEZZO_MAX = 8, 48 * 1024


def dividi(b, chiave):
    s = base64.b64encode(C.cifra(chiave, b)).decode(); q = -(-len(s) // PEZZI)
    if q > PEZZO_MAX: raise SystemExit(f'riferimento troppo grande: servono {-(-len(s) // PEZZO_MAX)} segreti, non {PEZZI}')
    return [s[i * q:(i + 1) * q] for i in range(PEZZI)]


def prepara(flac, cartella, sha=SHA):
    b = open(flac, 'rb').read()
    if hashlib.sha256(b).hexdigest() != sha: raise SystemExit('non e il riferimento scelto (sha256 diverso)')
    k = os.urandom(32); os.makedirs(cartella)   # se la cartella c e gia si ferma: mai due chiavi mescolate
    for n, t in [('chiave.txt', k.hex())] + [(f'pezzo-{i + 1}.txt', p) for i, p in enumerate(dividi(b, k))]:
        with open(os.path.join(cartella, n), 'w', newline='') as f: f.write(t)
    print(f'scritti chiave.txt e {PEZZI} pezzi: caricali come segreti e poi cancella la cartella')


def apri(pezzi, chiave, cartella, sha=SHA):
    if not all(pezzi) or len(chiave.strip()) != 64: return False
    try: b = C.decifra(bytes.fromhex(chiave.strip()), base64.b64decode(''.join(p.strip() for p in pezzi), validate=True))   # chiave o firma sbagliata: ValueError
    except ValueError: return False
    if hashlib.sha256(b).hexdigest() != sha: return False
    shutil.rmtree(cartella, ignore_errors=True); os.makedirs(cartella, mode=0o700)
    with open(os.open(os.path.join(cartella, 'rif.flac'), os.O_WRONLY | os.O_CREAT | getattr(os, 'O_BINARY', 0), 0o600), 'wb') as f: f.write(b)
    return True


def prova():
    import contextlib, io, tempfile
    b = b'finto riferimento' * 99; sha = hashlib.sha256(b).hexdigest()
    with tempfile.TemporaryDirectory() as t:
        d, c, f = os.path.join(t, 'v'), os.path.join(t, 'c'), os.path.join(t, 'f'); open(f, 'wb').write(b)
        with contextlib.redirect_stdout(io.StringIO()) as detto: prepara(f, c, sha)
        leggi = lambda n: open(os.path.join(c, n)).read()
        k = leggi('chiave.txt'); p = [leggi(f'pezzo-{i + 1}.txt') for i in range(PEZZI)]
        assert k not in detto.getvalue() and p[0] not in detto.getvalue()
        assert apri([x + '\n' for x in p], k + '\n', d, sha) and open(os.path.join(d, 'rif.flac'), 'rb').read() == b
        shutil.rmtree(d)
        for x in (p[:-1] + [''], [p[1], p[0]] + p[2:], [p[0][:-1] + '*'] + p[1:]): assert not apri(x, k, d, sha) and not os.path.exists(d)
        for x in ('', 'a5' * 32, 'zz' * 32): assert not apri(p, x, d, sha) and not os.path.exists(d)
        assert not apri(p, k, d, '1' * 64) and not os.path.exists(d)
        for x in (lambda: prepara(f, c + '2'), lambda: dividi(b'x' * 300000, b'k' * 32)):
            try: x(); assert False, 'doveva fermarsi'
            except SystemExit: pass
    print('riferimento.py: prova ok')


if __name__ == '__main__':
    if sys.argv[1:] == ['--prova']: prova(); sys.exit(0)
    if sys.argv[1:2] == ['--prepara']: prepara(sys.argv[2], sys.argv[3]); sys.exit(0)
    ok = apri([os.environ.pop(f'VOCE5_RIF_{i}', '') for i in range(1, PEZZI + 1)], os.environ.pop('VOCE5_CHIAVE', ''), sys.argv[1])
    print('riferimento della voce nuova:', 'ok' if ok else 'manca')
