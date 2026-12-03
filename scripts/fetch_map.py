"""Download reproducible public data for the locally hosted map."""
import concurrent.futures
import json
import math
from pathlib import Path
import sys
import time
import requests

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "dist" / "data"
ASSETS = ROOT / "dist" / "assets"
BBOX = "39.864,116.361,39.958,116.425"
MAP_QUERY = f'''[out:json][timeout:45];(
way["highway"~"^(primary|secondary|tertiary|residential|unclassified|pedestrian|living_street|motorway|trunk|primary_link|secondary_link)$"]({BBOX});
way["natural"="water"]({BBOX});
way["waterway"~"^(river|canal|stream)$"]({BBOX});
way["leisure"~"^(park|garden)$"]({BBOX});
way["landuse"~"^(grass|forest|cemetery)$"]({BBOX});
relation["natural"="water"]["type"="multipolygon"]({BBOX});
);out geom;'''
POI_QUERY = f'''[out:json][timeout:45];(
nwr["name"~"^(钟楼|鼓楼|万宁桥|景山|景山公园|万春亭|故宫|故宫博物院|太和殿|社稷坛|中山公园|太庙|劳动人民文化宫|北京市劳动人民文化宫|端门|天安门|外金水桥|金水桥|天安门广场|人民英雄纪念碑|正阳门|正阳门箭楼|天坛|天坛公园|祈年殿|先农坛|北京古代建筑博物馆|太岁殿|永定门|南中轴御道|中轴线南段道路遗存|永定门北侧石板道遗存|珠市口|天桥|地安门|正阳桥|神武门|午门)$"]({BBOX});
);out center;'''
BASES = ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.osm.ch/api/interpreter")
HEADERS = {"User-Agent": "BeijingAxisCourseMap/1.0 (public educational cartography)"}

def download_query(query):
    for base in BASES:
        try:
            response = requests.get(base, params={"data": query}, headers=HEADERS, timeout=55)
            response.raise_for_status()
            data = response.json()
            if data.get("elements"):
                return data
        except (requests.RequestException, ValueError) as error:
            print(f"{base}: {error}", flush=True)
    raise RuntimeError("OpenStreetMap Overpass returned no data")

def coordinates(geometry):
    return [[round(p["lon"], 6), round(p["lat"], 6)] for p in geometry or [] if p]

def merge_rings(segments):
    lines = [line[:] for line in segments if len(line) > 1]
    rings = []
    while lines:
        ring = lines.pop()
        while ring[-1] != ring[0]:
            for i, part in enumerate(lines):
                if ring[-1] in (part[0], part[-1]):
                    if ring[-1] == part[-1]:
                        part.reverse()
                    ring.extend(part[1:])
                    lines.pop(i)
                    break
            else:
                break
        if len(ring) >= 4 and ring[0] == ring[-1]:
            rings.append(ring)
    return rings

def feature(kind, geometry_type, coords, name=None):
    props = {"kind": kind}
    if name:
        props["name"] = name
    return {"type": "Feature", "properties": props, "geometry": {"type": geometry_type, "coordinates": coords}}

def to_geojson(document):
    features = []
    for item in document["elements"]:
        tags = item.get("tags", {})
        name = tags.get("name:zh", tags.get("name"))
        if item["type"] == "relation":
            outer = merge_rings([coordinates(m.get("geometry")) for m in item.get("members", []) if m.get("role") == "outer"])
            inner = merge_rings([coordinates(m.get("geometry")) for m in item.get("members", []) if m.get("role") == "inner"])
            if len(outer) == 1:
                features.append(feature("water", "Polygon", [outer[0], *inner], name))
            elif outer:
                features.append(feature("water", "MultiPolygon", [[part] for part in outer], name))
            continue
        coords = coordinates(item.get("geometry"))
        if len(coords) < 2:
            continue
        h = tags.get("highway", "")
        if h:
            kind = "major" if h in {"primary", "secondary", "trunk", "motorway"} else "street" if h in {"tertiary", "residential", "pedestrian"} else "minor"
            features.append(feature(kind, "LineString", coords, name if kind == "major" else None))
        elif tags.get("waterway"):
            features.append(feature("stream", "LineString", coords, name))
        elif len(coords) >= 4 and coords[0] == coords[-1]:
            kind = "water" if tags.get("natural") == "water" else "green"
            features.append(feature(kind, "Polygon", [coords], name))
    return {"type": "FeatureCollection", "properties": {"source": "OpenStreetMap contributors, ODbL 1.0", "retrieved": document["osm3s"]["timestamp_osm_base"], "bbox": BBOX}, "features": features}

def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")

def fetch_asset(name, url):
    response = requests.get(url, timeout=32, headers=HEADERS)
    response.raise_for_status()
    (ASSETS / name).write_bytes(response.content)
    print(name, len(response.content), flush=True)

def map_data():
    raw = download_query(MAP_QUERY)
    result = to_geojson(raw)
    write_json(DATA / "old-beijing.geojson", result)
    print("Basemap", len(result["features"]), result["properties"]["retrieved"], flush=True)

def points():
    raw = download_query(POI_QUERY)
    result = []
    for item in raw["elements"]:
        pos = item.get("center", item)
        tags = item["tags"]
        result.append({"name": tags.get("name"), "type": item["type"], "id": item["id"], "lon": pos["lon"], "lat": pos["lat"], "tags": {k: v for k, v in tags.items() if k in ("historic", "tourism", "leisure", "building", "amenity", "bridge", "highway", "wikidata")}})
    write_json(ROOT / "scripts" / "coordinate-candidates.json", result)
    for item in result:
        print(item["name"], item["type"], item["id"], item["lon"], item["lat"], item["tags"], flush=True)

if __name__ == "__main__":
    jobs = [map_data, points]
    assets = {"leaflet.js":"https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", "leaflet.css":"https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", "leaflet-license.txt":"https://unpkg.com/leaflet@1.9.4/LICENSE"}
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(job) for job in jobs]
        futures += [executor.submit(fetch_asset, name, url) for name, url in assets.items()]
        for future in futures:
            future.result()



