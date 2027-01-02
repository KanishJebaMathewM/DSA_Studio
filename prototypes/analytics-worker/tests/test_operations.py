import json
import sqlite3
import pytest
from dsa_analytics.operations import ingest_operations, operations_report

def test_operations(tmp_path):
    db=sqlite3.connect(':memory:')
    p=tmp_path/'ops.json'
    rows=[{'day':'2026-12-01','metric':'ci_runs','value':0},{'day':'2026-12-01','metric':'lcp_p75_ms','value':1000}]
    p.write_text(json.dumps({'version':1,'synthetic':True,'rows':rows}))
    ingest_operations(db,p); ingest_operations(db,p)
    report={r['metric']:r for r in operations_report(db,'2026-12-01','2026-12-01')}
    assert report['ci_runs']['value']==0
    assert report['lcp_p75_ms']['value'] is None
    assert report['ci_failures']['coverage']=='unavailable'
    rows[0]['value']=1
    p.write_text(json.dumps({'version':1,'synthetic':True,'rows':rows}))
    with pytest.raises(ValueError): ingest_operations(db,p)
