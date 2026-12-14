"""Run after packaging. Pass the HTTP MCP endpoint to test."""
import json, sys, tempfile, zipfile, subprocess
from pathlib import Path
from urllib.request import Request,urlopen
from PIL import Image
def rpc(method,params,notification=False):
    msg=dict(jsonrpc='2.0',method=method,params=params)
    if not notification:
        msg['id']=42
    req = Request(sys.argv[1], json.dumps(msg).encode(), headers={
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        'User-Agent': 'tarot-notes-verify/1.2.0',
    })
    with urlopen(req, timeout=45) as f:
        if notification:
            assert f.status==202
            return
        return json.load(f)['result']
def call(name,args,err=False):
    r=rpc('tools/call',dict(name='tarot_'+name,arguments=args))
    assert r.get('isError',False)==err,r
    if not err:
        return r['structuredContent']
assert rpc('initialize',dict(protocolVersion='2025-11-25'))['capabilities']=={'tools':{}}
rpc('notifications/initialized',{},True)
assert len(rpc('tools/list',{})['tools'])==3
with tempfile.TemporaryDirectory() as tmp:
    with zipfile.ZipFile('build/Tarot-Notes-1.2.0.zip') as z:
        assert len([i for i in z.namelist() if i.endswith('.jpg')])==78
        assert z.testzip() is None
        z.extractall(tmp)
    loc=Path(tmp)/'skills/tarot/scripts'
    sys.path.insert(0,str(loc))
    import draw,self_draw
    for spread in draw.SPREADS:
        a=call('prepare',dict(spread=spread))
        assert not {'seed','cards'} & set(a)
        picks=list(range(78,78-a['count'],-1))
        args=dict(session=a['session'],commitment=a['commitment'],picks=picks)
        call('reveal',dict(args,picks=[0]*len(picks)),True)
        call('reveal',dict(args,commitment='0'*64),True)
        if len(picks)>1:
            call('reveal',dict(args,picks=[1]*len(picks)),True)
        r=call('reveal',args)
        assert r==call('reveal',args)
        auto=call('draw',dict(spread=spread))
        for data,expected in [(r,self_draw.reveal(spread,int(r['seed']),r['time_factor'],a['commitment'],picks)),(auto,draw.draw_cards(spread,seed=int(auto['seed']),time_factor=auto['time_factor'],mode='uniform'))]:
            assert [dict((k,v) for k,v in c.items() if k!='image') for c in data['cards']]==expected['cards']
            receipt=Path(tmp)/'receipt.json'
            receipt.write_text(json.dumps(data))
            jpg=Path(tmp)/'spread.jpg'
            subprocess.run([sys.executable,str(loc/'render.py'),str(receipt),str(jpg)],check=True)
            with Image.open(jpg) as im:
                im.verify()
        print(spread,'OK')
    call('draw',dict(spread='single',question='unexpected'),True)
