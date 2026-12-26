from dsa_analytics.cli import connect
from dsa_analytics.evaluation import churn
from dsa_analytics.learning import ingest_learning
from pathlib import Path
import json
from datetime import date,timedelta


def test_churn_insufficient_history():
    db=connect(':memory:')
    assert churn(db,'2026-12-23')['coverage']=='unavailable'
    ingest_learning(db,Path(__file__).parents[1]/'fixtures/learning.json')
    assert churn(db,'2026-12-23')['coverage']=='unavailable'


def test_churn_synthetic_evaluation(tmp_path):
    import pytest
    pytest.importorskip('sklearn')
    start=date(2026,1,1)
    s={'source':'synthetic_learning','synthetic':True,'version':1,'from':str(start),'through':str(start+timedelta(days=100)),'accounts':[],'actions':[],'profiles':[]}
    for i in range(300):
        key=f'a{i}'; s['accounts'].append({'id':key,'signup':str(start),'referral':'direct'})
        for j in ([1,20,40,60,80] if i%2 else [1]):
            s['actions'].append({'id':f'e{i}_{j}','account':key,'day':str(start+timedelta(days=j)),'kind':'completion','topic':'arrays'})
    p=tmp_path/'s.json';p.write_text(json.dumps(s));db=connect(':memory:');ingest_learning(db,p)
    out=churn(db,s['through']);assert out['coverage']=='synthetic_evaluation';assert out['logistic']['recall']>=0;assert out['train_cutoff']<out['test_cutoff'];assert 'scores' not in out
