"""Offline operational facts; no external source connections."""
import json
from datetime import date, timedelta
from pathlib import Path

METRICS = {'github_issues_opened', 'github_issues_closed', 'github_prs_merged', 'ci_failures', 'ci_runs', 'lcp_p75_ms'}

def ingest_operations(db, path):
    with Path(path).open('rb') as stream:
        raw = stream.read(5_000_001)
    if len(raw) > 5_000_000:
        raise ValueError('Snapshot exceeds byte budget')
    data = json.loads(raw)
    if set(data) != {'version','synthetic','rows'} or data['version'] != 1 or data['synthetic'] is not True:
        raise ValueError('Synthetic operations snapshots only')
    rows = {}
    for row in data['rows']:
        if set(row) != {'day','metric','value'} or row['metric'] not in METRICS or type(row['value']) is not int or not 0 <= row['value'] <= 10**12:
            raise ValueError('Invalid operations fact')
        d = date.fromisoformat(row['day']).isoformat()
        if d != row['day'] or (d,row['metric']) in rows:
            raise ValueError('Invalid date or duplicate fact')
        rows[d,row['metric']] = row['value']
    with db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS operations (day TEXT, metric TEXT, value INTEGER, PRIMARY KEY(day,metric))')
        for (d,m),v in rows.items():
            old = db.execute('SELECT value FROM operations WHERE day=? AND metric=?',(d,m)).fetchone()
            if old and old[0] != v:
                raise ValueError('Conflicting operations fact')
            db.execute('INSERT OR IGNORE INTO operations VALUES (?,?,?)',(d,m,v))
    return {'status':'ingested','rows':len(rows)}

def operations_report(db,start,end):
    a,b = date.fromisoformat(start),date.fromisoformat(end)
    if b<a or (b-a).days>3660:
        raise ValueError('Invalid reporting window')
    db.execute('CREATE TABLE IF NOT EXISTS operations (day TEXT, metric TEXT, value INTEGER, PRIMARY KEY(day,metric))')
    start,end = a.isoformat(),b.isoformat()
    days = [(a+timedelta(days=i)).isoformat() for i in range((b-a).days+1)]
    out=[]
    for metric in sorted(METRICS):
        rows=dict(db.execute('SELECT day,value FROM operations WHERE metric=? AND day BETWEEN ? AND ?',(metric,start,end)))
        out.append({'metric':metric,'metric_version':'operations.v1','source':'synthetic','filters':{'from':start,'to':end},'data_through':max(rows,default=None),'sample_size':len(rows),'coverage':'complete' if len(rows)==len(days) else 'partial' if rows else 'unavailable','missing_days':[d for d in days if d not in rows],'value':sum(rows.values()) if len(rows)==len(days) and metric!='lcp_p75_ms' else None,'daily':[{'day':d,'value':rows.get(d)} for d in days],'reason':'Daily percentiles cannot be aggregated into a period percentile' if metric=='lcp_p75_ms' else None})
    return out
