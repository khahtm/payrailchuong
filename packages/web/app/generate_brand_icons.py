"""Rasterize the PayRail mark to PNG/ICO via Pillow primitives (no SVG engine available).
Mirrors app/icon.svg: source node fanning out to three payout nodes, mint on dark."""
from PIL import Image, ImageDraw

MINT = (43, 212, 160)      # #2bd4a0
LIGHT = (234, 242, 237)    # #eaf2ed
TOP = (12, 26, 20)         # #0c1a14
BOT = (6, 16, 11)          # #06100b
SS = 4                     # supersample factor for antialiasing

# logical 32-unit geometry (matches icon.svg)
SRC = (9.5, 16.0)
DEST = [(22.5, 8.5), (22.5, 16.0), (22.5, 23.5)]
EDGE_OP = [0.55, 0.9, 0.55]
STROKE = 2.1
R_SRC, R_DEST = 4.0, 2.7


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size):
    img = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        d.line([(0, y), (size, y)], fill=lerp(TOP, BOT, y / (size - 1)))
    return img


def draw_mark(base, ppu, ox, oy):
    def P(x, y):
        return (ox + x * ppu, oy + y * ppu)
    # edges (per-edge opacity via separate RGBA layers)
    for (dx, dy), op in zip(DEST, EDGE_OP):
        layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).line([P(*SRC), P(dx, dy)],
                                   fill=MINT + (round(255 * op),),
                                   width=round(STROKE * ppu))
        base.alpha_composite(layer)
    d = ImageDraw.Draw(base)

    def disc(cx, cy, r, color):
        rp = r * ppu
        x, y = P(cx, cy)
        d.ellipse([x - rp, y - rp, x + rp, y + rp], fill=color + (255,))
    for dx, dy in DEST:
        disc(dx, dy, R_DEST, LIGHT)
    disc(*SRC, R_SRC, MINT)


def favicon_master(size):
    s = size * SS
    bg = gradient(s).convert("RGBA")
    # rounded-corner mask (transparent outside), radius 7/32 like the svg
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(7 / 32 * s), fill=255)
    bg.putalpha(mask)
    draw_mark(bg, ppu=s / 32, ox=0, oy=0)
    return bg.resize((size, size), Image.LANCZOS)


def apple_icon(size):
    s = size * SS
    bg = gradient(s).convert("RGBA")  # full bleed, iOS masks corners
    ppu = s / 180 * 3.4               # mark ~60% width, centered
    draw_mark(bg, ppu=ppu, ox=s / 2 - 16 * ppu, oy=s / 2 - 16 * ppu)
    return bg.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    apple_icon(180).save("apple-icon.png")
    master = favicon_master(256)
    master.save("icon-512.png")  # extra raster for OG/social if needed
    master.save("favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("wrote apple-icon.png, favicon.ico, icon-512.png")
