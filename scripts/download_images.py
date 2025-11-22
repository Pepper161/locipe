"""
Seed image downloader for prisma/seed.ts references.

優先して Google Custom Search JSON API（環境変数 GOOGLE_CSE_API_KEY, GOOGLE_CSE_CX が必要）
→ DuckDuckGo → Unsplash → LoremFlickr の順でフォールバックします。

使い方:
    pip install requests
    export GOOGLE_CSE_API_KEY=... GOOGLE_CSE_CX=...
    python scripts/download_images.py

必要に応じて: --force で既存ファイルも上書き。
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Iterable, List, Optional, Tuple

import requests

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_IMAGES = ROOT / "public" / "images"

# (relative_path, base_query, kind)
IMAGE_TARGETS: Iterable[Tuple[str, str, str]] = [
    ("ingredients/okra.jpg", "okra", "ingredient"),
    ("ingredients/kangkung.jpg", "water spinach", "ingredient"),
    ("ingredients/eggplant.jpg", "eggplant", "ingredient"),
    ("ingredients/chicken-thigh.jpg", "chicken thigh", "ingredient"),
    ("ingredients/shrimp.jpg", "shrimp", "ingredient"),
    ("ingredients/squid.jpg", "squid", "ingredient"),
    ("ingredients/coconut-milk.jpg", "coconut milk", "ingredient"),
    ("ingredients/dried-anchovies.jpg", "dried anchovies", "ingredient"),
    ("ingredients/jasmine-rice.jpg", "jasmine rice", "ingredient"),
    ("ingredients/rice-noodles.jpg", "rice noodles", "ingredient"),
    ("ingredients/flat-rice-noodles.jpg", "flat rice noodles", "ingredient"),
    ("ingredients/lemongrass.jpg", "lemongrass", "ingredient"),
    ("ingredients/pandan-leaf.jpg", "pandan leaf", "ingredient"),
    ("ingredients/red-chili.jpg", "red chili", "ingredient"),
    ("ingredients/birds-eye-chili.jpg", "bird's eye chili", "ingredient"),
    ("ingredients/garlic.jpg", "garlic", "ingredient"),
    ("ingredients/shallot.jpg", "shallot", "ingredient"),
    ("ingredients/ginger.jpg", "ginger root", "ingredient"),
    ("ingredients/turmeric-powder.jpg", "turmeric powder", "ingredient"),
    ("ingredients/cucumber.jpg", "cucumber", "ingredient"),
    ("ingredients/egg.jpg", "egg", "ingredient"),
    ("ingredients/coconut-flakes.jpg", "coconut flakes", "ingredient"),
    ("ingredients/soy-sauce.jpg", "soy sauce", "ingredient"),
    ("ingredients/instant-noodles.jpg", "instant noodles", "ingredient"),
    ("ingredients/tempeh.jpg", "tempeh", "ingredient"),
    ("ingredients/tofu.jpg", "tofu", "ingredient"),
    ("ingredients/long-beans.jpg", "long beans", "ingredient"),
    ("ingredients/belacan.jpg", "shrimp paste", "ingredient"),
    ("ingredients/cabbage.jpg", "cabbage", "ingredient"),
    ("recipes/nasi-lemak.jpg", "nasi lemak", "recipe"),
    ("recipes/kari-ayam.jpg", "kari ayam", "recipe"),
    ("recipes/meehun-goreng.jpg", "meehoon goreng", "recipe"),
    ("recipes/char-kuey-teow.jpg", "char kuey teow", "recipe"),
    ("recipes/sambal-okra.jpg", "sambal okra", "recipe"),
    ("recipes/sambal-kangkung.jpg", "sambal kangkung", "recipe"),
    ("recipes/laksa-lemak.jpg", "laksa lemak", "recipe"),
    ("recipes/nasi-goreng-kampung.jpg", "nasi goreng kampung", "recipe"),
    ("recipes/ayam-goreng-kunyit.jpg", "ayam goreng kunyit", "recipe"),
    ("recipes/sotong-masak-kunyit.jpg", "sotong masak kunyit", "recipe"),
    ("recipes/turmeric-rice.jpg", "turmeric rice", "recipe"),
    ("recipes/mee-goreng-mamak.jpg", "mee goreng mamak", "recipe"),
    ("recipes/goreng-tempeh.jpg", "tempeh stir fry", "recipe"),
    ("recipes/long-beans-belacan.jpg", "long beans belacan", "recipe"),
    ("recipes/tofu-kicap.jpg", "tofu kicap", "recipe"),
]

USER_AGENT = "Mozilla/5.0 (compatible; LocipeImageFetcher/1.0)"
GOOGLE_API_KEY = os.getenv("GOOGLE_CSE_API_KEY")
GOOGLE_CX = os.getenv("GOOGLE_CSE_CX")


def fetch_google_image(query: str) -> Optional[bytes]:
    """Use Google Custom Search JSON API (requires GOOGLE_CSE_API_KEY and GOOGLE_CSE_CX)."""
    if not GOOGLE_API_KEY or not GOOGLE_CX:
        return None
    try:
        params = {
            "key": GOOGLE_API_KEY,
            "cx": GOOGLE_CX,
            "q": query,
            "searchType": "image",
            "num": 5,
        }
        resp = requests.get(
            "https://www.googleapis.com/customsearch/v1",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=15,
        )
        if resp.status_code != 200:
            return None
        data = resp.json()
        items: List[dict] = data.get("items", []) or []
        for item in items:
            link = item.get("link")
            if not link:
                continue
            try:
                img = requests.get(link, headers={"User-Agent": USER_AGENT}, timeout=15)
                img.raise_for_status()
                if "image" in img.headers.get("content-type", "") and img.content:
                    return img.content
            except Exception:
                continue
    except Exception:
        return None
    return None


def fetch_duckduckgo_image(query: str) -> Optional[bytes]:
    """Use DuckDuckGo unofficial JSON endpoint."""
    try:
        session = requests.Session()
        session.headers.update({"User-Agent": USER_AGENT})
        # Get token
        token_resp = session.get(
            "https://duckduckgo.com/",
            params={"q": query},
            timeout=10,
        )
        token_resp.raise_for_status()
        vqd = None
        for part in token_resp.text.split('"'):
            if part.startswith("vqd"):
                # vqd token follows after 'vqd":"<token>'
                idx = token_resp.text.find('"vqd"')
                if idx != -1:
                    start = token_resp.text.find('"', idx + 5) + 1
                    end = token_resp.text.find('"', start)
                    vqd = token_resp.text[start:end]
                break
        if not vqd:
            return None

        api_resp = session.get(
            "https://duckduckgo.com/i.js",
            params={"q": query, "o": "json", "vqd": vqd},
            headers={"Referer": "https://duckduckgo.com/"},
            timeout=10,
        )
        api_resp.raise_for_status()
        data = api_resp.json()
        results: List[dict] = data.get("results", [])
        for item in results:
            url = item.get("image")
            if not url:
                continue
            try:
                img = session.get(url, timeout=15)
                img.raise_for_status()
                if "image" in img.headers.get("content-type", "") and img.content:
                    return img.content
            except Exception:
                continue
    except Exception:
        return None
    return None


def fetch_unsplash_image(query: str) -> Optional[bytes]:
    try:
        resp = requests.get(
            f"https://source.unsplash.com/800x600/?{query}",
            headers={"User-Agent": USER_AGENT},
            timeout=15,
        )
        if resp.status_code != 200:
            return None
        if "image" not in resp.headers.get("content-type", ""):
            return None
        return resp.content
    except Exception:
        return None


def fetch_loremflickr_image(query: str) -> Optional[bytes]:
    try:
        resp = requests.get(
            f"https://loremflickr.com/800/600/{query.replace(' ',',')}",
            headers={"User-Agent": USER_AGENT},
            timeout=15,
        )
        if resp.status_code != 200:
            return None
        if "image" not in resp.headers.get("content-type", ""):
            return None
        return resp.content
    except Exception:
        return None


PROVIDERS = [fetch_google_image, fetch_duckduckgo_image, fetch_unsplash_image, fetch_loremflickr_image]


def build_query(base_query: str, kind: str) -> str:
  # bias toward food photography
  suffix = "food photo"
  if kind == "ingredient":
      return f"{base_query} ingredient {suffix}"
  return f"{base_query} dish {suffix}"


def download_one(rel_path: str, base_query: str, kind: str, force: bool = False) -> bool:
    target_path = PUBLIC_IMAGES / rel_path
    if target_path.exists() and not force:
        # Skip existing valid-looking files
        if target_path.stat().st_size > 1024:
            print(f"Skip existing {rel_path}")
            return False

    target_path.parent.mkdir(parents=True, exist_ok=True)
    query = build_query(base_query, kind)
    print(f"Downloading {rel_path} (query: {query})")

    for provider in PROVIDERS:
        data = provider(query)
        if data:
            target_path.write_bytes(data)
            print(f"  Success via {provider.__name__}")
            return True
        else:
            print(f"  {provider.__name__} failed, trying next...")
    print(f"  All providers failed for {rel_path}")
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Download seed images with fallbacks.")
    parser.add_argument("--force", action="store_true", help="overwrite existing files")
    args = parser.parse_args()

    downloaded = 0
    for rel_path, base_query, kind in IMAGE_TARGETS:
        if download_one(rel_path, base_query, kind, force=args.force):
            downloaded += 1

    print(f"Done. Downloaded/updated {downloaded} images into {PUBLIC_IMAGES}.")


if __name__ == "__main__":
    try:
        import requests  # noqa: F401
    except ModuleNotFoundError:
        print("requests is required. Install with: pip install requests", file=sys.stderr)
        sys.exit(1)
    main()
