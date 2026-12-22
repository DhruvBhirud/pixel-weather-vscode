"""Generate media/icon.png (128x128 pixel-art sun over mountains) with only the stdlib."""

import struct
import zlib
from pathlib import Path

N = 32  # art grid; each cell is scaled 4x to 128px
SCALE = 4

SKY_TOP = (40, 70, 150)
SKY_BOT = (130, 180, 235)
SUN = (255, 214, 64)
SUN_EDGE = (190, 140, 30)
CLOUD = (240, 243, 248)
CLOUD_SHADE = (190, 198, 214)
BACK = (120, 132, 160)
FRONT = (78, 88, 110)
SNOW = (238, 242, 250)
HILL = (50, 58, 72)


def build():
    g = [[None] * N for _ in range(N)]
    for y in range(N):
        t = y / (N - 1)
        c = tuple(int(SKY_TOP[i] + (SKY_BOT[i] - SKY_TOP[i]) * t) for i in range(3))
        for x in range(N):
            g[y][x] = c
    for y in range(3, 12):
        for x in range(4, 13):
            edge = y in (3, 11) or x in (4, 12)
            g[y][x] = SUN_EDGE if edge else SUN
    for x0, x1, y in ((17, 26, 7), (15, 29, 8), (15, 29, 9)):
        for x in range(x0, x1):
            g[y][x] = CLOUD_SHADE if y == 9 else CLOUD

    def ridge(peaks, color, snow_rows):
        for x in range(N):
            h = max(max(0, ph - abs(x - px)) for px, ph in peaks)
            top = N - h
            for y in range(top, N):
                g[y][x] = SNOW if y - top < snow_rows and h > snow_rows + 6 else color

    ridge([(8, 17), (20, 20), (30, 15)], BACK, 3)
    ridge([(3, 10), (14, 12), (25, 11)], FRONT, 2)
    for x in range(N):
        for y in range(N - 4 - (1 if x % 7 < 3 else 0), N):
            g[y][x] = HILL
    return g


def png(grid, path):
    rows = []
    for y in range(N * SCALE):
        row = bytearray([0])
        for x in range(N * SCALE):
            row.extend(grid[y // SCALE][x // SCALE])
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(kind, data):
        c = kind + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    size = N * SCALE
    data = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )
    Path(path).write_bytes(data)


if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "media" / "icon.png"
    png(build(), out)
    print(f"wrote {out}")
