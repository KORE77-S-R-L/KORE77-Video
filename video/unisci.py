"""
Esito del run di taratura dalle parti dei job paralleli (2026-12-23): ogni parola ha il suo job (taratura.py --solo N) che lascia
l artefatto <id>-parte-N con esito.json { esito, parola, grafie } e i tar-(N+1)-G.mp3.enc gia cifrati. Qui, senza chiave e con la
sola libreria standard, si scrive esito.json nel formato chiesto da K-Hub (una parola o parole: [...]) e si copiano accanto solo
gli audio citati. Una parola senza parte (job fallito o scaduto) resta con esito errore e il run diventa 'parziale'.

  python3 -I -S video/unisci.py dati.json cartella-delle-parti <id>
  python3 -I -S video/unisci.py --prova
"""
import sys, os, re, json, shutil

AUDIO_OK = re.compile(r'tar-[0-9]+-[0-9]+\.mp3\.enc')


def parti(dati, cartella, ident):
    elenco = dati.get('parole') if isinstance(dati.get('parole'), list) else [dati]
    multi = 'parole' in dati
    voci, copie = [], []
    for i, p in enumerate(elenco):
        nome = str(p.get('parola') or '') if isinstance(p, dict) else ''
        f = os.path.join(cartella, f'{ident}-parte-{i}', 'esito.json')
        try:
            with open(f) as x: e = json.load(x)
        except Exception:
            e = None
        if not isinstance(e, dict) or e.get('esito') not in ('ok', 'errore'):
            voci.append({'parola': nome, 'esito': 'errore', 'motivo': 'taratura della parola non finita', 'grafie': []}); continue
        grafie = [g for g in (e.get('grafie') or []) if isinstance(g, dict)]
        for g in grafie:
            a = g.get('audio')
            if a is None: continue
            sorgente = os.path.join(cartella, f'{ident}-parte-{i}', str(a))
            if isinstance(a, str) and AUDIO_OK.fullmatch(a) and a.startswith(f'tar-{i + 1}-') and os.path.exists(sorgente): copie.append(sorgente)
            else: g['audio'] = None
        v = {'parola': e.get('parola') or nome, 'esito': e['esito'], 'grafie': grafie}
        if e.get('motivo'): v['motivo'] = e['motivo']
        # grafie non provate per il tempo (taratura.py, 23/12): K-Hub le rimanda in un run dopo
        np = [str(x) for x in (e.get('non_provate') or []) if isinstance(x, str) and 0 < len(x) <= 40][:10] if isinstance(e.get('non_provate'), list) else []
        if np: v['non_provate'] = np
        if e.get('metodo') == 5: v['metodo'] = 5   # provata con la voce nuova (30/12)
        voci.append(v)

    if multi:
        # parziale se una parola non e finita: parte mancante o tempo scaduto nel job (revisione del 23/12)
        esito = {'esito': 'parziale' if any(v.get('esito') == 'errore' and 'non finita' in str(v.get('motivo', '')) for v in voci) else 'ok',
                 'parole': voci}
        assert esito['esito'] in ('ok', 'parziale')
    else:
        v = voci[0]
        esito = {'esito': v['esito'], 'parola': v['parola'], 'grafie': v['grafie']}
        if v.get('motivo'): esito['motivo'] = v['motivo']
        if v.get('metodo'): esito['metodo'] = v['metodo']
    return esito, copie


def prova():
    import tempfile
    d = tempfile.mkdtemp()
    os.makedirs(d + '/t-parte-0'); os.makedirs(d + '/t-parte-2')
    json.dump({'esito': 'ok', 'parola': 'CRM', 'grafie': [{'grafia': 'a', 'audio': 'tar-1-1.mp3.enc'}, {'grafia': 'b', 'audio': '../x.mp3.enc'},
               {'grafia': 'c', 'audio': 'tar-2-1.mp3.enc'}, {'grafia': 'd', 'audio': None}]}, open(d + '/t-parte-0/esito.json', 'w'))
    open(d + '/t-parte-0/tar-1-1.mp3.enc', 'wb').write(b'KV1'); open(d + '/t-parte-0/tar-2-1.mp3.enc', 'wb').write(b'KV1')
    json.dump({'esito': 'errore', 'motivo': 'taratura non riuscita'}, open(d + '/t-parte-2/esito.json', 'w'))
    e, c = parti({'parole': [{'parola': 'CRM'}, {'parola': 'PIM'}, {'parola': 'UX'}]}, d, 't')
    assert e['esito'] == 'parziale' and [v['esito'] for v in e['parole']] == ['ok', 'errore', 'errore'], e
    assert e['parole'][1]['parola'] == 'PIM' and e['parole'][2]['parola'] == 'UX' and e['parole'][2]['motivo'] == 'taratura non riuscita'
    assert [g['audio'] for g in e['parole'][0]['grafie']] == ['tar-1-1.mp3.enc', None, None, None] and [os.path.basename(x) for x in c] == ['tar-1-1.mp3.enc']
    json.dump({'esito': 'errore', 'motivo': 'taratura non finita (tempo scaduto o errore)'}, open(d + '/t-parte-1/esito.json', 'w')) if os.makedirs(d + '/t-parte-1') is None else None
    e, c = parti({'parole': [{'parola': 'CRM'}, {'parola': 'PIM'}]}, d, 't')
    assert e['esito'] == 'parziale' and e['parole'][1]['esito'] == 'errore', e   # tempo scaduto nel job: parziale
    json.dump({'esito': 'errore', 'motivo': 'taratura non riuscita'}, open(d + '/t-parte-1/esito.json', 'w'))
    e, c = parti({'parole': [{'parola': 'CRM'}, {'parola': 'PIM'}]}, d, 't')
    assert e['esito'] == 'ok', e   # errore vero della parola: il run e finito
    e, c = parti({'parola': 'CRM'}, d, 't')
    assert e['esito'] == 'ok' and e['parola'] == 'CRM' and 'parole' not in e
    json.dump({'esito': 'ok', 'parola': 'PIM', 'grafie': [], 'non_provate': ['pim', 7, 'x' * 41]}, open(d + '/t-parte-1/esito.json', 'w'))
    e, c = parti({'parole': [{'parola': 'CRM'}, {'parola': 'PIM'}]}, d, 't')
    assert e['parole'][1]['non_provate'] == ['pim'] and 'non_provate' not in e['parole'][0], e
    json.dump({'esito': 'ok', 'parola': 'PIM', 'grafie': [], 'metodo': 5}, open(d + '/t-parte-1/esito.json', 'w'))
    e, c = parti({'parole': [{'parola': 'CRM'}, {'parola': 'PIM'}]}, d, 't')
    assert e['parole'][1]['metodo'] == 5 and 'metodo' not in e['parole'][0], e
    e, c = parti({'parola': 'PIM'}, d + '/vuota', 't')
    assert e == {'esito': 'errore', 'parola': 'PIM', 'grafie': [], 'motivo': 'taratura della parola non finita'}
    shutil.rmtree(d)
    print('prova dell unione: ok')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--prova']: prova(); sys.exit(0)
    try:
        with open(sys.argv[1]) as x: dati = json.load(x)
        esito, copie = parti(dati if isinstance(dati, dict) else {}, sys.argv[2], sys.argv[3])
        for c in copie: shutil.copy(c, os.path.basename(c))
    except Exception as e:
        print('unione non riuscita:', type(e).__name__, flush=True)
        esito = {'esito': 'errore', 'motivo': 'taratura non riuscita'}
    with open('esito.json', 'w') as x: json.dump(esito, x, ensure_ascii=False, indent=1)
    print('taratura:', esito.get('esito'), len([g for v in esito.get('parole', [esito]) for g in v.get('grafie', []) if g.get('passa')]), 'grafie passano')
