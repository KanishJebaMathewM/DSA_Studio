from pathlib import Path
import json
import pytest
from dsa_analytics.cli import connect
from dsa_analytics.learning import ingest_learning, learning_report
FIX=Path(__file__).parents[1]/'fixtures/learning.json'
def test_learning_reports(tmp_path):
    db=connect(tmp_path/'a.db')
    assert learning_report(db,'retention','2026-12-23')['coverage']=='unavailable'
    assert ingest_learning(db,FIX)['status']=='ingested'
    assert ingest_learning(db,FIX)['status']=='already_ingested'
    assert learning_report(db,'activation','2026-12-23')['rows'][0]['rate']==1
    assert learning_report(db,'retention','2026-12-23')['rows'][2]['rate']==1
    assert learning_report(db,'community','2026-12-23')['rows'][0]['net_change']==7
    assert learning_report(db,'top-content','2026-12-23')['rows'][0]['completions']==30
    assert learning_report(db,'inactivity','2026-12-23')['at_risk']==10
    assert learning_report(db,'engagement','2026-12-23')['rows'][2]['active']==10
    assert learning_report(db,'retention','2026-12-24')['coverage']=='unavailable'
def test_private_fields_rejected(tmp_path):
    s=json.loads(FIX.read_text()); s['accounts'][0]['email']='synthetic@example.invalid'; p=tmp_path/'bad.json'; p.write_text(json.dumps(s))
    with pytest.raises(ValueError): ingest_learning(connect(tmp_path/'a.db'),p)
def test_incomplete_followup(tmp_path):
    db=connect(tmp_path/'a.db'); ingest_learning(db,FIX)
    assert learning_report(db,'retention','2026-11-02')['rows'][2]['rate'] is None
    assert learning_report(db,'activation','2026-11-02')['rows']==[]
