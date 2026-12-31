# Prima cella su Colab: cartelle, elenco dei programmi aggiornato e misura della macchina. Non calcola niente.
import json, os, platform, shutil, subprocess as sp
for d in ('input', 'working'): os.makedirs('/content/kh/' + d, exist_ok=True)
sp.run(['apt-get', '-qq', 'update'], capture_output=True)
mem = {r.split(':')[0]: int(r.split()[1]) for r in open('/proc/meminfo')}
try: g = sp.run(['nvidia-smi', '--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], capture_output=True, text=True).stdout.strip().split('\n')
except Exception: g = []
g = [x.split(', ') for x in g if ', ' in x]
print('[prova] ' + json.dumps(dict(ram=round(mem['MemTotal'] / 2**20, 2), libera=round(mem['MemAvailable'] / 2**20, 2), schede=len(g), scheda=g[0][0] if g else '', memoria=int(g[0][1]) if g else 0, disco=round(shutil.disk_usage('/tmp').free / 1e9, 1), shm=round(shutil.disk_usage('/dev/shm').free / 1e9, 1), processori=os.cpu_count(), python=platform.python_version())), flush=True)
