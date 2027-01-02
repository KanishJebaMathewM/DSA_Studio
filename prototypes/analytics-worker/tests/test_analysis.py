from datetime import date,timedelta
from dsa_analytics.cli import connect, report
from dsa_analytics.analysis import weekly,coverage,forecast


def test_missing_and_zero_distinct():
    db=connect(':memory:')
    db.execute("INSERT INTO facts VALUES ('2026-12-01','pageviews',0)")
    result=weekly(report(db,'2026-12-01','2026-12-07'))
    assert result[0]['value']==0 and result[0]['coverage']=='partial'
    assert result[2]['value'] is None
    assert coverage(db,'2026-12-03')[0]['age_days']==2


def test_forecast_refuses_missing_history():
    db=connect(':memory:')
    assert forecast(db,'visitors',7)['coverage']=='unavailable'


def test_seasonal_backtest():
    db=connect(':memory:')
    start=date(2026,1,1)
    db.executemany('INSERT INTO facts VALUES (?,?,?)', [((start+timedelta(days=i)).isoformat(),'visitors',i%7+10) for i in range(100)])
    result=forecast(db,'visitors',28)
    assert result['mae_by_horizon']==[0]*28
    assert len(result['forecast'])==28
    db.execute("DELETE FROM facts WHERE day='2026-01-02'")
    assert forecast(db,'visitors',7)['coverage']=='unavailable'
