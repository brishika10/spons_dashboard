import json,statistics
L=lambda t:json.load(open(f'data/seed/{t}.json',encoding='utf-8'))
ASOF='2025-04-11T23:59:59+05:30'
oh=[r for r in L('opportunity_history') if r['effective_at']<=ASOF]
latest={}
for r in sorted(oh,key=lambda r:(r['effective_at'],r['history_id'])): latest[r['opportunity_id']]=r
st=lambda s:[r for r in latest.values() if r['stage']==s]
conf=st('partner_confirmed');lost=st('lost');wd=st('withdrawn')
openS=[r for r in latest.values() if r['stage'] in('prospecting','contacted','proposal_sent','negotiating')]
print('confirmed',len(conf),sum(r['confirmed_value_inr'] for r in conf))
print('open',len(openS),sum(r['proposed_value_inr'] for r in openS),'lost',len(lost),'wd',len(wd))
bq={}
for r in sorted([r for r in L('brand_qualification') if r['effective_at']<=ASOF],key=lambda r:(r['effective_at'],r['history_id'])): bq[r['brand_id']]=r
print('qualified',sum(1 for r in bq.values() if r['qualification_status']=='qualified'))
opp={o['opportunity_id']:o for o in L('partner_opportunities')}
from collections import defaultdict
c=defaultdict(lambda:[0,0])
for k,r in latest.items():
  n=opp[k]['originating_campaign_name'];c[n][1]+=1
  if r['stage']=='partner_confirmed':c[n][0]+=1
print(dict(c))
# days to confirm
allh=L('opportunity_history');d=[]
for k in opp:
  h=sorted([r for r in allh if r['opportunity_id']==k],key=lambda r:r['effective_at'])
  cf=[r for r in h if r['stage']=='partner_confirmed']
  if cf:
    import datetime as D;p=lambda s:D.datetime.fromisoformat(s)
    d.append((p(cf[0]['effective_at'])-p(h[0]['effective_at'])).days)
print('median days to confirm',statistics.median(d))
# reverted deal
for k in opp:
  h=sorted([r for r in allh if r['opportunity_id']==k],key=lambda r:r['effective_at'])
  ss=[r['stage'] for r in h]
  if 'partner_confirmed' in ss and ss[-1]!='partner_confirmed':print('reverted',k,[(r['stage'],r['effective_at'][:10]) for r in h])
