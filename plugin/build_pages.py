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
    public = Path("public")
    for name in ("index.html", "icon.svg", "manifest.webmanifest", "touch.png",
                 "app.js", "engine.js", "meanings.js", "share.js", "site.css",
                 "lake.webp", "night.webp", "back.webp"):
        z.write(public / name, name)
    for card in json.loads(Path("../assets/deck-v0.1/manifest.json").read_text())["cards"]:
        path = Path("deck") / card["path"]
        z.write(public / path, path)
