"""Render the logo SVGs with headless Chrome, then size them for the Expo assets.

From mobile/ (needs Pillow and Chrome; set CHROME to its path if it is elsewhere). The
first two folders are scratch output and can live anywhere outside the repo:
    python scripts/logo/make_logo.py <tmp>/logo-svg
    python scripts/logo/render.py <tmp>/logo-svg <tmp>/logo-png assets
"""

import os
import subprocess
import sys
from pathlib import Path

from PIL import Image

CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")
SVG_DIR = Path(sys.argv[1])
RAW = Path(sys.argv[2])
ASSETS = Path(sys.argv[3])
RAW.mkdir(parents=True, exist_ok=True)


def render(name: str, width: int, height: int) -> Image.Image:
    out = RAW / name.replace(".svg", ".png")
    subprocess.run(
        [
            CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--default-background-color=00000000", f"--window-size={width},{height}",
            f"--screenshot={out}", (SVG_DIR / name).resolve().as_uri(),
        ],
        check=True, capture_output=True,
    )
    return Image.open(out).convert("RGBA")


def fit(image: Image.Image, size: int) -> Image.Image:
    return image if image.size == (size, size) else image.resize((size, size), Image.LANCZOS)


# Same sizes as the Expo template assets they replace.
icon = render("icon.svg", 1024, 1024)
icon.convert("RGB").save(ASSETS / "icon.png", optimize=True)  # iOS needs an opaque icon

logo = render("logo.svg", 1024, 1024)
logo.save(ASSETS / "splash-icon.png", optimize=True)
fit(logo, 48).save(ASSETS / "favicon.png", optimize=True)
logo.save(ASSETS / "logo.png", optimize=True)

fit(render("android-icon-foreground.svg", 1024, 1024), 512).save(ASSETS / "android-icon-foreground.png", optimize=True)
fit(render("android-icon-background.svg", 1024, 1024), 512).save(ASSETS / "android-icon-background.png", optimize=True)
fit(render("android-icon-monochrome.svg", 1024, 1024), 432).save(ASSETS / "android-icon-monochrome.png", optimize=True)

render("logo-wordmark.svg", 1800, 560).save(ASSETS / "logo-wordmark.png", optimize=True)
render("logo-wordmark-dark.svg", 1800, 560).save(ASSETS / "logo-wordmark-dark.png", optimize=True)

# The website favicon (public/images/favicon.svg) is copied from SVG_DIR/favicon.svg; the
# PNG is only a preview.
render("favicon.svg", 64, 64).save(RAW / "favicon-preview.png")

for svg in ("logo.svg", "logo-wordmark.svg", "logo-wordmark-dark.svg"):
    # Copy bytes as-is (make_logo.py writes LF line endings).
    (ASSETS / svg).write_bytes((SVG_DIR / svg).read_bytes())

for path in sorted(ASSETS.glob("*")):
    if path.suffix == ".png":
        print(path.name, Image.open(path).size, path.stat().st_size)
