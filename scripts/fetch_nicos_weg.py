#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Nicos Weg A1–B1 Corpus Ingestion & German -> Simplified Chinese Translation Pipeline.

Fetches all 228 video episodes (A1: 76, A2: 76, B1: 76; excluding the 3 text-only
Abschlusstest lessons) from DW GraphQL, verifies SD/HD MP4 Range availability and
poster URLs, downloads and parses UTF-8 WebVTT subtitles deterministically, and
translates all unique German cues to Simplified Chinese via Google Translate API
(with split-routing: direct for DW, Windows registry proxy for Google).

Outputs (all <= 1 MB per file, zero media binaries):
  - public/data/nicos-weg/catalog.json
  - public/data/nicos-weg/episodes/{id}.json

Intermediate cache is stored outside the repository under:
  Path(tempfile.gettempdir()) / "hoerlabor_nicos_weg_cache"
"""

from __future__ import annotations

import argparse
import asyncio
import html
import json
import os
import re
import socket
import sys
import tempfile
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import aiohttp

PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = PROJECT_ROOT / "public" / "data" / "nicos-weg"
EPISODES_OUT_DIR = OUT_DIR / "episodes"
CATALOG_OUT_PATH = OUT_DIR / "catalog.json"

CACHE_DIR = Path(tempfile.gettempdir()) / "hoerlabor_nicos_weg_cache"
COURSES_CACHE_PATH = CACHE_DIR / "courses.json"
LESSONS_CACHE_PATH = CACHE_DIR / "lessons.json"
VTT_CACHE_DIR = CACHE_DIR / "vtts"
MP4_CHECK_CACHE_PATH = CACHE_DIR / "mp4_check.json"
POSTER_CHECK_CACHE_PATH = CACHE_DIR / "poster_check.json"
ZH_CACHE_PATH = CACHE_DIR / "zh_cache.json"

DW_GRAPHQL_URL = "https://webapi.dw.com/graphql"
DW_AKAMAI_BASE = "https://tvdownloaddw-a.akamaihd.net"

COURSES: dict[str, int] = {
    "A1": 36519687,
    "A2": 36519709,
    "B1": 36519718,
}

EXCLUDED_LESSON_IDS: set[int] = {
    43546310,  # Abschlusstest A1
    43886166,  # Abschlusstest A2
    44070818,  # Abschlusstest B1
}

DW_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Origin": "https://learngerman.dw.com",
    "Referer": "https://learngerman.dw.com/",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
}

TRANSLATE_HEADERS = {
    "User-Agent": DW_HEADERS["User-Agent"],
    "Accept": "application/json, text/plain, */*",
}

COURSE_QUERY = """
query GetCourse($id: Int!) {
  content(id: $id, lang: GERMAN) {
    ... on Course {
      id
      title
      contentLinks {
        targetId
        targetType
        order
        name
        groupName
      }
    }
  }
}
"""

LESSONS_QUERY = """
query GetLessons($ids: [Int!]!) {
  contentsByIds(ids: $ids, lang: GERMAN) {
    ... on Lesson {
      id
      title
      canonicalUrl
      mainContentImage {
        staticUrl
      }
      imageSharingMetadata {
        url
      }
      videos {
        id
        name
        hlsVideoSrc
        fallbackMp4VideoSrc
        videoResourceLinks {
          url
          format
          variant
          duration
          size
          bitRate
          width
          height
          techFormat
        }
        subtitles {
          url
          language
          srcLanguage
          subtitleUrl
        }
      }
    }
  }
}
"""

TS_LINE_RE = re.compile(
    r"^\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})(?:\s+.*)?$"
)
TAG_RE = re.compile(r"<[^>]+>")
HLS_MP4_RE = re.compile(r"^https://hlsvod\.dw\.com/i/(.+?),([^/]+),\.mp4\.csmil/master\.m3u8$")
GERMAN_LETTER_RE = re.compile(r"[A-Za-zÄÖÜäöüß]")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")
CJK_ANY_RE = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]")
ZERO_WIDTH_CTRL_RE = re.compile(r"[\u200b-\u200d\ufeff\u00a0\x00-\x1f\x7f]")
CJK_VARIANT_MAP = str.maketrans({
    "\u594c": "\u70b9",  # 奌 -> 点
})
MULTI_WORD_LATIN_RE = re.compile(
    r"[A-Za-z\u00c0-\u024f]+(?:'[A-Za-z]+)?(?:\s+[A-Za-z\u00c0-\u024f]+(?:'[A-Za-z]+)?)+"
)
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
FORBIDDEN_PLACEHOLDER_RE = re.compile(r"\b(TODO|TBD|FIXME|PLACEHOLDER)\b|\[translation\]", re.I)
SPELLED_ONLY_RE = re.compile(
    r"^[\s\-–—\"'„“”‚‘’.,!?;:()\[\]…]*[A-Za-zÄÖÜäöüß](?:\s*-\s*[A-Za-zÄÖÜäöüß])+[\s\-–—\"'„“”‚‘’.,!?;:()\[\]…]*$"
)

MAX_JSON_BYTES = 1 * 1024 * 1024  # 1 MB strict cap


def log(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


def load_json_safe(path: Path, default: Any) -> Any:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return default
    return default


def save_json_atomic(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def is_port_open(host: str, port: int, timeout: float = 0.5) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def resolve_translate_proxy(cli_proxy: str | None) -> str | None:
    if cli_proxy is not None:
        return cli_proxy or None
    env_proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    if env_proxy:
        return env_proxy
    reg_proxies = urllib.request.getproxies_registry()
    reg_https = reg_proxies.get("https") or reg_proxies.get("http")
    if reg_https:
        return reg_https
    if is_port_open("127.0.0.1", 12450):
        return "http://127.0.0.1:12450"
    return None


def parse_ts(ts: str) -> float:
    ts = ts.replace(",", ".").strip()
    parts = ts.split(":")
    if len(parts) == 3:
        h, m, s = int(parts[0]), int(parts[1]), float(parts[2])
        return h * 3600.0 + m * 60.0 + s
    if len(parts) == 2:
        m, s = int(parts[0]), float(parts[1])
        return m * 60.0 + s
    raise ValueError(f"Invalid VTT timestamp: {ts}")


def parse_vtt_bytes(raw_bytes: bytes) -> list[dict[str, Any]]:
    text = raw_bytes.decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")
    blocks = re.split(r"\n\s*\n", text.strip())
    raw_cues: list[dict[str, Any]] = []
    for blk in blocks:
        lines = [ln for ln in blk.split("\n") if ln.strip()]
        if not lines or lines[0].strip().startswith(("WEBVTT", "STYLE", "NOTE", "REGION")):
            continue
        ts_idx = next((i for i, ln in enumerate(lines) if "-->" in ln), None)
        if ts_idx is None:
            continue
        m = TS_LINE_RE.match(lines[ts_idx])
        if not m:
            continue
        st = round(max(0.0, parse_ts(m.group(1))), 3)
        et = round(parse_ts(m.group(2)), 3)
        if et <= st:
            continue
        joined = " ".join(ln.strip() for ln in lines[ts_idx + 1 :] if ln.strip())
        cleaned = re.sub(
            r"\s+",
            " ",
            html.unescape(TAG_RE.sub("", joined)).replace("\u00a0", " "),
        ).strip()
        if cleaned:
            raw_cues.append({"startTime": st, "endTime": et, "german": cleaned})
    raw_cues.sort(key=lambda c: (c["startTime"], c["endTime"]))
    return [{"id": f"c{i + 1}", "index": i, **c} for i, c in enumerate(raw_cues)]


def clean_translation_text(zh: str) -> str:
    cleaned = zh.replace("\u00a0", " ").translate(CJK_VARIANT_MAP)
    cleaned = ZERO_WIDTH_CTRL_RE.sub("", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def has_non_gb2312_cjk(text: str) -> bool:
    for ch in CJK_ANY_RE.findall(text):
        try:
            ch.encode("gb2312")
        except UnicodeEncodeError:
            return True
    return False


def is_valid_translation(de: str, zh: str) -> bool:
    if ZERO_WIDTH_CTRL_RE.search(zh):
        return False
    zh_clean = zh.strip()
    if not zh_clean:
        return False
    if FORBIDDEN_PLACEHOLDER_RE.search(zh_clean):
        return False
    if has_non_gb2312_cjk(zh_clean):
        return False
    if GERMAN_LETTER_RE.search(de):
        if zh_clean.lower() == de.strip().lower():
            return False
        if not CJK_RE.search(zh_clean):
            return False
        de_norm = de.lower().replace("ß", "ss")
        for m in MULTI_WORD_LATIN_RE.finditer(zh_clean):
            phrase = m.group(0).lower().replace("ß", "ss")
            if phrase not in de_norm:
                return False
    return True


def normalize_spelled_translation(de: str, zh: str) -> str:
    if SPELLED_ONLY_RE.match(de) and not CJK_RE.search(zh):
        return re.sub(
            r"([A-Za-zÄÖÜäöüß](?:\s*-\s*[A-Za-zÄÖÜäöüß])+)",
            r"拼写：\1",
            zh,
            count=1,
        )
    return zh


async def dw_graphql_request(
    session: aiohttp.ClientSession,
    query: str,
    variables: dict[str, Any],
    proxy: str | None = None,
    max_retries: int = 5,
) -> dict[str, Any]:
    backoff = 2.0
    last_err: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            async with session.post(
                DW_GRAPHQL_URL,
                headers=DW_HEADERS,
                json={"query": query, "variables": variables},
                proxy=proxy,
                timeout=aiohttp.ClientTimeout(total=30),
            ) as resp:
                if resp.status == 200:
                    payload = await resp.json()
                    if payload.get("errors"):
                        raise RuntimeError(f"GraphQL errors: {payload['errors']}")
                    return payload["data"]
                body = await resp.text()
                last_err = RuntimeError(f"DW GraphQL HTTP {resp.status}: {body[:200]}")
                if resp.status in (403, 429, 500, 502, 503, 504):
                    log(f"DW GraphQL HTTP {resp.status} (attempt {attempt}/{max_retries}), sleeping {backoff:.1f}s")
                    await asyncio.sleep(backoff)
                    backoff = min(backoff * 2.0, 30.0)
                    continue
                raise last_err
        except Exception as exc:
            last_err = exc
            if attempt < max_retries:
                log(f"DW GraphQL error ({exc}) (attempt {attempt}/{max_retries}), sleeping {backoff:.1f}s")
                await asyncio.sleep(backoff)
                backoff = min(backoff * 2.0, 30.0)
    assert last_err is not None
    raise last_err


async def fetch_ssr_lesson_fallback(
    session: aiohttp.ClientSession,
    dw_id: int,
    canonical_hint: str | None = None,
) -> dict[str, Any]:
    url = canonical_hint or f"https://learngerman.dw.com/de/l-{dw_id}"
    backoff = 1.5
    for attempt in range(1, 5):
        async with session.get(
            url,
            headers={k: v for k, v in DW_HEADERS.items() if k != "Accept"} | {"Accept": "text/html"},
            timeout=aiohttp.ClientTimeout(total=30),
        ) as resp:
            if resp.status == 200:
                page_html = await resp.text()
                m = re.search(
                    r"window\.__APOLLO_STATE__\s*=\s*(\{.*?\});?\s*</script>",
                    page_html,
                    re.S,
                )
                if not m:
                    raise RuntimeError(f"SSR missing __APOLLO_STATE__ for {dw_id}")
                state = json.loads(m.group(1))
                lesson_obj = state.get(f"Lesson:{dw_id}")
                if not lesson_obj:
                    raise RuntimeError(f"SSR missing Lesson:{dw_id}")

                def resolve_ref(val: Any) -> Any:
                    if isinstance(val, dict) and "__ref" in val:
                        return state.get(val["__ref"])
                    return val

                videos_out: list[dict[str, Any]] = []
                for vref in lesson_obj.get("videos", []):
                    v = resolve_ref(vref) or {}
                    hls = v.get("hlsVideoSrc")
                    sd_url = None
                    hd_url = None
                    if hls:
                        hm = HLS_MP4_RE.match(hls)
                        if hm:
                            prefix = hm.group(1)
                            qualities = hm.group(2).split(",")
                            if "sd" in qualities:
                                sd_url = f"{prefix}sd.mp4"
                            if "hd" in qualities:
                                hd_url = f"{prefix}hd.mp4"
                    links = []
                    dur = v.get("duration") or 0
                    if sd_url:
                        links.append(
                            {
                                "url": sd_url,
                                "format": "MP4",
                                "variant": "STANDARD",
                                "duration": dur,
                                "techFormat": "PODCAST_SD",
                            }
                        )
                    if hd_url:
                        links.append(
                            {
                                "url": hd_url,
                                "format": "MP4",
                                "variant": "STANDARD",
                                "duration": dur,
                                "techFormat": "PODCAST_HD",
                            }
                        )
                    subs = []
                    for sref in v.get("subtitles", []):
                        s = resolve_ref(sref) or sref
                        if isinstance(s, dict):
                            subs.append(s)
                    videos_out.append(
                        {
                            "id": v.get("id"),
                            "name": v.get("name"),
                            "hlsVideoSrc": hls,
                            "fallbackMp4VideoSrc": v.get("fallbackMp4VideoSrc"),
                            "videoResourceLinks": links,
                            "subtitles": subs,
                        }
                    )

                img_ref = resolve_ref(lesson_obj.get("mainContentImage"))
                og_ref = resolve_ref(lesson_obj.get("imageSharingMetadata"))
                return {
                    "id": lesson_obj.get("id", dw_id),
                    "title": lesson_obj.get("title", ""),
                    "canonicalUrl": lesson_obj.get("canonicalUrl", url),
                    "mainContentImage": img_ref if isinstance(img_ref, dict) else None,
                    "imageSharingMetadata": og_ref if isinstance(og_ref, dict) else None,
                    "videos": videos_out,
                }
            if resp.status in (403, 429, 500, 502, 503, 504):
                await asyncio.sleep(backoff)
                backoff *= 2.0
                continue
            raise RuntimeError(f"SSR HTTP {resp.status} for {url}")
    raise RuntimeError(f"SSR failed after retries for {dw_id}")


async def fetch_courses_and_lessons(
    dw_session: aiohttp.ClientSession,
    force_dw: bool,
    dw_proxy: str | None,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]]]:
    courses_data: dict[str, Any] = {} if force_dw else load_json_safe(COURSES_CACHE_PATH, {})
    for level, course_id in COURSES.items():
        if level in courses_data and courses_data[level].get("contentLinks"):
            continue
        log(f"Fetching DW Course {level} (id={course_id})...")
        data = await dw_graphql_request(dw_session, COURSE_QUERY, {"id": course_id}, proxy=dw_proxy)
        courses_data[level] = data["content"]
        save_json_atomic(COURSES_CACHE_PATH, courses_data)
        await asyncio.sleep(0.8)

    ordered_lessons: list[tuple[str, int, int, str, str]] = []
    for level in ("A1", "A2", "B1"):
        course = courses_data[level]
        links = [
            lk
            for lk in course.get("contentLinks", [])
            if lk.get("targetType") == "LESSON"
        ]
        links.sort(key=lambda x: int(x.get("order", 0)))
        ep_num = 0
        for lk in links:
            tid = int(lk["targetId"])
            name = (lk.get("name") or "").strip()
            group_name = (lk.get("groupName") or "").strip()
            if tid in EXCLUDED_LESSON_IDS or group_name == "Abschlusstest" or "Abschlusstest" in name:
                continue
            ep_num += 1
            ordered_lessons.append((level, ep_num, tid, group_name, name))

    if len(ordered_lessons) != 228:
        raise RuntimeError(f"Expected 228 video lessons, got {len(ordered_lessons)}")

    lessons_cache: dict[str, dict[str, Any]] = {} if force_dw else load_json_safe(LESSONS_CACHE_PATH, {})
    missing_ids = [tid for _, _, tid, _, _ in ordered_lessons if str(tid) not in lessons_cache]
    if missing_ids:
        log(f"Fetching {len(missing_ids)} DW Lessons via batched contentsByIds...")
        chunk_size = 30
        for i in range(0, len(missing_ids), chunk_size):
            batch_ids = missing_ids[i : i + chunk_size]
            try:
                data = await dw_graphql_request(
                    dw_session,
                    LESSONS_QUERY,
                    {"ids": batch_ids},
                    proxy=dw_proxy,
                )
                for lesson_obj in data.get("contentsByIds", []):
                    if lesson_obj and lesson_obj.get("id") is not None:
                        lessons_cache[str(lesson_obj["id"])] = lesson_obj
                save_json_atomic(LESSONS_CACHE_PATH, lessons_cache)
                log(f"  Batch {i // chunk_size + 1}/{(len(missing_ids) + chunk_size - 1) // chunk_size} cached ({len(lessons_cache)}/228)")
                if i + chunk_size < len(missing_ids):
                    await asyncio.sleep(1.5)
            except Exception as exc:
                log(f"GraphQL batch failed ({exc}); falling back to paced SSR for {len(batch_ids)} lessons...")
                for tid in batch_ids:
                    if str(tid) in lessons_cache:
                        continue
                    lessons_cache[str(tid)] = await fetch_ssr_lesson_fallback(dw_session, tid)
                    save_json_atomic(LESSONS_CACHE_PATH, lessons_cache)
                    await asyncio.sleep(0.6)

    return courses_data, lessons_cache


def select_standard_video(lesson: dict[str, Any]) -> dict[str, Any]:
    videos = lesson.get("videos") or []
    if not videos:
        raise RuntimeError(f"Lesson {lesson.get('id')} has no videos")

    candidates: list[dict[str, Any]] = []
    for v in videos:
        links = v.get("videoResourceLinks") or []
        has_standard = any(lk.get("variant") == "STANDARD" for lk in links)
        has_sub = bool(v.get("subtitles"))
        title_is_sub = "mit untertiteln" in (v.get("name") or "").lower()
        if (has_standard or (has_sub and not title_is_sub)) and not title_is_sub:
            candidates.append(v)

    if not candidates:
        candidates = [v for v in videos if "mit untertiteln" not in (v.get("name") or "").lower()]
    if not candidates:
        raise RuntimeError(f"Lesson {lesson.get('id')} has no STANDARD video variant")
    return candidates[0]


def extract_media_urls(lesson: dict[str, Any]) -> dict[str, Any]:
    video = select_standard_video(lesson)
    links = video.get("videoResourceLinks") or []
    std_links = [lk for lk in links if lk.get("variant") == "STANDARD"] or links

    mp4_links = [lk for lk in std_links if (lk.get("format") == "MP4" or (lk.get("url") or "").endswith(".mp4"))]

    sd_link = next((lk for lk in mp4_links if lk.get("techFormat") == "PODCAST_SD"), None)
    if sd_link is None:
        sd_link = next((lk for lk in mp4_links if "_sd.mp4" in (lk.get("url") or "")), None)
    if sd_link is None:
        sd_link = next((lk for lk in mp4_links if lk.get("techFormat") == "AVC_640x360"), None)
    if sd_link is None and mp4_links:
        sd_candidates = sorted(mp4_links, key=lambda lk: int(lk.get("width") or 9999))
        sd_link = sd_candidates[0]

    hd_link = next((lk for lk in mp4_links if lk.get("techFormat") == "PODCAST_HD"), None)
    if hd_link is None:
        hd_link = next((lk for lk in mp4_links if "_hd.mp4" in (lk.get("url") or "")), None)
    if hd_link is None:
        hd_link = next((lk for lk in mp4_links if lk.get("techFormat") == "AVC_1280x720"), None)
    if hd_link is None and mp4_links:
        hd_candidates = sorted(mp4_links, key=lambda lk: int(lk.get("width") or 0), reverse=True)
        hd_link = hd_candidates[0]

    def to_full_mp4(rel_or_abs: str | None) -> str | None:
        if not rel_or_abs:
            return None
        if rel_or_abs.startswith("http"):
            return rel_or_abs
        return f"{DW_AKAMAI_BASE}/{rel_or_abs.lstrip('/')}"

    mp4_url = to_full_mp4(sd_link.get("url") if sd_link else None)
    hd_mp4_url = to_full_mp4(hd_link.get("url") if hd_link else None) or video.get("fallbackMp4VideoSrc")
    hls_url = video.get("hlsVideoSrc") or None

    if not mp4_url and hls_url:
        hm = HLS_MP4_RE.match(hls_url)
        if hm and "sd" in hm.group(2).split(","):
            mp4_url = f"{DW_AKAMAI_BASE}/{hm.group(1)}sd.mp4"
    if not mp4_url:
        mp4_url = hd_mp4_url
    if not mp4_url:
        raise RuntimeError(f"Lesson {lesson.get('id')} missing mp4Url")

    raw_duration = next(
        (
            link.get("duration")
            for link in (sd_link, hd_link, *std_links, *links)
            if link and (link.get("duration") or 0) > 0
        ),
        0,
    )
    duration = int(round(float(raw_duration)))

    subtitles = video.get("subtitles") or []
    de_sub = next(
        (
            s
            for s in subtitles
            if s.get("subtitleUrl")
            and (s.get("language") == "GERMAN" or s.get("srcLanguage") == "de")
        ),
        None,
    )
    if de_sub is None:
        de_sub = next((s for s in subtitles if s.get("subtitleUrl")), None)
    if de_sub is None:
        raise RuntimeError(f"Lesson {lesson.get('id')} missing subtitleUrl")

    poster_url = None
    og = lesson.get("imageSharingMetadata") or {}
    if isinstance(og, dict) and og.get("url"):
        poster_url = og["url"]
    else:
        mci = lesson.get("mainContentImage") or {}
        static_tpl = mci.get("staticUrl") if isinstance(mci, dict) else None
        if static_tpl:
            poster_url = static_tpl.replace("${formatId}", "605")

    return {
        "duration": duration,
        "mp4Url": mp4_url,
        "hdMp4Url": hd_mp4_url,
        "hlsUrl": hls_url,
        "posterUrl": poster_url,
        "dwUrl": lesson.get("canonicalUrl") or f"https://learngerman.dw.com/de/l-{lesson.get('id')}",
        "subtitleUrl": de_sub["subtitleUrl"],
    }


async def check_range_url(
    session: aiohttp.ClientSession,
    sem: asyncio.Semaphore,
    url: str,
) -> tuple[bool, int]:
    async with sem:
        for attempt in range(1, 4):
            try:
                async with session.get(
                    url,
                    headers={**DW_HEADERS, "Range": "bytes=0-1023"},
                    timeout=aiohttp.ClientTimeout(total=20),
                ) as resp:
                    await resp.read()
                    if resp.status in (200, 206):
                        return True, resp.status
                    if attempt == 3:
                        return False, resp.status
            except Exception:
                if attempt == 3:
                    return False, 0
            await asyncio.sleep(0.5 * attempt)
    return False, 0


async def check_poster_url(
    session: aiohttp.ClientSession,
    sem: asyncio.Semaphore,
    url: str,
) -> tuple[bool, int]:
    async with sem:
        for attempt in range(1, 3):
            try:
                async with session.head(
                    url,
                    headers=DW_HEADERS,
                    allow_redirects=True,
                    timeout=aiohttp.ClientTimeout(total=15),
                ) as resp:
                    if resp.status == 200:
                        return True, resp.status
                    if resp.status == 405:
                        async with session.get(
                            url,
                            headers={**DW_HEADERS, "Range": "bytes=0-1023"},
                            timeout=aiohttp.ClientTimeout(total=15),
                        ) as r2:
                            await r2.read()
                            return r2.status in (200, 206), r2.status
                    if attempt == 2:
                        return False, resp.status
            except Exception:
                if attempt == 2:
                    return False, 0
            await asyncio.sleep(0.4)
    return False, 0


async def verify_media_and_posters(
    dw_session: aiohttp.ClientSession,
    episodes_meta: list[dict[str, Any]],
    force_check: bool,
) -> tuple[int, int, list[str]]:
    mp4_cache: dict[str, dict[str, Any]] = {} if force_check else load_json_safe(MP4_CHECK_CACHE_PATH, {})
    poster_cache: dict[str, dict[str, Any]] = {} if force_check else load_json_safe(POSTER_CHECK_CACHE_PATH, {})

    sem = asyncio.Semaphore(12)
    urls_to_check = [
        ep["mp4Url"] for ep in episodes_meta if ep["mp4Url"] not in mp4_cache
    ]
    if urls_to_check:
        log(f"Verifying Range bytes=0-1023 on {len(urls_to_check)} MP4 URLs...")
        results = await asyncio.gather(
            *(check_range_url(dw_session, sem, u) for u in urls_to_check)
        )
        for u, (ok, status) in zip(urls_to_check, results):
            mp4_cache[u] = {"ok": ok, "status": status}
        save_json_atomic(MP4_CHECK_CACHE_PATH, mp4_cache)

    fallbacks: list[str] = []
    mp4_ok_count = 0
    for ep in episodes_meta:
        res = mp4_cache.get(ep["mp4Url"], {"ok": False, "status": 0})
        if not res["ok"] and ep.get("hdMp4Url"):
            hd_url = ep["hdMp4Url"]
            if hd_url not in mp4_cache:
                ok_hd, st_hd = await check_range_url(dw_session, sem, hd_url)
                mp4_cache[hd_url] = {"ok": ok_hd, "status": st_hd}
                save_json_atomic(MP4_CHECK_CACHE_PATH, mp4_cache)
            if mp4_cache[hd_url]["ok"]:
                fallbacks.append(f"{ep['id']}: SD {ep['mp4Url']} ({res['status']}) -> HD {hd_url}")
                ep["mp4Url"] = hd_url
                mp4_ok_count += 1
            else:
                raise RuntimeError(f"Both SD and HD MP4 failed for {ep['id']}: SD={res}, HD={mp4_cache[hd_url]}")
        elif not res["ok"]:
            raise RuntimeError(f"MP4 failed for {ep['id']}: {ep['mp4Url']} ({res})")
        else:
            mp4_ok_count += 1

    posters_to_check = sorted(
        {
            ep["posterUrl"]
            for ep in episodes_meta
            if ep.get("posterUrl") and ep["posterUrl"] not in poster_cache
        }
    )
    if posters_to_check:
        log(f"Checking {len(posters_to_check)} poster URLs...")
        p_results = await asyncio.gather(
            *(check_poster_url(dw_session, sem, u) for u in posters_to_check)
        )
        for u, (ok, status) in zip(posters_to_check, p_results):
            poster_cache[u] = {"ok": ok, "status": status}
        save_json_atomic(POSTER_CHECK_CACHE_PATH, poster_cache)

    poster_ok_count = 0
    for ep in episodes_meta:
        pu = ep.get("posterUrl")
        if pu:
            if poster_cache.get(pu, {}).get("ok"):
                poster_ok_count += 1
            else:
                ep["posterUrl"] = None

    return mp4_ok_count, poster_ok_count, fallbacks


async def download_and_parse_vtts(
    dw_session: aiohttp.ClientSession,
    episodes_meta: list[dict[str, Any]],
    force_dw: bool,
) -> dict[int, list[dict[str, Any]]]:
    VTT_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(16)

    async def fetch_one(ep: dict[str, Any]) -> tuple[int, list[dict[str, Any]]]:
        dw_id = int(ep["dwId"])
        cache_file = VTT_CACHE_DIR / f"{dw_id}.vtt"
        if not force_dw and cache_file.exists():
            raw_bytes = cache_file.read_bytes()
        else:
            async with sem:
                raw_bytes = b""
                backoff = 0.8
                for attempt in range(1, 5):
                    try:
                        async with dw_session.get(
                            ep["subtitleUrl"],
                            headers=DW_HEADERS,
                            timeout=aiohttp.ClientTimeout(total=25),
                        ) as resp:
                            if resp.status == 200:
                                raw_bytes = await resp.read()
                                cache_file.write_bytes(raw_bytes)
                                break
                            if attempt == 4:
                                raise RuntimeError(f"VTT HTTP {resp.status} for {ep['id']}")
                    except Exception as exc:
                        if attempt == 4:
                            raise RuntimeError(f"VTT fetch failed for {ep['id']}: {exc}") from exc
                    await asyncio.sleep(backoff)
                    backoff *= 2.0

        cues = parse_vtt_bytes(raw_bytes)
        if not cues:
            raise RuntimeError(f"Parsed 0 cues from VTT for {ep['id']} ({ep['subtitleUrl']})")
        return dw_id, cues

    log(f"Downloading & parsing {len(episodes_meta)} VTT files...")
    pairs = await asyncio.gather(*(fetch_one(ep) for ep in episodes_meta))
    return dict(pairs)


async def translate_batch_google_t(
    session: aiohttp.ClientSession,
    endpoint: str,
    client: str,
    batch: list[str],
    proxy_url: str | None,
) -> list[str]:
    form = aiohttp.FormData()
    for text in batch:
        form.add_field("q", text)
    async with session.post(
        endpoint,
        params={"client": client, "sl": "de", "tl": "zh-CN"},
        headers=TRANSLATE_HEADERS,
        data=form,
        proxy=proxy_url,
        timeout=aiohttp.ClientTimeout(total=25),
    ) as resp:
        if resp.status != 200:
            raise RuntimeError(f"HTTP {resp.status} from {endpoint}?client={client}")
        data = await resp.json(content_type=None)
        if not isinstance(data, list) or len(data) != len(batch):
            raise RuntimeError(
                f"Batch length mismatch ({type(data).__name__} len={len(data) if isinstance(data, list) else 'n/a'} != {len(batch)})"
            )
        out: list[str] = []
        for item in data:
            zh = item[0] if isinstance(item, list) else str(item)
            out.append(clean_translation_text(zh))
        return out


async def translate_single_google_single(
    session: aiohttp.ClientSession,
    client: str,
    text: str,
    proxy_url: str | None,
) -> str:
    async with session.get(
        "https://translate.googleapis.com/translate_a/single",
        params={"client": client, "sl": "de", "tl": "zh-CN", "dt": "t", "q": text},
        headers=TRANSLATE_HEADERS,
        proxy=proxy_url,
        timeout=aiohttp.ClientTimeout(total=20),
    ) as resp:
        if resp.status != 200:
            raise RuntimeError(f"HTTP {resp.status} from translate_a/single?client={client}")
        data = await resp.json(content_type=None)
        if not isinstance(data, list) or not data or not isinstance(data[0], list):
            raise RuntimeError("Unexpected translate_a/single payload")
        parts = [seg[0] for seg in data[0] if isinstance(seg, list) and seg and seg[0]]
        return clean_translation_text("".join(parts))


async def translate_single_mymemory(
    session: aiohttp.ClientSession,
    text: str,
    proxy_url: str | None,
) -> str:
    for p in (None, proxy_url):
        try:
            async with session.get(
                "https://api.mymemory.translated.net/get",
                params={"q": text, "langpair": "de|zh-CN"},
                headers=TRANSLATE_HEADERS,
                proxy=p,
                timeout=aiohttp.ClientTimeout(total=20),
            ) as resp:
                if resp.status == 200:
                    data = await resp.json(content_type=None)
                    zh = ((data.get("responseData") or {}).get("translatedText") or "").strip()
                    if zh:
                        return clean_translation_text(zh)
        except Exception:
            continue
    raise RuntimeError(f"MyMemory failed for cue: {text!r}")


async def translate_single_split_sentences(
    session: aiohttp.ClientSession,
    de: str,
    proxy_url: str | None,
) -> str:
    parts = [p.strip() for p in SENTENCE_SPLIT_RE.split(de.strip()) if p.strip()]
    if len(parts) <= 1:
        raise ValueError("Single sentence cannot be split further")
    translated_parts: list[str] = []
    for part in parts:
        zh_part = await translate_single_google_single(session, "gtx", part, proxy_url)
        zh_part = clean_translation_text(normalize_spelled_translation(part, zh_part))
        if not is_valid_translation(part, zh_part):
            zh_part = (
                await translate_batch_google_t(
                    session,
                    "https://translate.googleapis.com/translate_a/t",
                    "dict-chrome-ex",
                    [part],
                    proxy_url,
                )
            )[0]
            zh_part = clean_translation_text(normalize_spelled_translation(part, zh_part))
        if not is_valid_translation(part, zh_part):
            raise ValueError(f"Split sentence translation failed validation: {part!r} -> {zh_part!r}")
        translated_parts.append(zh_part)
    return clean_translation_text("".join(translated_parts))


async def translate_single_with_fallbacks(
    session: aiohttp.ClientSession,
    de: str,
    proxy_url: str | None,
) -> str:
    endpoints = [
        ("single", "", "gtx"),
        ("single", "", "dict-chrome-ex"),
        ("split", "", ""),
        ("t", "https://translate.googleapis.com/translate_a/t", "dict-chrome-ex"),
        ("t", "https://clients5.google.com/translate_a/t", "dict-chrome-ex"),
        ("t", "https://translate.googleapis.com/translate_a/t", "at"),
        ("single", "", "at"),
        ("mymemory", "", ""),
    ]
    last_err: Exception | None = None
    for kind, ep, client in endpoints:
        try:
            if kind == "single":
                zh = await translate_single_google_single(session, client, de, proxy_url)
            elif kind == "split":
                zh = await translate_single_split_sentences(session, de, proxy_url)
            elif kind == "t":
                zh = (await translate_batch_google_t(session, ep, client, [de], proxy_url))[0]
            else:
                zh = await translate_single_mymemory(session, de, proxy_url)
            zh = clean_translation_text(normalize_spelled_translation(de, zh))
            if is_valid_translation(de, zh):
                return zh
            last_err = ValueError(f"Validation failed ({kind}/{client}): {de!r} -> {zh!r}")
        except Exception as exc:
            last_err = exc
        await asyncio.sleep(0.25)
    raise RuntimeError(f"All translation fallbacks failed for {de!r}: {last_err}")


async def translate_all_cues(
    unique_cues: list[str],
    proxy_url: str | None,
    force_translate: bool,
) -> dict[str, str]:
    zh_cache: dict[str, str] = {} if force_translate else load_json_safe(ZH_CACHE_PATH, {})
    purged = 0
    for de in list(zh_cache.keys()):
        if not is_valid_translation(de, zh_cache[de]):
            zh_cache.pop(de, None)
            purged += 1
    if purged:
        log(f"Purged {purged} invalid cached translations for re-translation.")
        save_json_atomic(ZH_CACHE_PATH, zh_cache)
    pending = [
        de
        for de in unique_cues
        if de not in zh_cache or not is_valid_translation(de, zh_cache[de])
    ]
    log(
        f"Translation queue: {len(unique_cues)} unique cues total, "
        f"{len(unique_cues) - len(pending)} cached valid, {len(pending)} pending."
    )
    if not pending:
        return zh_cache

    # Build batches of <= 25 cues and <= 2200 chars
    batches: list[list[str]] = []
    cur_batch: list[str] = []
    cur_chars = 0
    for de in pending:
        if cur_batch and (len(cur_batch) >= 25 or cur_chars + len(de) > 2200):
            batches.append(cur_batch)
            cur_batch = []
            cur_chars = 0
        cur_batch.append(de)
        cur_chars += len(de)
    if cur_batch:
        batches.append(cur_batch)

    endpoints = [
        ("https://translate.googleapis.com/translate_a/t", "dict-chrome-ex"),
        ("https://clients5.google.com/translate_a/t", "dict-chrome-ex"),
        ("https://translate.googleapis.com/translate_a/t", "at"),
    ]

    sem = asyncio.Semaphore(3)
    lock = asyncio.Lock()
    completed_batches = 0

    connector = aiohttp.TCPConnector(limit=10)
    async with aiohttp.ClientSession(trust_env=False, connector=connector) as session:

        async def process_batch(idx: int, batch: list[str]) -> None:
            nonlocal completed_batches
            async with sem:
                translated: list[str] | None = None
                backoff = 0.8
                for attempt in range(6):
                    ep, client = endpoints[(idx + attempt) % len(endpoints)]
                    try:
                        res = await translate_batch_google_t(session, ep, client, batch, proxy_url)
                        translated = res
                        break
                    except Exception as exc:
                        if attempt < 5:
                            await asyncio.sleep(backoff)
                            backoff = min(backoff * 2.0, 10.0)
                        else:
                            log(f"Batch {idx + 1} failed ({exc}); falling back to per-cue translation...")

                if translated is None:
                    translated = []
                    for de in batch:
                        translated.append(await translate_single_with_fallbacks(session, de, proxy_url))
                else:
                    for i, (de, zh) in enumerate(zip(batch, translated)):
                        zh = clean_translation_text(normalize_spelled_translation(de, zh))
                        translated[i] = zh
                        if not is_valid_translation(de, zh):
                            translated[i] = await translate_single_with_fallbacks(session, de, proxy_url)

                async with lock:
                    for de, zh in zip(batch, translated):
                        zh_cache[de] = zh
                    completed_batches += 1
                    if completed_batches % 10 == 0 or completed_batches == len(batches):
                        save_json_atomic(ZH_CACHE_PATH, zh_cache)
                        log(f"  Translated {completed_batches}/{len(batches)} batches ({len(zh_cache)} cached)")

                await asyncio.sleep(0.08)

        await asyncio.gather(*(process_batch(i, b) for i, b in enumerate(batches)))

    save_json_atomic(ZH_CACHE_PATH, zh_cache)
    return zh_cache


def verify_generated_outputs() -> dict[str, Any]:
    assert CATALOG_OUT_PATH.exists(), f"Missing {CATALOG_OUT_PATH}"
    catalog_size = CATALOG_OUT_PATH.stat().st_size
    assert catalog_size <= MAX_JSON_BYTES, f"catalog.json exceeds 1 MB: {catalog_size}"
    catalog = json.loads(CATALOG_OUT_PATH.read_text(encoding="utf-8"))

    assert catalog.get("version") == 1
    assert isinstance(catalog.get("generatedAt"), str) and catalog["generatedAt"]
    levels = catalog.get("levels") or {}
    for lvl in ("A1", "A2", "B1"):
        assert levels.get(lvl, {}).get("totalEpisodes") == 76, f"{lvl} totalEpisodes != 76"
        assert len(levels.get(lvl, {}).get("excludedTextOnly") or []) == 1

    episodes = catalog.get("episodes") or []
    assert len(episodes) == 228, f"Expected 228 episodes, got {len(episodes)}"

    max_ep_bytes = 0
    total_cues = 0
    seen_ids: set[str] = set()
    seen_dw_ids: set[int] = set()
    ep_nums_by_level: dict[str, list[int]] = {"A1": [], "A2": [], "B1": []}
    req_summary_keys = {
        "id",
        "dwId",
        "level",
        "episodeNumber",
        "unit",
        "title",
        "duration",
        "mp4Url",
        "hdMp4Url",
        "hlsUrl",
        "posterUrl",
        "dwUrl",
        "cueCount",
    }

    for ep in episodes:
        assert req_summary_keys.issubset(ep.keys()), f"Missing summary keys in {ep.get('id')}"
        eid = ep["id"]
        assert eid not in seen_ids, f"Duplicate id {eid}"
        seen_ids.add(eid)
        dw_id = ep["dwId"]
        assert dw_id not in seen_dw_ids, f"Duplicate dwId {dw_id}"
        seen_dw_ids.add(dw_id)
        lvl = ep["level"]
        assert lvl in ep_nums_by_level, f"Unexpected level {lvl} in {eid}"
        ep_nums_by_level[lvl].append(ep["episodeNumber"])
        assert "abschlusstest" not in ep["title"].lower()
        assert ep["duration"] > 0, f"Invalid duration in {eid}: {ep['duration']}"
        assert ep["mp4Url"].startswith("https://") and ".mp4" in ep["mp4Url"]
        assert isinstance(ep["hdMp4Url"], str) and ep["hdMp4Url"].startswith("https://") and ".mp4" in ep["hdMp4Url"], (
            f"Invalid hdMp4Url in {eid}: {ep['hdMp4Url']!r}"
        )
        assert ep["hdMp4Url"] != ep["mp4Url"], f"hdMp4Url equals mp4Url in {eid}"
        assert isinstance(ep["hlsUrl"], str) and ep["hlsUrl"].startswith("https://") and ".m3u8" in ep["hlsUrl"], (
            f"Invalid hlsUrl in {eid}: {ep['hlsUrl']!r}"
        )
        assert isinstance(ep["posterUrl"], str) and ep["posterUrl"].startswith("https://"), (
            f"Invalid posterUrl in {eid}: {ep['posterUrl']!r}"
        )
        assert ep["cueCount"] > 0

        ep_path = EPISODES_OUT_DIR / f"{eid}.json"
        assert ep_path.exists(), f"Missing {ep_path}"
        ep_bytes = ep_path.stat().st_size
        assert ep_bytes <= MAX_JSON_BYTES, f"{ep_path} exceeds 1 MB: {ep_bytes}"
        max_ep_bytes = max(max_ep_bytes, ep_bytes)

        detail = json.loads(ep_path.read_text(encoding="utf-8"))
        for k in ("id", "dwId", "level", "episodeNumber", "title", "cues"):
            assert k in detail, f"Missing {k} in {eid}.json"
        cues = detail["cues"]
        assert len(cues) == ep["cueCount"], f"cueCount mismatch in {eid}"

        prev_st = -1.0
        for idx, cue in enumerate(cues):
            assert cue["id"] == f"c{idx + 1}"
            assert cue["index"] == idx
            st, et = cue["startTime"], cue["endTime"]
            assert 0.0 <= st < et, f"Bad timestamps in {eid}/{cue['id']}: {st}..{et}"
            assert st >= prev_st, f"Non-monotonic startTime in {eid}/{cue['id']}: {st} < {prev_st}"
            prev_st = st
            de, zh = cue["german"], cue["chinese"]
            assert de and not TAG_RE.search(de), f"Stray tag or empty german in {eid}/{cue['id']}: {de!r}"
            assert not ZERO_WIDTH_CTRL_RE.search(de), f"Control/zero-width char in german {eid}/{cue['id']}: {de!r}"
            assert not ZERO_WIDTH_CTRL_RE.search(zh), f"Control/zero-width char in chinese {eid}/{cue['id']}: {zh!r}"
            assert not has_non_gb2312_cjk(zh), f"Non-GB2312 CJK char in chinese {eid}/{cue['id']}: {zh!r}"
            assert is_valid_translation(de, zh), f"Invalid translation in {eid}/{cue['id']}: {de!r} -> {zh!r}"
            total_cues += 1

    for lvl, nums in ep_nums_by_level.items():
        assert nums == list(range(1, 77)), f"{lvl} episodeNumbers not sequential 1..76: {nums}"

    ep_files_on_disk = list(EPISODES_OUT_DIR.glob("*.json"))
    assert len(ep_files_on_disk) == 228, f"Expected 228 files on disk, got {len(ep_files_on_disk)}"

    return {
        "episodes": len(episodes),
        "totalCues": total_cues,
        "catalogBytes": catalog_size,
        "maxEpisodeBytes": max_ep_bytes,
    }


async def run_pipeline(args: argparse.Namespace) -> None:
    if args.verify_only:
        stats = verify_generated_outputs()
        log(f"Verification PASSED: {json.dumps(stats)}")
        return

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    translate_proxy = resolve_translate_proxy(args.proxy)
    log(f"Cache dir: {CACHE_DIR}")
    log(f"Split-routing: DW proxy={args.dw_proxy or 'DIRECT'}, Translate proxy={translate_proxy or 'DIRECT'}")

    connector = aiohttp.TCPConnector(limit=24)
    async with aiohttp.ClientSession(trust_env=False, connector=connector) as dw_session:
        courses_data, lessons_cache = await fetch_courses_and_lessons(
            dw_session, force_dw=args.force_dw, dw_proxy=args.dw_proxy
        )

        levels_meta: dict[str, dict[str, Any]] = {}
        episodes_meta: list[dict[str, Any]] = []

        for level in ("A1", "A2", "B1"):
            course = courses_data[level]
            links = [
                lk
                for lk in course.get("contentLinks", [])
                if lk.get("targetType") == "LESSON"
            ]
            links.sort(key=lambda x: int(x.get("order", 0)))

            excluded: list[str] = []
            ep_num = 0
            for lk in links:
                tid = int(lk["targetId"])
                name = (lk.get("name") or "").strip()
                unit = (lk.get("groupName") or "").strip()
                if tid in EXCLUDED_LESSON_IDS or unit == "Abschlusstest" or "Abschlusstest" in name:
                    excluded.append(f"{tid}: {name}")
                    continue
                ep_num += 1
                lesson = lessons_cache[str(tid)]
                media = extract_media_urls(lesson)
                title = (lesson.get("title") or name).strip()
                ep_id = f"nw-{level.lower()}-{ep_num:02d}-{tid}"
                episodes_meta.append(
                    {
                        "id": ep_id,
                        "dwId": tid,
                        "level": level,
                        "episodeNumber": ep_num,
                        "unit": unit,
                        "title": title,
                        **media,
                    }
                )
            levels_meta[level] = {
                "totalEpisodes": ep_num,
                "excludedTextOnly": excluded,
            }

        if not args.skip_mp4_check:
            mp4_ok, poster_ok, fallbacks = await verify_media_and_posters(
                dw_session, episodes_meta, force_check=args.force_dw
            )
            log(f"Media check: {mp4_ok}/228 MP4 OK (fallbacks={len(fallbacks)}), {poster_ok}/228 posters OK")
            for fb in fallbacks:
                log(f"  MP4 fallback: {fb}")

        cues_by_dw_id = await download_and_parse_vtts(
            dw_session, episodes_meta, force_dw=args.force_dw
        )

    unique_cues: list[str] = []
    seen_de: set[str] = set()
    total_raw_cues = 0
    for ep in episodes_meta:
        for cue in cues_by_dw_id[ep["dwId"]]:
            total_raw_cues += 1
            de = cue["german"]
            if de not in seen_de:
                seen_de.add(de)
                unique_cues.append(de)

    log(f"Parsed {total_raw_cues} total cues ({len(unique_cues)} unique) across {len(episodes_meta)} episodes.")

    zh_map = await translate_all_cues(
        unique_cues, proxy_url=translate_proxy, force_translate=args.force_translate
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    EPISODES_OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Remove stale episode files not in current 228 set
    expected_filenames = {f"{ep['id']}.json" for ep in episodes_meta}
    for existing in EPISODES_OUT_DIR.glob("*.json"):
        if existing.name not in expected_filenames:
            existing.unlink()

    catalog_episodes: list[dict[str, Any]] = []
    for ep in episodes_meta:
        cues = cues_by_dw_id[ep["dwId"]]
        full_cues = [
            {
                "id": c["id"],
                "index": c["index"],
                "startTime": c["startTime"],
                "endTime": c["endTime"],
                "german": c["german"],
                "chinese": zh_map[c["german"]],
            }
            for c in cues
        ]
        detail_payload = {
            "id": ep["id"],
            "dwId": ep["dwId"],
            "level": ep["level"],
            "episodeNumber": ep["episodeNumber"],
            "title": ep["title"],
            "cues": full_cues,
        }
        save_json_atomic(EPISODES_OUT_DIR / f"{ep['id']}.json", detail_payload)

        catalog_episodes.append(
            {
                "id": ep["id"],
                "dwId": ep["dwId"],
                "level": ep["level"],
                "episodeNumber": ep["episodeNumber"],
                "unit": ep["unit"],
                "title": ep["title"],
                "duration": ep["duration"],
                "mp4Url": ep["mp4Url"],
                "hdMp4Url": ep["hdMp4Url"],
                "hlsUrl": ep["hlsUrl"],
                "posterUrl": ep["posterUrl"],
                "dwUrl": ep["dwUrl"],
                "cueCount": len(full_cues),
            }
        )

    catalog_payload = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "levels": levels_meta,
        "episodes": catalog_episodes,
    }
    save_json_atomic(CATALOG_OUT_PATH, catalog_payload)

    stats = verify_generated_outputs()
    log(f"Pipeline complete & verified: {json.dumps(stats)}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & translate Nicos Weg A1-B1 corpus")
    parser.add_argument("--force-dw", action="store_true", help="Ignore DW GraphQL/VTT/MP4 caches")
    parser.add_argument("--force-translate", action="store_true", help="Ignore translation cache")
    parser.add_argument("--skip-mp4-check", action="store_true", help="Skip 228-URL MP4 Range verification")
    parser.add_argument("--verify-only", action="store_true", help="Only verify generated JSON outputs")
    parser.add_argument("--proxy", default=None, help="Explicit proxy URL for Google Translate")
    parser.add_argument("--dw-proxy", default=None, help="Optional proxy URL for DW GraphQL")
    args = parser.parse_args()

    try:
        asyncio.run(run_pipeline(args))
    except KeyboardInterrupt:
        return 130
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
