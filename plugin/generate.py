"""Prepare a Worker using exactly the repository's draw and pick-v1 functions."""
from pathlib import Path
import os, json, hashlib, shutil
os.chdir(Path(__file__).resolve().parent)
p = Path('../assets/deck-v0.1')
deck = json.loads((p/'manifest.json').read_text())['cards']
assert len(set(c['engine_key'] for c in deck)) == len(deck) == 78
out=Path('public/deck')
out.mkdir(exist_ok=True)
for card in deck:
    src=p/card['path']
    assert src.parent==p and hashlib.sha256(src.read_bytes()).hexdigest()==card['sha256']
    shutil.copyfile(src,out/src.name)
auto=Path('../scripts/draw.py').read_text().split('DECK_DIR =')[0]
pick=Path('../scripts/self_draw.py').read_text()
pick=pick[pick.index('VERSION ='):pick.index('def state_path')] + pick[pick.index('def reveal'):pick.index('def main')]
Path('src/engine.py').write_text(auto+'\n'+pick.replace('draw.', '')+'\nART = '+repr({c['engine_key']:(c['path'],c['description']) for c in deck})+'\n')
