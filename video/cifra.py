"""
Cifratura degli audio della taratura (2026-12-23): il repository e pubblico e gli artefatti si scaricano con qualsiasi account
GitHub, quindi la voce di Dino non esce mai in chiaro. Solo libreria standard (passo a parte, senza le dipendenze di pip), cosi
K-Hub (Apps Script, che ha HMAC-SHA256 ma non AES) la apre con Utilities.computeHmacSha256Signature.

Formato: 'KV1' + nonce (16 byte) + testo cifrato + firma (32 byte).
  chiave di cifratura  kc = HMAC-SHA256(chiave, 'cifra')
  chiave della firma   kf = HMAC-SHA256(chiave, 'firma')
  flusso: blocco i = HMAC-SHA256(kc, nonce + i su 4 byte big endian), XOR con il testo
  firma = HMAC-SHA256(kf, 'KV1' + nonce + testo cifrato): K-Hub la controlla prima di decifrare
La chiave (64 cifre esadecimali) sta nel secret TARATURA_CHIAVE e nella Script Property di K-Hub.

  python3 -I video/cifra.py file...   (chiave in TARATURA_CHIAVE; scrive file.enc e cancella il file in chiaro)
  python3 -I video/cifra.py --prova   (vettore di prova da confrontare con la decifratura di K-Hub)
"""
import sys, os, hmac, hashlib

TESTA = b'KV1'


def _h(k, m):
    return hmac.new(k, m, hashlib.sha256).digest()


def _flusso(kc, nonce, testo):
    out = bytearray(len(testo))
    for i in range(0, len(testo), 32):
        blocco = _h(kc, nonce + (i // 32).to_bytes(4, 'big'))
        for j, b in enumerate(testo[i:i + 32]):
            out[i + j] = b ^ blocco[j]
    return bytes(out)


def cifra(chiave, testo, nonce=None):
    nonce = nonce or os.urandom(16)
    c = _flusso(_h(chiave, b'cifra'), nonce, testo)
    return TESTA + nonce + c + _h(_h(chiave, b'firma'), TESTA + nonce + c)


def decifra(chiave, dati):
    if dati[:3] != TESTA or len(dati) < 51: raise ValueError('formato non valido')
    nonce, c, firma = dati[3:19], dati[19:-32], dati[-32:]
    if not hmac.compare_digest(firma, _h(_h(chiave, b'firma'), dati[:-32])): raise ValueError('firma non valida')
    return _flusso(_h(chiave, b'cifra'), nonce, c)


def chiave():
    k = os.environ.get('TARATURA_CHIAVE', '').strip()
    if len(k) != 64: raise SystemExit('chiave della taratura mancante')
    return bytes.fromhex(k)


def prova():
    k = bytes(range(32))
    v = cifra(k, b'voce di prova KORE77 ' * 3, nonce=bytes(16))
    assert decifra(k, v) == b'voce di prova KORE77 ' * 3
    try: decifra(k, v[:-1] + bytes([v[-1] ^ 1])); assert False
    except ValueError: pass
    print('prova della cifratura: ok', v.hex())


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
    k = chiave()
    for f in sys.argv[1:]:
        with open(f, 'rb') as x: d = x.read()
        with open(f + '.enc', 'wb') as x: x.write(cifra(k, d))
        os.remove(f)
