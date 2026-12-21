import json, os, re, sys, zipfile
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
base=sys.argv[1].rstrip('/')
if not re.fullmatch(r'https://[a-z0-9-]+(?:\.[a-z0-9-]+)+',base):
    sys.exit('Supply the actual HTTPS origin')
site='https://github.com/daman-ovo-0404/tarot-skill'
dev='daman-ovo-0404'
cases=[
('帮我抽一张塔罗牌，聊聊今天的创作。','single','Return one card, orientation and reflective prompt.'),
('用三牌阵帮我代抽，看看我最近的工作节奏。','three','Show three cards in past, present and future order.'),
('请代抽一组月亮牌阵，只看文字。','moon','Return four positions without displaying images.'),
('凯尔特十字我自己选，先洗牌。','celtic','Wait for ten choices after showing the commitment. No cards yet.'),
('三牌阵我自己选。先洗牌。','three','Wait for choices. In the next turn send 17/3/52. Reveal exactly those slots in order.')]
positive=[dict(prompt=p,description='Test '+s+' spread',expected_behavior=e,tools_triggered=('tarot_draw' if i<3 else 'tarot_prepare' if i==3 else 'tarot_prepare, tarot_reveal')) for i,(p,s,e) in enumerate(cases)]
negative=[dict(prompt=p,description=d) for p,d in [('帮我改简历。','Unrelated editing task'),('介绍塔罗牌的历史，不抽牌。','History without a reading'),('用 Python 实现扑克牌洗牌。','Playing card programming question')]]
ui=dict(displayName='Tarot Notes',shortDescription='Illustrated tarot in Chinese',longDescription='Choose your own numbered cards or draw automatically from 78 illustrations across six spreads. Explore the artwork in Chinese and replay your draw. For creative reflection and entertainment only. A self-pick session lasts one hour.',developerName=dev,category='Lifestyle',websiteURL=base+'/',supportURL=base+'/#support',privacyPolicyURL=base+'/#privacy',termsOfServiceURL=base+'/#terms',defaultPrompt=[c[0] for c in cases[:2]]+[cases[3][0]],brandColor='#211931',logo='./assets/icon.svg',composerIcon='./assets/icon.svg')
ext=dict(interface=ui,review=dict(test_cases=dict(positive=positive,negative=negative),commerce=False),publication=dict(translations={'zh-CN':dict(subtitle='看牌面，聊聊你的选择',description='在六种牌阵里自选数字或代抽，结合 78 张插画和你的问题，用中文聊聊新的可能。仅供娱乐与自我反思。')}))
meta=dict(name='tarot-notes',version='1.2.0',description=ui['longDescription'],author=dict(name=dev,url=site),repository=site,keywords=['tarot','塔罗','illustration'],extensions={'com.openai':ext})
cfg=dict(mcpServers={'tarot':dict(url=base+'/mcp',extensions={'com.openai':dict(auth=dict(type='none'))})})
folder=Path('build')
folder.mkdir(exist_ok=True)
f=folder/'Tarot-Notes-1.2.0.zip'
with zipfile.ZipFile(f,'w',zipfile.ZIP_DEFLATED) as z:
    for name,val in [('plugin',meta),('mcp',cfg)]:
        z.writestr(name+'.json',json.dumps(val,ensure_ascii=False,indent=2))
    z.write('public/icon.svg','assets/icon.svg')
    z.write('../LICENSE','LICENSE')
    z.writestr('ARTWORK.txt','Illustrations may be distributed and displayed as part of this plugin only. All other rights reserved. The code license does not cover the illustrations.')
    z.write('instructions.md','skills/tarot/SKILL.md')
    for sub in ('assets/deck-v0.1','scripts','references'):
        for item in sorted((Path('..')/sub).iterdir()):
            if item.suffix in {'.py','.jpg','.json','.md'}:
                z.write(item,'skills/tarot/'+sub+'/'+item.name)
print(f)
