"""Turn full-size AI images into game-ready pixel art.

Usage:  python3 scripts/art/process.py <source dir> [out dir]

<source dir> holds one subfolder per category (laivat, tapahtumat, ...) with
full-size PNGs named after their id (coaster.png, storm.png). ComfyUI's
counter suffix (coaster_00001_.png) is stripped. Output goes to
public/art/<category>/<id>.png at the category's pixel-grid size, all images
sharing one palette so they look like they came from the same game.

Needs Pillow (pip install pillow).
"""

import sys
from pathlib import Path
import re

from PIL import Image

# Pixel-grid size per category (width, height). The game scales these up
# with `image-rendering: pixelated`.
SIZES = {
    'laivat': (320, 180),
    'tapahtumat': (320, 180),
    'uutiset': (320, 180),
    'aloitus': None,  # per-file below
    'satamat': (320, 180),
    'kapteenit': (96, 96),
}
TITLE_SIZES = {'title-wide': (480, 270), 'title-tall': (270, 480)}
PALETTE_COLORS = 64
OUT_DIR_NAME = {
    'laivat': 'ships',
    'tapahtumat': 'events',
    'uutiset': 'news',
    'aloitus': 'title',
    'satamat': 'ports',
    'kapteenit': 'captains',
}


def asset_id(path: Path) -> str:
    return re.sub(r'_\d+_?$', '', path.stem)


def target_size(category: str, aid: str) -> tuple[int, int]:
    if category == 'aloitus':
        return TITLE_SIZES[aid]
    return SIZES[category]


def fit(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """Crop to the target aspect (centered), then shrink with a box filter."""
    w, h = img.size
    tw, th = size
    if w / h > tw / th:
        nw = round(h * tw / th)
        img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    else:
        nh = round(w * th / tw)
        img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    return img.resize(size, Image.Resampling.BOX)


def main() -> None:
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / 'public' / 'art'

    items = []
    for cat_dir in sorted(p for p in src.iterdir() if p.is_dir() and p.name in OUT_DIR_NAME):
        for f in sorted(cat_dir.glob('*.png')):
            aid = asset_id(f)
            small = fit(Image.open(f).convert('RGB'), target_size(cat_dir.name, aid))
            items.append((cat_dir.name, aid, small))
    if not items:
        sys.exit(f'No images found in {src}')

    # One shared palette from every image side by side.
    sheet = Image.new('RGB', (max(i[2].width for i in items), sum(i[2].height for i in items)))
    y = 0
    for _, _, im in items:
        sheet.paste(im, (0, y))
        y += im.height
    palette = sheet.quantize(PALETTE_COLORS, method=Image.Quantize.MEDIANCUT, kmeans=4)

    for cat, aid, im in items:
        q = im.quantize(palette=palette, dither=Image.Dither.NONE)
        dest = out / OUT_DIR_NAME[cat] / f'{aid}.png'
        dest.parent.mkdir(parents=True, exist_ok=True)
        q.save(dest, optimize=True)
        print(f'{dest}  {q.width}x{q.height}')


if __name__ == '__main__':
    main()
