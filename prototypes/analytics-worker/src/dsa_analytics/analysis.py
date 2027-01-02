"""Synthetic-only reporting and rolling-origin seasonal baseline."""
from datetime import date, timedelta
from statistics import mean


def weekly(reports):
    result = []
    for metric in reports:
        groups = {}
        for row in metric['daily']:
            d = date.fromisoformat(row['day'])
            monday = (d - timedelta(days=d.weekday())).isoformat()
            groups.setdefault(monday, []).append(row)
        for week, rows in groups.items():
            values = [r['value'] for r in rows if r['value'] is not None]
            result.append({**{k: metric[k] for k in ('metric','metric_version','source','filters')},
                'week_start': week, 'sample_size': len(values),
                'data_through': max((r['day'] for r in rows if r['value'] is not None), default=None),
                'coverage': 'unavailable' if not values else 'complete' if len(values)==len(rows)==7 else 'partial',
                'value': sum(values) if values and metric['metric']=='pageviews' else None,
                'reason': 'Daily uniques are not weekly uniques' if metric['metric']=='visitors' else None})
    return result


def coverage(db, as_of):
    today = date.fromisoformat(as_of)
    collected = db.execute('SELECT MAX(collected_at) FROM checkpoints').fetchone()[0]
    result = []
    for metric in ('pageviews','visitors'):
        first,last,count = db.execute('SELECT MIN(day),MAX(day),COUNT(*) FROM facts WHERE metric=?',(metric,)).fetchone()
        if last and today < date.fromisoformat(last):
            raise ValueError('Coverage as_of precedes last stored day')
        missing = (date.fromisoformat(last)-date.fromisoformat(first)).days+1-count if count else None
        result.append({'source':'synthetic_traffic','metric':metric,'first_day':first,'last_day':last,
            'rows':count,'missing_days_within_bounds':missing,'last_collection':collected,
            'age_days':(today-date.fromisoformat(last)).days if last else None,
            'coverage':'unavailable' if not count else 'partial' if missing else 'complete',
            'timezone':'unspecified synthetic calendar','collection_failure_status':'not measured'})
    return result


def forecast(db, metric, horizon):
    if metric not in ('visitors','pageviews') or horizon not in (7,28):
        raise ValueError('Unsupported metric or horizon')
    rows = db.execute('SELECT day,value FROM facts WHERE metric=? ORDER BY day',(metric,)).fetchall()
    out = {'metric':metric,'metric_version':'traffic.v1','source':'synthetic_traffic','horizon':horizon,'model':'same-weekday baseline','sample_size':len(rows)}
    if len(rows)<56+horizon or any((date.fromisoformat(b[0])-date.fromisoformat(a[0])).days!=1 for a,b in zip(rows,rows[1:])):
        return {**out,'coverage':'unavailable','reason':'Need contiguous daily history of at least 56 + horizon days'}
    values=[r[1] for r in rows]; errors=[]
    for cutoff in range(28,len(values)-horizon+1):
        errors.append([abs(values[cutoff+j]-values[cutoff-7+j%7]) for j in range(horizon)])
    # Compare a four-week weekday mean on the same rolling origins.
    alternative = [[abs(values[c+j]-mean(values[c-7*k+j%7] for k in range(1,5))) for j in range(horizon)] for c in range(28,len(values)-horizon+1)]
    baseline_mae = mean(mean(e) for e in errors)
    alternative_mae = mean(mean(e) for e in alternative)
    last=date.fromisoformat(rows[-1][0]); preds=[]
    for j in range(horizon):
        prediction=values[-7+j%7]; residuals=sorted(e[j] for e in errors)
        radius=residuals[min(len(residuals)-1,int(.9*len(residuals)))]
        preds.append({'day':(last+timedelta(days=j+1)).isoformat(),'value':prediction,'empirical_error_band':[max(0,prediction-radius),prediction+radius]})
    return {**out,'coverage':'complete','training_cutoff':last.isoformat(),'backtest_origins':len(errors),'comparison':{'same_weekday_mae':baseline_mae,'four_week_weekday_mean_mae':alternative_mae,'selection':'baseline retained pending independent validation'},'mae_by_horizon':[mean(e[j] for e in errors) for j in range(horizon)],'forecast':preds,'interval_note':'Descriptive historical error band; not a calibrated prediction interval'}
