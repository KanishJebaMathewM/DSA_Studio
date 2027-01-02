"""Synthetic-only learning reports; no account-level exports."""
from datetime import date, timedelta
from collections import Counter, defaultdict
import hashlib
import json
import re
from pathlib import Path

VERSION = 'learning.v1'

def ingest_learning(db, path):
    with Path(path).open('rb') as f:
        raw = f.read(5_000_001)
    if len(raw)>5_000_000: raise ValueError('Snapshot too large')
    s=json.loads(raw)
    if set(s)!= {'source','synthetic','version','through','from','accounts','actions','profiles'} or s['source']!='synthetic_learning' or s['synthetic'] is not True or s['version']!=1:
        raise ValueError('Unsupported snapshot')
    start,end=map(date.fromisoformat,(s['from'],s['through']))
    if start>end: raise ValueError('Invalid coverage')
    def token(x):
        if not isinstance(x,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',x): raise ValueError('Invalid synthetic identifier')
    ids=set(); events=set(); profiles=set()
    for a in s['accounts']:
        if set(a)!= {'id','signup','referral'}: raise ValueError('Unexpected account fields')
        token(a['id']); token(a['referral'])
        if a['id'] in ids or date.fromisoformat(a['signup'])>end: raise ValueError('Invalid account')
        ids.add(a['id'])
    signup={a['id']:date.fromisoformat(a['signup']) for a in s['accounts']}
    for a in s['actions']:
        if set(a)!= {'id','account','day','kind','topic'}: raise ValueError('Unexpected action fields')
        token(a['id']); token(a['topic']); d=date.fromisoformat(a['day'])
        if a['id'] in events or a['account'] not in ids or a['kind'] not in ('completion','revision') or not max(start,signup[a['account']])<=d<=end: raise ValueError('Invalid action')
        events.add(a['id'])
    for p in s['profiles']:
        if set(p)!= {'id','day','followers'}: raise ValueError('Unexpected profile fields')
        token(p['id']); d=date.fromisoformat(p['day']); key=(p['id'],d)
        if key in profiles or not start<=d<=end or type(p['followers']) is not int or p['followers']<0: raise ValueError('Invalid profile snapshot')
        profiles.add(key)
    canonical=json.dumps(s,sort_keys=True)
    digest=hashlib.sha256(canonical.encode('utf-8')).hexdigest()
    through=end.isoformat()
    status='ingested'
    # Each fixture is a complete replacement for the same cumulative window.
    # Keep only the latest payload, plus version digests for replay detection.
    with db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS learning_snapshot (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS learning_versions (through TEXT PRIMARY KEY, digest TEXT NOT NULL)')
        old=db.execute('SELECT payload FROM learning_snapshot WHERE id=1').fetchone()
        if old:
            previous=json.loads(old[0])
            previous_end=date.fromisoformat(previous['through'])
            # Adopt an existing prototype database without discarding its first snapshot.
            previous_digest=hashlib.sha256(old[0].encode('utf-8')).hexdigest()
            db.execute('INSERT OR IGNORE INTO learning_versions VALUES (?,?)',(previous_end.isoformat(),previous_digest))
        version=db.execute('SELECT digest FROM learning_versions WHERE through=?',(through,)).fetchone()
        if version:
            if version[0]!=digest: raise ValueError('Conflicting snapshot at the same observation cutoff')
            status='already_ingested'
        else:
            if old:
                if end<=previous_end: raise ValueError('Stale unrecognized snapshot')
                if start!=date.fromisoformat(previous['from']): raise ValueError('Advancing snapshots must preserve the cumulative window start')
                db.execute('UPDATE learning_snapshot SET payload=? WHERE id=1',(canonical,))
            else:
                db.execute('INSERT INTO learning_snapshot VALUES (1,?)',(canonical,))
            db.execute('INSERT INTO learning_versions VALUES (?,?)',(through,digest))
    return {'status':status,'accounts':len(ids),'actions':len(events)}

def learning_report(db, name, as_of):
    cutoff=date.fromisoformat(as_of)
    meta={'metric_version':VERSION,'source':'synthetic_learning','filters':{'as_of':as_of}}
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='learning_snapshot'").fetchone(): return {**meta,'coverage':'unavailable','reason':'No synthetic learning snapshot'}
    row=db.execute('SELECT payload FROM learning_snapshot').fetchone()
    if not row: return {**meta,'coverage':'unavailable','reason':'No snapshot'}
    s=json.loads(row[0]); start,end=map(date.fromisoformat,(s['from'],s['through']))
    if not start<=cutoff<=end: return {**meta,'coverage':'unavailable','reason':'Outside observed window'}
    accounts=[a for a in s['accounts'] if date.fromisoformat(a['signup'])<=cutoff]
    actions=[a for a in s['actions'] if date.fromisoformat(a['day'])<=cutoff]
    by={a['id']:set() for a in accounts}; completions={a['id']:set() for a in accounts}
    for a in actions:
        d=date.fromisoformat(a['day']); by[a['account']].add(d)
        if a['kind']=='completion': completions[a['account']].add(d)
    meta.update(data_through=as_of,coverage='complete',sample_size=len(accounts),synthetic=True)
    def rate(n,d): return n/d if d else None
    if name=='activation':
        groups={}
        for a in accounts:
            d=date.fromisoformat(a['signup'])
            if d<start or d+timedelta(days=7)>cutoff: continue
            g=groups.setdefault(a['referral'],[0,0]); g[0]+=1; g[1]+=any(d<=x<=d+timedelta(days=7) for x in completions[a['id']])
        return {**meta,'rows':[{'referral':k,'eligible':v[0],'activated':v[1],'rate':rate(v[1],v[0])} for k,v in sorted(groups.items()) if v[0]>=5],'suppressed_groups':sum(v[0]<5 for v in groups.values()),'reason':'Visit-to-signup attribution unavailable'}
    if name=='retention':
        rows=[]
        for n in (1,7,30):
            eligible=[a for a in accounts if start<=date.fromisoformat(a['signup'])<=cutoff-timedelta(days=n)]
            retained=sum(date.fromisoformat(a['signup'])+timedelta(days=n) in by[a['id']] for a in eligible)
            rows.append({'day':n,'eligible':len(eligible),'retained':retained if len(eligible)>=5 else None,'rate':rate(retained,len(eligible)) if len(eligible)>=5 else None})
        return {**meta,'rows':rows}
    if name=='top-content':
        counts=Counter(); learners=defaultdict(set)
        for a in actions:
            if a['kind']=='completion':
                counts[a['topic']]+=1
                learners[a['topic']].add(a['account'])
        return {**meta,'rows':[{'topic':k,'completions':v} for k,v in counts.most_common() if len(learners[k])>=5]}
    if name=='community':
        groups={}
        for p in s['profiles']:
            if date.fromisoformat(p['day'])<=cutoff: groups.setdefault(p['id'],[]).append(p)
        return {**meta,'rows':[{'profile':k,'followers':v[-1]['followers'],'net_change':v[-1]['followers']-v[0]['followers'] if len(v)>1 else None} for k,items in sorted(groups.items()) for v in [sorted(items,key=lambda x:date.fromisoformat(x['day']))]]}
    if name=='inactivity':
        eligible=[v for v in by.values() if v]; n=sum((cutoff-max(v)).days>=14 for v in eligible)
        return {**meta,'eligible':len(eligible),'at_risk':n if len(eligible)>=5 else None,'model':'unvalidated 14-day recency rule','reason':'Not a trained or evaluated churn model'}
    if name=='engagement':
        return {**meta,'rows':[{'window':n,'active':sum(any(cutoff-timedelta(days=n-1)<=d<=cutoff for d in v) for v in by.values()) if cutoff-timedelta(days=n-1)>=start else None} for n in (1,7,30)]}
    raise ValueError('Unknown report')
