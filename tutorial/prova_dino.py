"""Le conferme a mano di Dino (dino, 24/12) arrivano a tutti e tre gli script dei tutorial che leggono il dizionario del copione:
voce_tutorial (provato sul percorso vero in prova_voce.py), sotto_musica e misura_tutorial. Qui si controlla nel sorgente, senza
modelli, che ognuno chiami V.dati_voce con diz E dino del copione (una chiamata senza dino ignorerebbe le conferme di Dino).
  python tutorial/prova_dino.py"""
import ast, sys

for f in ('tutorial/voce_tutorial.py', 'tutorial/sotto_musica.py', 'tutorial/misura_tutorial.py'):
    chiamate = [n for n in ast.walk(ast.parse(open(f, encoding='utf-8').read())) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
                and n.func.attr == 'dati_voce']
    assert len(chiamate) == 1, f'{f}: una chiamata a V.dati_voce attesa, trovate {len(chiamate)}'
    d = chiamate[0].args[0]
    chiavi = {k.value for k in d.keys} if isinstance(d, ast.Dict) else set()
    assert chiavi == {'diz', 'dino'}, f'{f}: dati_voce senza diz e dino del copione ({sorted(chiavi)})'
print('prova delle conferme di Dino nei tre script dei tutorial: ok', flush=True)
sys.exit(0)
