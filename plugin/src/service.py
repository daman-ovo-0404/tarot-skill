import hashlib, hmac, json, secrets, time, re
from engine import SPREADS, ART, deal, reveal, draw_cards, get_time_factor

SP = {'type':'string','enum':list(SPREADS)}
HEX = {'type':'string','pattern':'^[0-9a-f]{64}$'}
PICKS = {'type':'array','items':{'type':'integer','minimum':1,'maximum':78},
         'minItems':1,'maxItems':10,'uniqueItems':True}
SESSION = {'type':'string','pattern':r'^[a-z]+\.[0-9]{10}\.[a-f0-9]{32}$'}
def tool(name, title, text, fields):
    return dict(name=name,title=title,description=text,
                inputSchema=dict(type='object',properties=fields,required=list(fields),additionalProperties=False),
                annotations=dict(readOnlyHint=True,destructiveHint=False,openWorldHint=False))
TOOLS = [
    tool('tarot_prepare','洗牌','Shuffle a fixed tarot spread for user-selected slots. Wait for the user before revealing.',dict(spread=SP)),
    tool('tarot_reveal','翻牌','Reveal the requested distinct slots in order from an existing shuffle. Send its session and commitment unchanged.',dict(session=SESSION,commitment=HEX,picks=PICKS)),
    tool('tarot_draw','代抽','Automatically draw an illustrated spread only when the user wants a tarot reading without choosing slots.',dict(spread=SP))]
FIELDS={t['name']:set(t['inputSchema']['required']) for t in TOOLS}

def session_data(session, secret):
    if not isinstance(session,str) or not re.fullmatch(SESSION['pattern'],session):
        raise ValueError('Invalid session')
    spread,stamp,_=session.split('.')
    if spread not in SPREADS or not 0<=int(time.time())-int(stamp)<=3600:
        raise ValueError('Invalid or expired session. Ask before shuffling again.')
    seed=int.from_bytes(hmac.digest(secret.encode(),session.encode(),'sha256'),'big')
    return spread,seed,get_time_factor((int(stamp)//3600+8)%24)

def run(name,args,secret,base):
    if not isinstance(args,dict) or name not in FIELDS or set(args)!=FIELDS[name]:
        raise ValueError('Unexpected tool or arguments')
    if name=='tarot_reveal':
        picks=args['picks']
        if not isinstance(picks,list) or not isinstance(args['commitment'],str):
            raise ValueError('Invalid arguments')
        r=reveal(*session_data(args['session'],secret),args['commitment'],picks)
    else:
        s=args['spread']
        if not isinstance(s,str) or s not in SPREADS:
            raise ValueError('Unknown spread')
        if name=='tarot_prepare':
            session=f'{s}.{int(time.time())}.{secrets.token_hex(16)}'
            receipt,_=deal(*session_data(session,secret))
            return dict(receipt,session=session,expires_in_seconds=3600)
        r=draw_cards(s,seed=secrets.randbits(128),mode='uniform',
                     time_factor=get_time_factor((int(time.time())//3600+8)%24))
    r.pop('question',None)
    r['seed']=str(r['seed'])
    r['deck']='deck-v0.1'
    for c in r['cards']:
        path,desc=ART[c['card']]
        c['image']=dict(original_url=base+'/deck/'+path,description=desc,
                        rotation_degrees=180 if c['orientation']=='逆位' else 0)
    return r

def rpc(msg,secret,base):
    reply=dict(jsonrpc='2.0',id=msg.get('id') if isinstance(msg,dict) else None)
    def error(code,message):
        return dict(reply,error=dict(code=code,message=message))
    if not isinstance(msg,dict) or msg.get('jsonrpc')!='2.0' or not isinstance(msg.get('method'),str):
        return error(-32600,'Invalid Request')
    if 'id' not in msg:
        return None
    m,p=msg['method'],msg.get('params',{})
    if not isinstance(p,dict):
        return error(-32602,'Invalid params')
    if m=='initialize':
        v=p.get('protocolVersion')
        versions=('2025-03-26','2025-06-18','2025-11-25')
        result=dict(protocolVersion=v if v in versions else versions[-1],capabilities={'tools':{}},
                    serverInfo=dict(name='tarot-skill',version='1.2.0'))
    elif m=='ping':
        result={}
    elif m=='tools/list':
        result=dict(tools=TOOLS)
    elif m=='tools/call':
        if not isinstance(p.get('name'),str) or p['name'] not in FIELDS:
            return error(-32602,'Unknown tool')
        try:
            data=run(p['name'],p.get('arguments'),secret,base)
            result=dict(content=[dict(type='text',text=json.dumps(data,ensure_ascii=False))],structuredContent=data)
        except ValueError as e:
            result=dict(isError=True,content=[dict(type='text',text=str(e))])
    else:
        return error(-32601,'Method not found')
    return dict(reply,result=result)
