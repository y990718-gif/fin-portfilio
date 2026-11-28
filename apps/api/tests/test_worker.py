"""워커 예약 등록 시험."""

from __future__ import annotations

from dataclasses import replace

from apscheduler.schedulers.blocking import BlockingScheduler

from morning_brief import worker


def test_시작하면_다음_실행_시각을_알리고_예약을_건다(monkeypatch, settings, capsys):
    started = []
    monkeypatch.setattr(
        worker,
        "get_settings",
        lambda: replace(settings, brief_cron="30 7 * * mon-fri", remind_cron=None, watch_cron=None),
    )
    monkeypatch.setattr(worker, "get_db", lambda: None)
    monkeypatch.setattr(BlockingScheduler, "start", lambda self: started.append(self.get_jobs()))

    worker.main()

    assert len(started) == 1 and [job.id for job in started[0]] == ["morning-brief"]
    out = capsys.readouterr().out
    assert "예약: '30 7 * * mon-fri' (KST)" in out
    assert "다음 실행: " in out and "07:30:00+09:00" in out


def test_일정_알림과_긴급_이슈_감시도_예약한다(monkeypatch, settings, capsys):
    started = []
    monkeypatch.setattr(worker, "get_settings", lambda: settings)
    monkeypatch.setattr(worker, "get_db", lambda: None)
    monkeypatch.setattr(BlockingScheduler, "start", lambda self: started.append(self.get_jobs()))

    worker.main()

    assert [job.id for job in started[0]] == ["morning-brief", "event-reminder", "issue-watch"]
    out = capsys.readouterr().out
    assert "일정 알림: '0 8 * * *'" in out and "긴급 이슈 감시: '5 7-23 * * *'" in out
