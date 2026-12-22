"""Offline synthetic traffic prototype; no network or production adapters."""
import argparse
import csv
import hashlib
import json
import sqlite3
from datetime import date, timedelta
from pathlib import Path
from .analysis import weekly, coverage, forecast
from .evaluation import churn
from .operations import ingest_operations, operations_report
from .learning import ingest_learning, learning_report

VERSION = 'traffic.v1'
MAX_BYTES = 5_000_000
METRICS = {'visitors', 'pageviews'}

def day(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError('Expected ISO calendar date')
    return value

def connect(path):
    db = sqlite3.connect(path)
    db.execute('CREATE TABLE IF NOT EXISTS facts (day TEXT, metric TEXT, value INTEGER, PRIMARY KEY(day,metric))')
    db.execute('CREATE TABLE IF NOT EXISTS checkpoints (digest TEXT PRIMARY KEY, collected_at TEXT)')
    return db

def ingest(db, path):
    with Path(path).open('rb') as f:
        raw = f.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError('Snapshot exceeds local byte budget')
    data = json.loads(raw)
    if set(data) != {'version','source','synthetic','collected_at','rows'} or data['version'] != 1 or data['source'] != 'synthetic_traffic' or data['synthetic'] is not True:
        raise ValueError('Only version 1 synthetic traffic snapshots are supported')
    collected = day(data['collected_at'])
    rows = []
    seen = set()
    for r in data['rows']:
        if set(r) != {'day','metric','value'} or r['metric'] not in METRICS or type(r['value']) is not int or not 0 <= r['value'] <= 10**12:
            raise ValueError('Invalid or non-allowlisted fact')
        d = day(r['day'])
        if d > collected or (d,r['metric']) in seen:
            raise ValueError('Future or duplicate fact')
        seen.add((d,r['metric']))
        rows.append((d,r['metric'],r['value']))
    digest = hashlib.sha256(raw).hexdigest()
    with db:
        db.execute('BEGIN IMMEDIATE')
        if db.execute('SELECT 1 FROM checkpoints WHERE digest=?',(digest,)).fetchone():
            return {'status':'already_ingested','rows':0}
        # Reject conflicting overlaps until a revision policy is approved.
        for d,m,v in rows:
            old = db.execute('SELECT value FROM facts WHERE day=? AND metric=?',(d,m)).fetchone()
            if old and old[0] != v:
                raise ValueError('Conflicting overlap; explicit revision policy required')
        db.executemany('INSERT OR IGNORE INTO facts VALUES (?,?,?)',rows)
        db.execute('INSERT INTO checkpoints VALUES (?,?)',(digest,collected))
    return {'status':'ingested','rows':len(rows),'sha256':digest}

def report(db, start, end):
    day(start); day(end)
    a,b = date.fromisoformat(start),date.fromisoformat(end)
    if b<a or (b-a).days>3660: raise ValueError('Invalid or excessive reporting window')
    expected = [(a+timedelta(days=i)).isoformat() for i in range((b-a).days+1)]
    result=[]
    for metric in sorted(METRICS):
        rows=dict(db.execute('SELECT day,value FROM facts WHERE metric=? AND day BETWEEN ? AND ?',(metric,start,end)))
        missing=[d for d in expected if d not in rows]
        result.append({'metric':metric,'metric_version':VERSION,'source':'synthetic_traffic','filters':{'from':start,'to':end},'data_through':max(rows,default=None),'sample_size':len(rows),'coverage':'unavailable' if not rows else 'partial' if missing else 'complete','missing_days':missing,'value':sum(rows.values()) if rows and metric=='pageviews' else None,'reason':'Daily unique visitors cannot be summed into period uniques' if metric=='visitors' else None,'daily':[{'day':d,'value':rows.get(d)} for d in expected]})
    return result

def main():
    p=argparse.ArgumentParser(); p.add_argument('--db',default='analytics.sqlite'); sub=p.add_subparsers(dest='command',required=True)
    i=sub.add_parser('ingest'); i.add_argument('snapshot')
    sub.add_parser('catalog')
    oi=sub.add_parser('ingest-operations'); oi.add_argument('snapshot')
    op=sub.add_parser('operations'); op.add_argument('--from',dest='start',required=True); op.add_argument('--to',dest='end',required=True)
    li=sub.add_parser('ingest-learning'); li.add_argument('snapshot')
    lr=sub.add_parser('learning'); lr.add_argument('name',choices=['activation','retention','top-content','community','inactivity','engagement']); lr.add_argument('--as-of',required=True)
    ch=sub.add_parser('churn-evaluate'); ch.add_argument('--as-of',required=True); ch.add_argument('--horizon',type=int,choices=[14,28],default=28)
    dg=sub.add_parser('digest'); dg.add_argument('--as-of',required=True)
    c=sub.add_parser('coverage'); c.add_argument('--as-of',required=True)
    f=sub.add_parser('forecast'); f.add_argument('metric',choices=sorted(METRICS)); f.add_argument('--horizon',type=int,choices=[7,28],required=True)
    r=sub.add_parser('report'); r.add_argument('name',choices=['growth']); r.add_argument('--from',dest='start',required=True); r.add_argument('--to',dest='end',required=True); r.add_argument('--grain',choices=['day','week'],default='day')
    e=sub.add_parser('export'); e.add_argument('dataset',choices=['daily_traffic']); e.add_argument('--format',choices=['json','csv','parquet'],default='json'); e.add_argument('--output',required=True)
    args=p.parse_args()
    with connect(args.db) as db:
        if args.command=='ingest': out=ingest(db,args.snapshot)
        elif args.command=='ingest-operations': out=ingest_operations(db,args.snapshot)
        elif args.command=='operations': out=operations_report(db,args.start,args.end)
        elif args.command=='ingest-learning': out=ingest_learning(db,args.snapshot)
        elif args.command=='learning': out=learning_report(db,args.name,args.as_of)
        elif args.command=='churn-evaluate': out=churn(db,args.as_of,args.horizon)
        elif args.command=='digest':
            end=date.fromisoformat(args.as_of); start=(end-timedelta(days=6)).isoformat(); prior=(end-timedelta(days=13)).isoformat()
            out={'current':report(db,start,args.as_of),'previous':report(db,prior,(end-timedelta(days=7)).isoformat()),'learning':[learning_report(db,n,args.as_of) for n in ('activation','retention','top-content','community','inactivity','engagement')]}
        elif args.command=='catalog': out={'version':VERSION,'source':'synthetic only','supported':sorted(METRICS),'unsupported':{'retention':'approved event history required','activation':'approved account and progress feed required','forecast':'complete historical series required','churn':'observed outcome windows required','community':'approved snapshots required'}}
        elif args.command=='coverage': out=coverage(db,day(args.as_of))
        elif args.command=='forecast': out=forecast(db,args.metric,args.horizon)
        elif args.command=='report':
            out=report(db,args.start,args.end)
            if args.grain=='week': out=weekly(out)
        else:
            rows=[dict(zip(('day','metric','value'),r)) for r in db.execute('SELECT * FROM facts ORDER BY day,metric')]
            if args.format=='parquet':
                import pyarrow as pa
                import pyarrow.parquet as pq
                table=pa.Table.from_pylist([{**r,'metric_version':VERSION,'source':'synthetic_traffic'} for r in rows],schema=pa.schema([('day',pa.string()),('metric',pa.string()),('value',pa.int64()),('metric_version',pa.string()),('source',pa.string())]))
                with Path(args.output).open('xb') as f: pq.write_table(table,f)
                print(json.dumps({'exported':len(rows),'path':args.output})); return
            with Path(args.output).open('x',encoding='utf-8',newline='') as f:
                if args.format=='json': json.dump({'metric_version':VERSION,'source':'synthetic_traffic','rows':rows},f,indent=2)
                else:
                    w=csv.DictWriter(f,fieldnames=['day','metric','value','metric_version','source']); w.writeheader(); w.writerows({**r,'metric_version':VERSION,'source':'synthetic_traffic'} for r in rows)
            out={'exported':len(rows),'path':args.output}
        print(json.dumps(out,indent=2))
if __name__=='__main__': main()
