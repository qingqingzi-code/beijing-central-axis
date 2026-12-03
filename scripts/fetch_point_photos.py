"""Prepare small local images for the map preview, using their Commons source records."""
from concurrent.futures import ThreadPoolExecutor
import json

from fetch_photos import ASSETS, DATA, download

def prepare(point_photo):
    target = ASSETS / point_photo["preview"]
    if target.exists():
        return
    image = download({"id": point_photo["point"], "file": point_photo["file"]})
    image.thumbnail((845, 570))
    image.save(target, quality=82, method=5)
    print(point_photo["point"], target.name, target.stat().st_size, flush=True)

if __name__ == "__main__":
    photos = json.loads((DATA / "point-photos.json").read_text(encoding="utf-8-sig"))
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(prepare, photos))

