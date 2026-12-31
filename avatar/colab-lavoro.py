# Seconda cella su Colab: fa girare la sessione di sempre come programma a parte, ne riporta le righe e intanto segna i consumi.
import json, os, shutil, subprocess as sp, sys, threading, time
picchi = dict(libera=1e9, scheda=0, disco=1e9); vivo = [True]
def dillo(): print('[picchi] ' + json.dumps(picchi), flush=True)
def occhio():
    n = 0
    while vivo[0]:
        try:
            picchi['libera'] = min(picchi['libera'], round([int(r.split()[1]) for r in open('/proc/meminfo') if r.startswith('MemAvailable')][0] / 2**20, 2))
            picchi['disco'] = min(picchi['disco'], round(shutil.disk_usage('/tmp').free / 1e9, 1))
            picchi['scheda'] = max(picchi['scheda'], int(sp.run(['nvidia-smi', '--query-gpu=memory.used', '--format=csv,noheader,nounits'], capture_output=True, text=True).stdout.split()[0]))
        except Exception: pass
        n += 1
        if n % 20 == 0: dillo()   # ogni minuto circa: se la macchina cade, l'ultima misura è già nel log
        time.sleep(3)
threading.Thread(target=occhio, daemon=True).start()
p = sp.Popen([sys.executable, '-u', '/content/kh/lavoro.py'], stdout=sp.PIPE, stderr=sp.STDOUT, text=True, errors='replace'); bene = False
for r in p.stdout:
    print(r.rstrip(), flush=True); bene = bene or 'FINE: riuscito' in r
p.wait(); vivo[0] = False; dillo()
if not bene:
    print('[prova] codice di uscita', p.returncode)
    try: print('\n'.join('[calcolo] ' + r for r in open('/tmp/comfy0.log', errors='replace').read()[-3000:].split('\n')), flush=True)
    except Exception: pass
