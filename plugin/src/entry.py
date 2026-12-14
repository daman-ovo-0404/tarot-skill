import json
from urllib.parse import urlsplit
from workers import WorkerEntrypoint, Response
from service import rpc

class Default(WorkerEntrypoint):
    async def fetch(self, request):
        u=urlsplit(request.url)
        base=f'{u.scheme}://{u.netloc}'
        if u.path!='/mcp':
            return Response('Not found',status=404)
        if request.headers.get('origin') not in (None,base,'https://chatgpt.com','https://platform.openai.com'):
            return Response('Forbidden',status=403)
        if request.method!='POST':
            return Response('POST required',status=405,headers={'Allow':'POST'})
        if request.headers.get('content-type','').split(';')[0].strip()!='application/json':
            return Response('Expected JSON',status=415)
        if int(request.headers.get('content-length') or 0)>16384:
            return Response('Too large',status=413)
        secret=getattr(self.env,'TAROT_SECRET',None)
        if not secret or len(secret)<32:
            return Response('Service not configured',status=503)
        body=await request.text()
        if len(body)>16384:
            return Response('Too large',status=413)
        try:
            msg=json.loads(body)
        except (ValueError,RecursionError):
            return Response('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}',status=400,headers={'content-type':'application/json'})
        result=rpc(msg,secret,base)
        if result is None:
            return Response(None,status=202)
        return Response(json.dumps(result,ensure_ascii=False),headers={'Content-Type':'application/json','Cache-Control':'no-store'})
