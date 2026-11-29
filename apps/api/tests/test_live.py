"""장중 실시간 시세 중계(Yahoo 스트림 → SSE) 시험."""

from __future__ import annotations

import asyncio

from morning_brief import live

TICK = {"id": "^KS11", "price": 2650.0, "change": 20.0, "time": "1795934773000", "market_hours": 1}


def test_야후_메시지를_화면_단위로_바꾼다():
    kospi = live.normalize(TICK)
    assert (kospi["ticker"], kospi["price"], round(kospi["change"], 2), kospi["session"]) == (
        "^KS11",
        2650.0,
        20.0,
        "regular",
    )
    assert kospi["time"].startswith("2026-")

    # 엔은 100엔당 원, 위안은 위안/원 값을 뒤집어 1위안당 원
    yen = live.normalize({"id": "JPYKRW=X", "price": 8.5, "change": 0.1})
    assert (round(yen["price"], 2), round(yen["change"], 2)) == (850.0, 10.0)
    yuan = live.normalize({"id": "KRWCNY=X", "price": 0.005, "previous_close": 0.004})
    assert (round(yuan["price"], 2), round(yuan["change"], 2), round(yuan["change_pct"], 2)) == (
        200.0,
        -50.0,
        -20.0,
    )

    # market_hours 가 빠지면 0(장 전)이다. 모르는 지표·값 없는 메시지는 버린다
    assert live.normalize({"id": "^KS11", "price": 1.0})["session"] == "pre"
    assert live.normalize({"id": "BTC-USD", "price": 1.0}) is None
    assert live.normalize({"id": "^KS11"}) is None


def _fake_stream(messages, *, fail_after=False):
    async def stream(_tickers):
        yield {"_open": True}
        for message in messages:
            yield message
        if fail_after:
            raise ConnectionError("끊김")
        await asyncio.sleep(60)

    return stream


async def _take(queue, n, timeout=1.0):
    return [await asyncio.wait_for(queue.get(), timeout) for _ in range(n)]


def test_연결되면_상태와_바뀐_값을_묶어_보내고_다_나가면_끊는다():
    async def scenario():
        hub = live.LiveHub(stream=_fake_stream([TICK, {**TICK, "price": 2651.0}]), tick=0.01, idle=0.05)
        queue = hub.join()
        status, quotes = await _take(queue, 2)
        assert status == {"status": {"live": True}}
        # 같은 지표가 두 번 와도 한 묶음에는 마지막 값 하나
        assert list(quotes["quotes"]) == ["^KS11"] and quotes["quotes"]["^KS11"]["price"] == 2651.0
        assert hub.clients == 1 and hub.connected

        hub.leave(queue)
        await asyncio.sleep(0.2)
        assert hub._task.done() and not hub.connected

    asyncio.run(scenario())


def test_야후가_끊기면_끊김을_알리고_다시_붙는다():
    async def scenario():
        hub = live.LiveHub(stream=_fake_stream([TICK], fail_after=True), tick=0.01, idle=1, retry=0.05)
        queue = hub.join()
        items = await _take(queue, 4)
        assert items[0] == {"status": {"live": True}}
        assert {"status": {"live": False}} in items
        assert items.count({"status": {"live": True}}) == 2
        hub.leave(queue)

    asyncio.run(scenario())


def test_SSE_는_재연결_간격_상태_지금값_순으로_보내고_끝나면_자리를_비운다():
    async def scenario():
        hub = live.LiveHub(stream=_fake_stream([]), tick=0.01, idle=0.05)
        hub.latest["^KS11"] = live.normalize(TICK)
        queue = hub.join()
        stream = live.events(hub, queue)
        first = [await anext(stream) for _ in range(3)]
        assert first[0] == "retry: 5000\n\n"
        assert first[1].startswith("event: status\n")
        assert first[2].startswith('event: quotes\ndata: {"^KS11"')
        await stream.aclose()
        assert hub.clients == 0

    asyncio.run(scenario())


def test_느린_앱은_오래된_묶음부터_버린다():
    async def scenario():
        hub = live.LiveHub(stream=_fake_stream([]), tick=0.01, idle=0.05)
        queue = hub.join()
        for i in range(live.QUEUE_SIZE + 3):
            hub._publish({"quotes": {"n": i}})
        assert queue.qsize() == live.QUEUE_SIZE
        assert queue.get_nowait() == {"quotes": {"n": 3}}
        hub.leave(queue)

    asyncio.run(scenario())


def test_접속_상한이면_503_이고_상태를_볼_수_있다(client):
    client.app.state.live = live.LiveHub(stream=_fake_stream([]), max_clients=0)
    response = client.get("/api/live")
    assert response.status_code == 503
    status = client.get("/api/live/status").json()
    assert status == {
        "connected": False,
        "clients": 0,
        "tickers": len(live.KNOWN),
        "max_clients": live.MAX_CLIENTS,
    }
