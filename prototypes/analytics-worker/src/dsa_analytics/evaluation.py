"""Offline evaluation; never exports account identifiers or scores."""
import json
from datetime import date, timedelta
from statistics import mean


def churn(db, as_of, horizon=28):
    if horizon not in (14, 28):
        raise ValueError('Unsupported outcome horizon')
    end = date.fromisoformat(as_of)
    meta = {'source': 'synthetic_learning', 'metric_version': 'churn.v1', 'horizon': horizon, 'data_through': as_of}
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='learning_snapshot'").fetchone():
        return {**meta, 'coverage': 'unavailable', 'reason': 'No learning snapshot'}
    row = db.execute('SELECT payload FROM learning_snapshot').fetchone()
    if not row:
        return {**meta, 'coverage': 'unavailable', 'reason': 'No learning snapshot'}
    s = json.loads(row[0]); start = date.fromisoformat(s['from'])
    if end > date.fromisoformat(s['through']):
        return {**meta, 'coverage': 'unavailable', 'reason': 'Outside observed history'}
    train_day = start + timedelta(days=28)
    test_day = train_day + timedelta(days=horizon+1)
    if test_day + timedelta(days=horizon) > end:
        return {**meta, 'coverage': 'unavailable', 'reason': 'Insufficient nonoverlapping outcome windows'}
    actions = {a['id']: set() for a in s['accounts']}
    for a in s['actions']:
        actions[a['account']].add(date.fromisoformat(a['day']))
    train, test = [], []
    # Disjoint account partitions and chronological, nonoverlapping labels.
    import hashlib
    for key, days in actions.items():
        is_test = int(hashlib.sha256(key.encode()).hexdigest(),16)%3 == 0
        cutoff = test_day if is_test else train_day
        past = {d for d in days if d <= cutoff}
        if not past: continue
        x = [(cutoff-max(past)).days, sum((cutoff-d).days<7 for d in past), sum((cutoff-d).days<28 for d in past)]
        y = int(not any(cutoff<d<=cutoff+timedelta(days=horizon) for d in days))
        (test if is_test else train).append((x,y))
    if any(len(part)<30 or min(sum(y for _,y in part),sum(1-y for _,y in part))<5 for part in (train,test)):
        return {**meta,'coverage':'unavailable','reason':'Insufficient labeled accounts or class support'}
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.metrics import precision_score, recall_score, brier_score_loss
    except ImportError:
        return {**meta,'coverage':'unavailable','reason':'Install optional ml dependencies'}
    model=LogisticRegression(max_iter=1000).fit([x for x,_ in train],[y for _,y in train])
    y=[y for _,y in test]; probs=model.predict_proba([x for x,_ in test])[:,1]
    def metrics(p):
        pred=[int(v>=.5) for v in p]; k=max(1,len(y)//5)
        top=sorted(range(len(y)),key=lambda i:p[i],reverse=True)[:k]
        precision=mean(y[i] for i in top)
        return {'precision':precision_score(y,pred,zero_division=0),'recall':recall_score(y,pred,zero_division=0),'brier':brier_score_loss(y,p),'precision_at_capacity':precision,'lift_at_capacity':precision/mean(y),'capacity':k}
    return {**meta,'coverage':'synthetic_evaluation','train_cutoff':train_day.isoformat(),'test_cutoff':test_day.isoformat(),'train_size':len(train),'sample_size':len(test),'logistic':metrics(probs),'recency':metrics([int(x[0]>=14) for x,_ in test]),'release_status':'not approved for deployment'}
