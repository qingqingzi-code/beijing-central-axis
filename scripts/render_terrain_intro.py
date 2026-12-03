"""Render the terrain fly-in from a NASA Blue Marble global equirectangular JPEG.

Use the August 2004 global image from the project's README. Requires NumPy,
Pillow and FFmpeg with the libx264 encoder.
"""
import argparse
import math
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw


SIZE = 720
FPS = 30
DURATION = 3.6
BEIJING_LAT, BEIJING_LON = map(math.radians, (39.907, 116.393))
BACKGROUND = np.array([11, 24, 29], dtype=np.float32)
GRID = np.arange(SIZE, dtype=np.float32) - (SIZE - 1) / 2
X, Y = np.meshgrid(GRID, -GRID)
DISTANCE = np.hypot(X, Y)


def smooth(time, start, end):
    fraction = max(0, min(1, (time - start) / (end - start)))
    return fraction * fraction * (3 - 2 * fraction)


def project(texture, time):
    swing = 1 - smooth(time, 0, 2.3)
    latitude = BEIJING_LAT - math.radians(16) * swing
    longitude = BEIJING_LON - math.radians(22) * swing
    radius = 250 * math.exp(0.16 * smooth(time, 0, 1.15) + 2.62 * smooth(time, 0.9, DURATION))
    east, north = X / radius, Y / radius
    front = np.sqrt(np.maximum(0, 1 - east ** 2 - north ** 2))
    sin_lat, cos_lat = math.sin(latitude), math.cos(latitude)
    world_lat = np.arcsin(np.clip(front * sin_lat + north * cos_lat, -1, 1))
    world_lon = longitude + np.arctan2(east, front * cos_lat - north * sin_lat)
    height, width = texture.shape[:2]
    col = ((world_lon / math.tau + 0.5) * width - 0.5) % width
    row = np.clip((0.5 - world_lat / math.pi) * height - 0.5, 0, height - 1)
    col0, row0 = col.astype(np.int32), row.astype(np.int32)
    col1, row1 = (col0 + 1) % width, np.minimum(row0 + 1, height - 1)
    u, v = (col - col0)[..., None], (row - row0)[..., None]
    upper = texture[row0, col0] * (1 - u) + texture[row0, col1] * u
    lower = texture[row1, col0] * (1 - u) + texture[row1, col1] * u
    land = upper * (1 - v) + lower * v
    light = np.clip(front * 0.58 - east * 0.21 + north * 0.17, 0, 0.65)
    land *= (0.61 + light * 0.6)[..., None]
    land += (1 - front)[..., None] ** 4 * np.array([10, 29, 40])
    air = np.exp(-np.maximum(0, DISTANCE - radius) / 5.5)
    space = BACKGROUND + air[..., None] * np.array([22, 49, 59])
    visible = np.clip(radius + 0.5 - DISTANCE, 0, 1)[..., None]
    pixels = space * (1 - visible) + land * visible
    image = Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8))

    longitude_delta = BEIJING_LON - longitude
    target_east = math.cos(BEIJING_LAT) * math.sin(longitude_delta)
    target_north = math.sin(BEIJING_LAT) * cos_lat - math.cos(BEIJING_LAT) * sin_lat * math.cos(longitude_delta)
    center = (SIZE - 1) / 2
    x, y = center + radius * target_east, center - radius * target_north
    ring = 11 + 5 * smooth(time, 0.75, 3.0)
    draw = ImageDraw.Draw(image)
    draw.ellipse((x - ring, y - ring, x + ring, y + ring), outline="#f9dda0", width=2)
    draw.ellipse((x - 3, y - 3, x + 3, y + 3), fill="#fff1c7")
    return image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("texture", type=Path)
    args = parser.parse_args()
    # The 2 km global JPEG is 21,600 by 10,800. Decode at half size to limit memory.
    Image.MAX_IMAGE_PIXELS = 250_000_000
    with Image.open(args.texture) as source:
        if source.width != source.height * 2:
            parser.error("expected a 2:1 global equirectangular image")
        if source.width > 10800:
            source.draft("RGB", (10800, 5400))
        texture = np.asarray(source.convert("RGB"))

    assets = Path(__file__).resolve().parents[1] / "dist" / "assets"
    encoder = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
               "-pixel_format", "rgb24", "-video_size", f"{SIZE}x{SIZE}", "-framerate", str(FPS),
               "-i", "pipe:0", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20",
               "-movflags", "+faststart", str(assets / "terrain-fly-in.mp4")]
    with subprocess.Popen(encoder, stdin=subprocess.PIPE) as process:
        for index in range(round(FPS * DURATION)):
            frame = project(texture, index / FPS)
            if index == 0:
                frame.save(assets / "terrain-fly-in.webp", quality=87)
            process.stdin.write(frame.tobytes())
        process.stdin.close()
        if process.wait():
            raise RuntimeError("FFmpeg could not encode the terrain fly-in")


if __name__ == "__main__":
    main()
