#!/usr/bin/env python3
"""Generate the procedural Asteron OpenGraph raster without image dependencies."""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path


WIDTH = 1200
HEIGHT = 630
OUTPUT = Path(__file__).resolve().parents[1] / "static" / "images" / "og-asteron.png"

GLYPHS = {
    "A": ("01110", "10001", "10001", "11111", "10001", "10001", "10001"),
    "E": ("11111", "10000", "10000", "11110", "10000", "10000", "11111"),
    "N": ("10001", "11001", "11001", "10101", "10011", "10011", "10001"),
    "O": ("01110", "10001", "10001", "10001", "10001", "10001", "01110"),
    "R": ("11110", "10001", "10001", "11110", "10100", "10010", "10001"),
    "S": ("01111", "10000", "10000", "01110", "00001", "00001", "11110"),
    "T": ("11111", "00100", "00100", "00100", "00100", "00100", "00100"),
}


def blend(buffer: bytearray, x: int, y: int, color: tuple[int, int, int], alpha: float) -> None:
    if not (0 <= x < WIDTH and 0 <= y < HEIGHT):
        return
    index = (y * WIDTH + x) * 3
    inverse = 1.0 - alpha
    buffer[index] = int(buffer[index] * inverse + color[0] * alpha)
    buffer[index + 1] = int(buffer[index + 1] * inverse + color[1] * alpha)
    buffer[index + 2] = int(buffer[index + 2] * inverse + color[2] * alpha)


def draw_word(buffer: bytearray, word: str, x: int, y: int, scale: int = 3) -> None:
    cursor = x
    for character in word:
        glyph = GLYPHS[character]
        for row, values in enumerate(glyph):
            for column, value in enumerate(values):
                if value != "1":
                    continue
                for offset_y in range(scale):
                    for offset_x in range(scale):
                        blend(
                            buffer,
                            cursor + column * scale + offset_x,
                            y + row * scale + offset_y,
                            (230, 232, 226),
                            0.94,
                        )
        cursor += 7 * scale


def create_pixels() -> bytearray:
    pixels = bytearray(WIDTH * HEIGHT * 3)
    ellipses = [(350, 108), (308, 141), (266, 176), (224, 212), (182, 249)]
    angle = -0.22
    cosine, sine = math.cos(angle), math.sin(angle)

    for y in range(HEIGHT):
        for x in range(WIDTH):
            dx = (x - 930) / 710
            dy = (y - 302) / 430
            haze = math.exp(-(dx * dx + dy * dy) * 2.0)
            vignette = max(0.0, 1.0 - math.hypot((x - WIDTH / 2) / 830, (y - HEIGHT / 2) / 500))
            grain = (((x * 73856093) ^ (y * 19349663) ^ 31) & 255) / 255 - 0.5
            base = (
                8 + 18 * haze + 3 * vignette + grain * 2.0,
                10 + 23 * haze + 3 * vignette + grain * 2.0,
                10 + 20 * haze + 2 * vignette + grain * 2.0,
            )
            index = (y * WIDTH + x) * 3
            pixels[index : index + 3] = bytes(max(0, min(255, int(channel))) for channel in base)

            if x < 560:
                continue
            local_x = x - 940
            local_y = y - 308
            rotated_x = local_x * cosine - local_y * sine
            rotated_y = local_x * sine + local_y * cosine
            for radius_x, radius_y in ellipses:
                distance = abs(math.hypot(rotated_x / radius_x, rotated_y / radius_y) - 1.0)
                if distance < 0.0055:
                    blend(pixels, x, y, (151, 164, 145), (0.0055 - distance) * 38)

            curve = 426 - 0.00042 * (x - 760) ** 2 + 18 * math.sin((x - 560) * 0.009)
            distance_to_curve = abs(y - curve)
            if distance_to_curve < 1.25:
                blend(pixels, x, y, (183, 180, 141), (1.25 - distance_to_curve) * 0.22)

    draw_word(pixels, "ASTERON", 78, 76, 3)
    for tick_x in range(78, 456, 32):
        for tick_y in range(548, 551):
            blend(pixels, tick_x, tick_y, (128, 136, 127), 0.55)
    return pixels


def png_chunk(name: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", len(payload)) + name + payload + struct.pack(">I", zlib.crc32(name + payload))


def write_png(pixels: bytearray) -> None:
    rows = b"".join(b"\x00" + pixels[y * WIDTH * 3 : (y + 1) * WIDTH * 3] for y in range(HEIGHT))
    header = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0)
    output = b"\x89PNG\r\n\x1a\n"
    output += png_chunk(b"IHDR", header)
    output += png_chunk(b"IDAT", zlib.compress(rows, level=9))
    output += png_chunk(b"IEND", b"")
    OUTPUT.write_bytes(output)
    print(f"Generated {OUTPUT.relative_to(OUTPUT.parents[2])} ({len(output) // 1024} KiB)")


if __name__ == "__main__":
    write_png(create_pixels())
