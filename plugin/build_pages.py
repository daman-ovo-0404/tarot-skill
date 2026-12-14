"""Build the independent Cloudflare Pages upload from the validated deck."""
from pathlib import Path
import json, sys, zipfile
import generate  # validates deck, generates CLI-compatible engine and stages assets
sys.path.insert(0, 'src')
from service import TOOLS
from engine import CARDS, SPREADS, ART

dest=Path('build')
dest.mkdir(exist_ok=True)
js=Path('pages.js').read_text()
for key in ('TOOLS','CARDS','SPREADS','ART'):
    js+='\nconst '+key+'='+json.dumps(globals()[key],ensure_ascii=False)+';\n'
(dest/'_worker.js').write_text(js)
with zipfile.ZipFile(dest/'Tarot-Pages-MCP.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('_worker.js',js)
    z.writestr('_routes.json',json.dumps({'version':1,'include':['/mcp'],'exclude':[]}))
    for p in [Path('public/index.html'),Path('public/icon.svg'),*sorted(Path('public/deck').glob('*.jpg'))]:
        z.write(p,p.relative_to('public'))
