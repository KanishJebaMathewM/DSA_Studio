import json
from pathlib import Path
import pytest
from dsa_analytics.cli import connect, ingest, report
FIXTURE=Path(__file__).parents[1]/'fixtures/traffic.json'

def test_replay_and_coverage():
    db=connect(':memory:')
    assert ingest(db,FIXTURE)['rows']==3
    assert ingest(db,FIXTURE)['status']=='already_ingested'
    views,visitors=report(db,'2026-12-01','2026-12-03')
    assert views['value']==240 and views['missing_days']==['2026-12-02']
    assert views['daily'][-1]['value']==0
    assert visitors['value'] is None

def test_reject_private_fields_and_conflicts(tmp_path):
    db=connect(':memory:'); ingest(db,FIXTURE)
    data=json.loads(FIXTURE.read_text()); p=tmp_path/'bad.json'
    data['rows'][0]['email']='synthetic@example.invalid'; p.write_text(json.dumps(data))
    with pytest.raises(ValueError): ingest(db,p)
    del data['rows'][0]['email']; data['rows'][0]['value']=999; p.write_text(json.dumps(data))
    with pytest.raises(ValueError): ingest(db,p)
    assert db.execute('SELECT value FROM facts WHERE metric="visitors"').fetchone()==(100,)

def test_unavailable_and_invalid_window():
    db=connect(':memory:')
    assert report(db,'2026-12-01','2026-12-01')[0]['coverage']=='unavailable'
    with pytest.raises(ValueError): report(db,'2026-12-02','2026-12-01')
