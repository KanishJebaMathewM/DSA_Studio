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


def write_snapshot(tmp_path, snapshot, name):
    path=tmp_path/name
    path.write_text(json.dumps(snapshot))
    return path


def test_advancing_snapshot_and_replays(tmp_path):
    db_path=tmp_path/'learning.db'
    db=connect(db_path)
    assert ingest_learning(db,FIX)['status']=='ingested'
    snapshot=json.loads(FIX.read_text())
    snapshot['through']='2026-12-24'
    snapshot['actions'].append({'id':'new_action','account':'learner_0','day':'2026-12-24','kind':'completion','topic':'arrays'})
    newer=write_snapshot(tmp_path,snapshot,'new.json')
    assert ingest_learning(db,newer)['status']=='ingested'
    report=learning_report(db,'top-content','2026-12-24')
    assert report['coverage']=='complete'
    assert report['rows'][0]['completions']==31
    db.close()
    # Old and current exact replays remain no-ops after reopening the database.
    db=connect(db_path)
    assert ingest_learning(db,FIX)['status']=='already_ingested'
    assert ingest_learning(db,newer)['status']=='already_ingested'
    assert learning_report(db,'top-content','2026-12-24')==report
    assert db.execute('SELECT COUNT(*) FROM learning_versions').fetchone()[0]==2

    for fixture, name in [(FIX,'conflict-old.json'),(newer,'conflict-current.json')]:
        conflict=json.loads(fixture.read_text())
        conflict['profiles'][0]['followers']+=1
        with pytest.raises(ValueError,match='Conflicting snapshot'):
            ingest_learning(db,write_snapshot(tmp_path,conflict,name))
    stale=json.loads(FIX.read_text()); stale['through']='2026-12-22'
    with pytest.raises(ValueError,match='Stale unrecognized snapshot'):
        ingest_learning(db,write_snapshot(tmp_path,stale,'stale.json'))
    changed_start=json.loads(newer.read_text()); changed_start.update({'from':'2026-09-30','through':'2026-12-25'})
    with pytest.raises(ValueError,match='preserve the cumulative window start'):
        ingest_learning(db,write_snapshot(tmp_path,changed_start,'changed-start.json'))
    assert learning_report(db,'top-content','2026-12-24')==report
    assert db.execute('SELECT COUNT(*) FROM learning_versions').fetchone()[0]==2


def test_legacy_snapshot_upgrade_and_atomic_rollback(tmp_path):
    import sqlite3
    db=connect(tmp_path/'legacy.db')
    fixture=json.loads(FIX.read_text())
    with db:
        db.execute('CREATE TABLE learning_snapshot (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL)')
        db.execute('INSERT INTO learning_snapshot VALUES (1,?)',(json.dumps(fixture,sort_keys=True),))
    assert ingest_learning(db,FIX)['status']=='already_ingested'
    assert db.execute('SELECT COUNT(*) FROM learning_versions').fetchone()[0]==1
    snapshot={**fixture,'through':'2026-12-24'}
    newer=write_snapshot(tmp_path,snapshot,'new.json')
    # Simulate a persistence failure after the latest payload was replaced.
    with db:
        db.execute('''CREATE TRIGGER reject_new_version BEFORE INSERT ON learning_versions
            WHEN NEW.through='2026-12-24' BEGIN SELECT RAISE(ABORT, 'simulated failure'); END''')
    with pytest.raises(sqlite3.IntegrityError,match='simulated failure'):
        ingest_learning(db,newer)
    assert learning_report(db,'retention','2026-12-24')['coverage']=='unavailable'
    assert db.execute('SELECT COUNT(*) FROM learning_versions').fetchone()[0]==1
    with db:
        db.execute('DROP TRIGGER reject_new_version')
    assert ingest_learning(db,newer)['status']=='ingested'
    assert ingest_learning(db,FIX)['status']=='already_ingested'
    assert learning_report(db,'retention','2026-12-24')['coverage']=='complete'


def test_top_content_requires_distinct_learners(tmp_path):
    db=connect(':memory:')
    snapshot=json.loads(FIX.read_text())
    for idx in range(6):
        snapshot['actions'].append({'id':f'private_topic_{idx}','account':'learner_0','day':'2026-12-23','kind':'completion','topic':'rare_topic'})
    ingest_learning(db,write_snapshot(tmp_path,snapshot,'small-group.json'))
    assert learning_report(db,'top-content','2026-12-23')['rows']==[{'topic':'arrays','completions':30}]
