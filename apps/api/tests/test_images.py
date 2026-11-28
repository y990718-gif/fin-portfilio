"""뉴스 대표 이미지 찾기·줄이기·저장과 이미지 API 시험."""

from __future__ import annotations

import io
from dataclasses import replace

from PIL import Image

from morning_brief import images


class FakeRaw(io.BytesIO):
    """requests 의 r.raw(urllib3)처럼 decode_content 인자를 받는다"""

    def read(self, size=-1, decode_content=False):
        return super().read(size)


class FakeResponse:
    def __init__(self, body: bytes, content_type: str = "text/html; charset=utf-8"):
        self.raw = FakeRaw(body)
        self.headers = {"Content-Type": content_type}
        self.encoding = "utf-8"

    def raise_for_status(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeSession:
    def __init__(self, pages: dict[str, FakeResponse]):
        self.pages = pages
        self.requested: list[str] = []

    def get(self, url, **kwargs):
        self.requested.append(url)
        if url not in self.pages:
            raise ConnectionError(url)
        return self.pages[url]


class MemoryStore:
    def __init__(self):
        self.saved: dict[str, bytes] = {}

    def put(self, key, data):
        self.saved[key] = data

    def get(self, key):
        return self.saved.get(key)


def _png(width=1200, height=630, noisy=True) -> bytes:
    """사진처럼 잡음이 많은 그림(noisy) 또는 단색 로고 같은 그림"""
    image = (
        Image.effect_noise((width, height), 80).convert("RGB")
        if noisy
        else Image.new("RGB", (width, height), (240, 240, 240))
    )
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


def test_og_image_를_찾고_상대_주소를_절대_주소로_바꾼다():
    html = b'<html><head><meta property="og:image" content="/img/a.jpg"></head></html>'
    session = FakeSession({"https://news.example.com/1": FakeResponse(html)})
    assert (
        images.find_image_url("https://news.example.com/1", session) == "https://news.example.com/img/a.jpg"
    )


def test_구글뉴스_주소는_건너뛴다():
    session = FakeSession({})
    assert images.find_image_url("https://news.google.com/rss/articles/abc", session) is None
    assert session.requested == []


def test_이미지를_640px_webp_로_줄인다():
    data = images.to_webp(_png())
    with Image.open(io.BytesIO(data)) as image:
        assert image.format == "WEBP"
        assert image.size == (640, 336)


def test_이미지가_아닌_응답은_버리고_다른_뉴스는_계속한다():
    html = b'<meta property="og:image" content="https://cdn.example.com/a.png">'
    other = b'<meta property="og:image" content="https://cdn.example.com/x">'
    session = FakeSession(
        {
            "https://a.example.com/1": FakeResponse(html),
            "https://cdn.example.com/a.png": FakeResponse(_png(), "image/png"),
            "https://b.example.com/2": FakeResponse(other),
            "https://cdn.example.com/x": FakeResponse(b"<html>", "text/html"),
        }
    )
    store = MemoryStore()
    news = [
        {"title": "가", "link": "https://a.example.com/1"},
        {"title": "나", "link": "https://b.example.com/2"},
        {"title": "다", "link": "https://c.example.com/3"},  # 연결 실패
    ]
    result = images.attach_images(store, "2026-11-27", news, session)

    assert result[0]["image"] == images.image_key("2026-11-27", "https://a.example.com/1")
    assert images.KEY_PATTERN.match(result[0]["image"])
    assert "image" not in result[1] and "image" not in result[2]
    assert list(store.saved) == [result[0]["image"]]


def test_이미지_API_는_정해진_모양의_키만_꺼내_준다(client, settings, monkeypatch):
    store = MemoryStore()
    key = images.image_key("2026-11-27", "https://a.example.com/1")
    store.put(key, b"webp-bytes")
    enabled = replace(settings, s3_endpoint="10.0.0.1:3900", s3_access_key="k", s3_secret_key="s")
    from morning_brief.api.routes import settings_dep

    client.app.dependency_overrides[settings_dep] = lambda: enabled
    monkeypatch.setattr(images, "get_store", lambda s: store)

    response = client.get(f"/api/images/{key}")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/webp"
    assert "immutable" in response.headers["cache-control"]
    assert client.get("/api/images/news/2026-11-27/0000000000000000.webp").status_code == 404
    assert client.get("/api/images/news/../../etc/passwd").status_code == 404


def test_스토리지_설정이_없으면_이미지_API_는_404(client):
    key = images.image_key("2026-11-27", "https://a.example.com/1")
    assert client.get(f"/api/images/{key}").status_code == 404


def test_언론사_공용_로고_주소는_건너뛴다():
    html = b'<meta property="og:image" content="https://static.mk.co.kr/facebook_mknews.jpg">'
    session = FakeSession({"https://www.mk.co.kr/news/1": FakeResponse(html)})
    assert images.find_image_url("https://www.mk.co.kr/news/1", session) is None


def test_단색_그래픽은_사진이_아니라서_저장하지_않는다():
    html = b'<meta property="og:image" content="https://cdn.example.com/flat.png">'
    session = FakeSession(
        {
            "https://a.example.com/1": FakeResponse(html),
            "https://cdn.example.com/flat.png": FakeResponse(_png(noisy=False), "image/png"),
        }
    )
    store = MemoryStore()
    result = images.attach_images(store, "2026-11-27", [{"link": "https://a.example.com/1"}], session)
    assert "image" not in result[0] and store.saved == {}
