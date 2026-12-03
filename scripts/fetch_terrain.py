"""Build a small, attributed WGS84 elevation grid from AWS Terrain Tiles."""
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
import json
import math
import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BOUNDS = (116.361, 39.863, 116.426, 39.948)
COLUMNS, ROWS = 76, 102
ZOOM = 13
TILE_SIZE = 256
BASE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
SOURCE = "https://registry.opendata.aws/terrain-tiles/"

def world_pixel(lon, lat):
    size = TILE_SIZE * 2**ZOOM
    return (
        (lon + 180) / 360 * size - 0.5,
        (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size - 0.5,
    )

def tile_image(key):
    x, y = key
    url = f"{BASE}/{ZOOM}/{x}/{y}.png"
    response = requests.get(url, timeout=30)
    response.raise_for_status()
    with Image.open(BytesIO(response.content)) as image:
        assert image.size == (TILE_SIZE, TILE_SIZE), url
        return key, image.convert("RGB").load()

def sample_grid():
    west, south, east, north = BOUNDS
    nw = world_pixel(west, north)
    se = world_pixel(east, south)
    tile_ids = [
        (x, y)
        for x in range(math.floor(nw[0]) // TILE_SIZE, math.ceil(se[0]) // TILE_SIZE + 1)
        for y in range(math.floor(nw[1]) // TILE_SIZE, math.ceil(se[1]) // TILE_SIZE + 1)
    ]
    with ThreadPoolExecutor(max_workers=8) as pool:
        tiles = dict(pool.map(tile_image, tile_ids))

    def decode(x, y):
        rgb = tiles[(x // TILE_SIZE, y // TILE_SIZE)]
        red, green, blue = rgb[x % TILE_SIZE, y % TILE_SIZE]
        return red * 256 + green + blue / 256 - 32768

    def interpolate(lon, lat):
        x, y = world_pixel(lon, lat)
        col, row = math.floor(x), math.floor(y)
        dx, dy = x - col, y - row
        nw, ne = decode(col, row), decode(col + 1, row)
        sw, se = decode(col, row + 1), decode(col + 1, row + 1)
        return (1 - dy) * (nw + dx * (ne - nw)) + dy * (sw + dx * (se - sw))

    values = [
        round(interpolate(west + (east - west) * col / (COLUMNS - 1), north - (north - south) * row / (ROWS - 1)), 1)
        for row in range(ROWS) for col in range(COLUMNS)
    ]
    assert all(-100 < z < 300 for z in values)
    assert max(values) - min(values) > 5
    result = {
        "bounds": BOUNDS, "columns": COLUMNS, "rows": ROWS,
        "units": "m", "min": min(values), "max": max(values),
        "format": "north-to-south rows; west-to-east columns; WGS84",
        "source": SOURCE, "tiles": [[ZOOM, *key] for key in tile_ids],
        "elevation": values,
    }
    target = ROOT / "dist" / "data" / "terrain.json"
    target.write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"DEM {len(values)} samples, {len(tile_ids)} tiles, {min(values)}–{max(values)} m, {target.stat().st_size} bytes")

if __name__ == "__main__":
    sample_grid()

