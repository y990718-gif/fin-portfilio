"""장중 실시간 시세: Yahoo 스트림(WebSocket) 하나를 받아 앱에 SSE(/api/live)로 나눠 준다.

- 앱이 하나라도 열려 있을 때만 Yahoo 에 연결하고, 다 닫히고 IDLE_SECONDS 가 지나면 끊는다.
- 접속자가 몇 명이든 Yahoo 연결은 하나다. 값은 TICK_SECONDS 마다 바뀐 지표만 묶어 보낸다.
- 비공식 스트림이라 끊기면 점점 길게 쉬었다 다시 붙고, 앱은 그동안 아침 수집값을 그대로 보여 준다.
- 숫자는 아침 수집과 같은 단위로 바꾼다 (엔은 100엔당 원, 위안은 1위안당 원).
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import time
from collections.abc import AsyncIterator, Callable
from datetime import UTC, datetime

from websockets.asyncio.client import connect
from yfinance.live import BaseWebSocket

from .collect.market import TICKERS, to_display

URL = "wss://streamer.finance.yahoo.com/?version=2"
# 바뀐 값을 묶어 보내는 간격. 사람이 읽기에 충분하고 휴대폰 데이터도 아낀다
TICK_SECONDS = 1.0
# 마지막 앱이 닫힌 뒤 이만큼 기다렸다 Yahoo 연결을 끊는다 (새로고침·탭 이동 때 다시 붙는 일을 줄임)
IDLE_SECONDS = 30
# 동시에 받을 수 있는 앱 수. 홈서버 업로드와 컨테이너 자원을 지키는 상한 (부하 계산은 서버 문서)
MAX_CLIENTS = 50
# 앱 하나가 밀려도 서버 메모리가 쌓이지 않게 묶음 몇 개만 들고 있고, 넘치면 오래된 것부터 버린다
QUEUE_SIZE = 5
# 아무것도 안 보내는 동안 연결이 끊기지 않게 보내는 빈 줄 간격 (Funnel·Caddy 유휴 시간보다 짧게)
PING_SECONDS = 15
# Yahoo 는 구독을 주기적으로 다시 보내야 계속 보낸다 (yfinance 와 같은 간격)
RESUBSCRIBE_SECONDS = 15
# Yahoo 장 구분. 0 이면 값이 빠져서 온다 (protobuf 기본값)
SESSIONS = {0: "pre", 1: "regular", 2: "post", 3: "extended"}

KNOWN = {ticker for _group, _name, ticker, _digits in TICKERS}
# yfinance 의 protobuf 해석만 빌려 쓴다 (연결과 재연결은 아래에서 직접 한다)
_decoder = BaseWebSocket(URL, verbose=False)


class HubFull(Exception):
    """동시 접속 상한(MAX_CLIENTS)에 닿았다."""


def normalize(message: dict) -> dict | None:
    """Yahoo 메시지 한 건을 앱에 보낼 모양으로. 모르는 지표나 값이 없는 메시지는 None."""
    ticker = message.get("id")
    if ticker not in KNOWN or "price" not in message:
        return None
    raw_price = float(message["price"])
    raw_prev = message.get("previous_close")
    raw_prev = float(raw_prev) if raw_prev else raw_price - float(message.get("change") or 0.0)
    price, prev = to_display(ticker, raw_price), to_display(ticker, raw_prev)
    millis = int(message.get("time") or 0)
    # 자릿수를 줄여 한 번에 보내는 양을 줄인다 (화면은 지표별 소수 자릿수로 다시 맞춘다)
    return {
        "ticker": ticker,
        "price": round(price, 4),
        "change": round(price - prev, 4),
        "change_pct": round((price / prev - 1) * 100, 3) if prev else 0.0,
        "time": datetime.fromtimestamp(millis / 1000, UTC).isoformat() if millis else None,
        "session": SESSIONS.get(int(message.get("market_hours") or 0)),
    }


async def yahoo_stream(tickers: list[str]) -> AsyncIterator[dict]:
    """Yahoo 스트림 한 번 연결. 붙자마자 {"_open": True} 를 먼저 내고, 끊기면 예외로 끝난다."""
    subscribe = json.dumps({"subscribe": tickers})
    async with connect(URL, open_timeout=15, ping_interval=20, ping_timeout=20) as ws:
        await ws.send(subscribe)
        yield {"_open": True}
        sent = time.monotonic()
        while True:
            try:
                raw = await asyncio.wait_for(ws.recv(), timeout=RESUBSCRIBE_SECONDS)
            except TimeoutError:
                raw = None
            if time.monotonic() - sent >= RESUBSCRIBE_SECONDS:
                await ws.send(subscribe)
                sent = time.monotonic()
            if raw is None:
                continue
            data = json.loads(raw).get("message")
            if data:
                yield _decoder._decode_message(data)


class LiveHub:
    """Yahoo 연결 하나를 여러 앱이 나눠 쓰게 하는 중계소. 서버 프로세스마다 하나 (app.state.live)."""

    def __init__(
        self,
        tickers: list[str] | None = None,
        stream: Callable[[list[str]], AsyncIterator[dict]] = yahoo_stream,
        *,
        tick: float = TICK_SECONDS,
        idle: float = IDLE_SECONDS,
        max_clients: int = MAX_CLIENTS,
        retry: float = 3.0,
    ):
        self.tickers = tickers or [t[2] for t in TICKERS]
        self._stream = stream
        self._tick, self._idle, self._max, self._retry = tick, idle, max_clients, retry
        self.latest: dict[str, dict] = {}
        self.connected = False
        self._dirty: set[str] = set()
        self._clients: set[asyncio.Queue] = set()
        self._idle_since: float | None = None
        self._task: asyncio.Task | None = None

    @property
    def clients(self) -> int:
        return len(self._clients)

    def snapshot(self) -> dict:
        return dict(self.latest)

    def join(self) -> asyncio.Queue:
        """앱 하나를 받는다. 첫 앱이면 Yahoo 연결을 시작한다. 상한이면 HubFull."""
        if len(self._clients) >= self._max:
            raise HubFull
        queue: asyncio.Queue = asyncio.Queue(maxsize=QUEUE_SIZE)
        self._clients.add(queue)
        self._idle_since = None
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())
        return queue

    def leave(self, queue: asyncio.Queue) -> None:
        self._clients.discard(queue)
        if not self._clients:
            self._idle_since = time.monotonic()

    def _publish(self, item: dict) -> None:
        for queue in list(self._clients):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            queue.put_nowait(item)

    def _set_connected(self, connected: bool) -> None:
        if self.connected != connected:
            self.connected = connected
            self._publish({"status": {"live": connected}})

    async def _run(self) -> None:
        """Yahoo 받기와 묶어 보내기를 함께 돌리고, 앱이 IDLE_SECONDS 동안 하나도 없으면 둘 다 멈춘다."""
        upstream = asyncio.create_task(self._upstream())
        try:
            while True:
                await asyncio.sleep(self._tick)
                if self._dirty:
                    batch = {ticker: self.latest[ticker] for ticker in self._dirty}
                    self._dirty.clear()
                    self._publish({"quotes": batch})
                idle_for = time.monotonic() - self._idle_since if self._idle_since else 0
                if not self._clients and idle_for >= self._idle:
                    break
        finally:
            upstream.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await upstream
            self.connected = False

    async def _upstream(self) -> None:
        backoff = self._retry
        while True:
            try:
                async for message in self._stream(self.tickers):
                    if message.get("_open"):
                        self._set_connected(True)
                        backoff = self._retry
                        continue
                    quote = normalize(message)
                    if quote:
                        self.latest[quote["ticker"]] = quote
                        self._dirty.add(quote["ticker"])
            except asyncio.CancelledError:
                raise
            except Exception as e:  # 비공식 스트림이라 끊길 수 있다. 쉬었다 다시 붙는다
                print(f"[live] Yahoo 스트림 끊김: {e}")
            self._set_connected(False)
            await asyncio.sleep(backoff)
            backoff = min(backoff * 2, 60)


def sse(event: str, data: object) -> str:
    """SSE 한 덩어리: event 이름 + JSON 한 줄 + 빈 줄."""
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False, separators=(',', ':'))}\n\n"


async def events(hub: LiveHub, queue: asyncio.Queue) -> AsyncIterator[str]:
    """앱 하나에 보낼 SSE 흐름: 재연결 간격 → 연결 상태·지금 값 → 이후 바뀐 값. 끝나면 자리를 비운다."""
    try:
        yield "retry: 5000\n\n"
        yield sse("status", {"live": hub.connected})
        if hub.latest:
            yield sse("quotes", hub.snapshot())
        while True:
            try:
                item = await asyncio.wait_for(queue.get(), timeout=PING_SECONDS)
            except TimeoutError:
                yield ": ping\n\n"
                continue
            for name, data in item.items():
                yield sse(name, data)
    finally:
        hub.leave(queue)
