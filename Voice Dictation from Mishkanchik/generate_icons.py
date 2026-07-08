#!/usr/bin/env python3
"""Generate PNG icons for the Voice Dictation extension."""

import struct
import zlib
import math
import os

def create_png(width, height, pixels):
    def chunk(chunk_type, data):
        c = chunk_type + data
        crc = struct.pack('>I', zlib.crc32(c) & 0xffffffff)
        return struct.pack('>I', len(data)) + c + crc

    header = b'\x89PNG\r\n\x1a\n'
    ihdr = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)

    raw = b''
    for y in range(height):
        raw += b'\x00'
        for x in range(width):
            raw += bytes(pixels[y * width + x])

    compressed = zlib.compress(raw, 9)

    png = header
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', compressed)
    png += chunk(b'IEND', b'')
    return png

def draw_icon(size):
    pixels = []
    cx, cy = size / 2, size / 2
    radius = size * 0.42

    for y in range(size):
        for x in range(size):
            dx = x - cx + 0.5
            dy = y - cy + 0.5
            dist = math.sqrt(dx * dx + dy * dy)

            if dist <= radius:
                t = (dx + radius) / (2 * radius)
                r = int(102 + (118 - 102) * t)
                g = int(126 + (75 - 126) * t)
                b = int(234 + (162 - 234) * t)
                alpha = 255

                mic_cx = cx
                mic_top = cy - size * 0.14
                mic_bottom = cy + size * 0.06
                mic_width = size * 0.1

                in_mic_body = (
                    abs(dx) <= mic_width
                    and mic_top <= y <= mic_bottom
                )

                arc_center_y = cy + size * 0.1
                arc_inner = size * 0.12
                arc_outer = size * 0.2
                arc_dist = math.sqrt(dx * dx + (y - arc_center_y) ** 2)
                in_arc = (
                    arc_inner <= arc_dist <= arc_outer
                    and y >= arc_center_y - size * 0.02
                    and abs(dx) <= arc_outer
                )

                stem_width = size * 0.04
                in_stem = (
                    abs(dx) <= stem_width
                    and cy + size * 0.06 <= y <= cy + size * 0.16
                )

                if in_mic_body or in_arc or in_stem:
                    pixels.append((255, 255, 255, 255))
                else:
                    edge = max(0, 1 - (dist - radius + 1.5))
                    pixels.append((r, g, b, int(255 * edge) if dist > radius - 1.5 else 255))
            else:
                pixels.append((0, 0, 0, 0))

    return pixels

def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    icons_dir = os.path.join(script_dir, 'icons')
    os.makedirs(icons_dir, exist_ok=True)

    for size in [16, 48, 128]:
        pixels = draw_icon(size)
        png_data = create_png(size, size, pixels)
        path = os.path.join(icons_dir, f'icon{size}.png')
        with open(path, 'wb') as f:
            f.write(png_data)
        print(f'Created {path}')

if __name__ == '__main__':
    main()
