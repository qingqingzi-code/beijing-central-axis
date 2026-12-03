"""Fetch licensed photographs and make web-sized derivatives."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import md5
from io import BytesIO
from pathlib import Path
from urllib.parse import quote
import json
import requests
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dist" / "data"
ASSETS = ROOT / "dist" / "assets"
CLIENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"

def download(photo):
    name = photo["file"].replace(" ", "_")
    key = md5(name.encode()).hexdigest()
    encoded = quote(name)
    wiki = "https://upload.wikimedia.org/wikipedia/commons"
    suffix = f"{key[0]}/{key[:2]}/{encoded}"
    options = [
        f"{wiki}/thumb/{suffix}/1280px-{encoded}",
        f"{wiki}/thumb/{suffix}/960px-{encoded}",
        f"https://commons.wikimedia.org/wiki/Special:Redirect/file/{encoded}?width=1280",
        f"{wiki}/{suffix}",
    ]
    for url in options:
        try:
            response = requests.get(url, headers={"User-Agent": CLIENT}, timeout=14)
            response.raise_for_status()
            with Image.open(BytesIO(response.content)) as source:
                return ImageOps.exif_transpose(source).convert("RGB")
        except (requests.RequestException, OSError) as error:
            print(photo["id"], type(error).__name__, flush=True)
    raise RuntimeError(f"No licensed source image could be downloaded for {photo['id']}")

def prepare(photo):
    original = ASSETS / photo["asset"]
    if original.exists():
        image = Image.open(original).convert("RGB")
    else:
        image = download(photo)
        image.thumbnail((1350, 1000))
        image.save(original, quality=83, method=6)
    thumbnail = ImageOps.fit(image, (320, 212), centering=(0.5, 0.47))
    thumbnail.save(ASSETS / photo["thumb"], quality=77, method=6)
    print(photo["id"], image.size, original.stat().st_size, flush=True)

if __name__ == "__main__":
    data = json.loads((DATA / "experience.json").read_text(encoding="utf-8-sig"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(prepare, data["photos"]))

