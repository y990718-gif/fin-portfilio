"""뉴스 대표 이미지(og:image)를 받아 작게 줄여 오브젝트 스토리지(Garage)에 둔다.

언론사 이미지 주소를 그대로 걸지 않고 한 번 받아 두는 이유: 기사 페이지가 바뀌거나 주소가 막혀도
지난 브리핑 화면이 깨지지 않게 하려는 것이다. 앱은 API(/api/images/...)를 거쳐 받아 가고,
스토리지는 홈서버 내부망에만 열려 있다. 이미지 하나가 실패해도 브리핑은 그대로 나온다.
"""

from __future__ import annotations

import hashlib
import io
import re
from functools import lru_cache
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

import requests
from minio import Minio
from minio.error import S3Error
from PIL import Image

from .config import Settings

USER_AGENT = "Mozilla/5.0 (compatible; MorningBrief/1.0; +https://github.com/y990718-gif/fin-portfilio)"
TIMEOUT = 8
MAX_HTML = 600_000  # 기사 페이지는 앞부분(head)만 읽으면 된다
MAX_IMAGE = 6_000_000
WIDTH = 640
# 리다이렉트 안내 페이지라 대표 이미지가 기사 것이 아닌 곳
SKIP_HOSTS = ("news.google.com",)
KEY_PATTERN = re.compile(r"^news/\d{4}-\d{2}-\d{2}/[0-9a-f]{16}\.webp$")
# 기사 사진이 없을 때 언론사가 내보내는 공용 로고·기본 이미지 (예: static.mk.co.kr/facebook_mknews.jpg)
GENERIC_PATH = re.compile(r"logo|default|facebook|noimage|no_image|placeholder|blank|symbol", re.I)
# 640px WebP 로 줄였을 때 이보다 작으면 사진이 아니라 단색 로고·그래픽이다 (사진은 보통 25~60KB)
MIN_WEBP = 8_000


class _MetaImage(HTMLParser):
    """<meta property="og:image"> (없으면 twitter:image) 주소를 찾는다."""

    def __init__(self) -> None:
        super().__init__()
        self.found: dict[str, str] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag != "meta":
            return
        meta = {k.lower(): (v or "") for k, v in attrs}
        name = (meta.get("property") or meta.get("name") or "").lower()
        if name in ("og:image", "og:image:url", "og:image:secure_url", "twitter:image"):
            self.found.setdefault(name, meta.get("content", "").strip())


def find_image_url(page_url: str, session: requests.Session) -> str | None:
    """기사 페이지 앞부분에서 대표 이미지(og:image 등) 주소를 찾는다. 구글 뉴스나 공용 로고·기본 이미지면 None."""
    if not page_url or urlparse(page_url).hostname in SKIP_HOSTS:
        return None
    with session.get(page_url, timeout=TIMEOUT, stream=True, headers={"User-Agent": USER_AGENT}) as r:
        r.raise_for_status()
        html = r.raw.read(MAX_HTML, decode_content=True).decode(r.encoding or "utf-8", "replace")
    parser = _MetaImage()
    parser.feed(html)
    for name in ("og:image:secure_url", "og:image", "og:image:url", "twitter:image"):
        if url := parser.found.get(name):
            absolute = urljoin(page_url, url)
            if not absolute.startswith(("http://", "https://")) or GENERIC_PATH.search(
                urlparse(absolute).path
            ):
                return None
            return absolute
    return None


def fetch_image(url: str, session: requests.Session) -> bytes:
    """이미지 원본을 받는다. 이미지가 아니거나 MAX_IMAGE 를 넘으면 ValueError."""
    with session.get(url, timeout=TIMEOUT, stream=True, headers={"User-Agent": USER_AGENT}) as r:
        r.raise_for_status()
        if not r.headers.get("Content-Type", "").startswith("image/"):
            raise ValueError(f"이미지가 아님: {r.headers.get('Content-Type')}")
        data = r.raw.read(MAX_IMAGE + 1, decode_content=True)
    if len(data) > MAX_IMAGE:
        raise ValueError("이미지가 너무 큼")
    return data


def to_webp(data: bytes) -> bytes:
    """폭 640px WebP 로 다시 만든다. 다시 인코딩하면서 이상한 파일도 걸러진다."""
    with Image.open(io.BytesIO(data)) as image:
        image.thumbnail((WIDTH, WIDTH * 2))
        out = io.BytesIO()
        image.convert("RGB").save(out, "WEBP", quality=78, method=4)
    return out.getvalue()


def image_key(date_iso: str, link: str) -> str:
    return f"news/{date_iso}/{hashlib.sha1(link.encode()).hexdigest()[:16]}.webp"


class ImageStore:
    """Garage(S3 호환) 버킷 하나에 이미지를 넣고 꺼낸다."""

    def __init__(self, settings: Settings) -> None:
        self.bucket = settings.s3_bucket
        self.client = Minio(
            settings.s3_endpoint,
            access_key=settings.s3_access_key,
            secret_key=settings.s3_secret_key,
            region=settings.s3_region,
            secure=False,  # 홈서버 내부망(10.200.0.0/24)에서만 오간다
        )

    def put(self, key: str, data: bytes) -> None:
        self.client.put_object(self.bucket, key, io.BytesIO(data), len(data), content_type="image/webp")

    def get(self, key: str) -> bytes | None:
        try:
            response = self.client.get_object(self.bucket, key)
        except S3Error as e:
            if e.code in ("NoSuchKey", "NoSuchObject"):
                return None
            raise
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()


@lru_cache
def get_store(settings: Settings) -> ImageStore:
    return ImageStore(settings)


def attach_images(store: ImageStore, date_iso: str, news: list[dict], session=None) -> list[dict]:
    """뉴스마다 대표 이미지를 받아 저장하고 image 키를 붙인다. 이미 있으면 건너뛴다."""
    session = session or requests.Session()
    result = []
    for item in news:
        item = dict(item)
        if not item.get("image") and item.get("link"):
            try:
                url = find_image_url(item["link"], session)
                if url:
                    webp = to_webp(fetch_image(url, session))
                    if len(webp) < MIN_WEBP:
                        raise ValueError("사진이 아닌 로고·그래픽으로 보임")
                    key = image_key(date_iso, item["link"])
                    store.put(key, webp)
                    item["image"] = key
            except Exception as e:
                print(f"[images] {item.get('source', '')} 이미지 건너뜀: {e}")
        result.append(item)
    return result
