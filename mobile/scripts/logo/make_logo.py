"""Generate the lcpgamecol logo SVGs (one master design, several variants).

Concept: a game shelf. Three game cartridges stand on a neon controller that doubles as
the shelf, on the site's dark navy tile (public/images/favicon.svg colours).
"""

import sys
from pathlib import Path

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)

NAVY_TOP = "#2b1f6e"
NAVY = "#171333"
NAVY_DEEP = "#0b0920"
CYAN = "#00f0ff"
CYAN_DARK = "#00a9d6"
MAGENTA = "#ff2bd6"
YELLOW = "#ffd23f"
MINT = "#3dfcb4"

# Controller from the web favicon (64-unit grid), scaled x12 and centred on 1024.
CONTROLLER = (
    "M18 22h28a10 10 0 0 1 10 10v4a8 8 0 0 1-14 5l-3-3H25l-3 3a8 8 0 0 1-14-5v-4"
    "a10 10 0 0 1 10-10z"
)
DPAD = "M19 28h4v4h4v4h-4v4h-4v-4h-4v-4h4z"


def cartridge(x, top, color, label, tilt=0.0, pivot=None):
    """A cartridge 128 wide standing on the shelf (bottom hidden behind the controller)."""
    w, bottom = 128, 560
    h = bottom - top
    notch = 26  # cut top-right corner, like a real cartridge
    body = (
        f"M{x + 16} {top}h{w - 16 - notch}l{notch} {notch}v{h - notch}"
        f"h-{w}v-{h - 16}a16 16 0 0 1 16-16z"
    )
    ridges = "".join(
        f'<rect x="{x + 22}" y="{top + 20 + i * 16}" width="{w - 60}" height="7" rx="3.5" '
        f'fill="{NAVY}" opacity="0.28"/>'
        for i in range(3)
    )
    label_y = top + 80
    label_h = min(110, h - 120)
    transform = f' transform="rotate({tilt} {pivot[0]} {pivot[1]})"' if tilt else ""
    return f"""
    <g{transform}>
      <path d="{body}" fill="{color}"/>
      <path d="{body}" fill="url(#cartShade)"/>
      {ridges}
      <rect x="{x + 16}" y="{label_y}" width="{w - 32}" height="{label_h}" rx="10" fill="#ffffff" opacity="0.92"/>
      <rect x="{x + 28}" y="{label_y + 16}" width="{w - 56}" height="{label_h - 52}" rx="6" fill="{color}" opacity="0.55"/>
      <rect x="{x + 28}" y="{label_y + label_h - 26}" width="{(w - 56) * 0.7:.0f}" height="10" rx="5" fill="{NAVY}" opacity="0.45"/>
      <path d="{body}" fill="none" stroke="{NAVY_DEEP}" stroke-width="10" stroke-linejoin="round" opacity="0.55"/>
    </g>"""


def mark(mono=False, glow=True):
    """Cartridges + controller. mono=True gives a single-colour silhouette with holes."""
    carts = (
        cartridge(292, 318, MAGENTA, "")
        + cartridge(448, 262, YELLOW, "")
        + cartridge(606, 330, MINT, "", tilt=12, pivot=(734, 560))
    )
    controller = f"""
    <g transform="translate(128 256) scale(12)">
      <path d="{CONTROLLER}" fill="url(#controllerFill)" stroke="{NAVY_DEEP}" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M17 24.5h30a8 8 0 0 1 7.6 5.5" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity="0.55"/>
      <path d="{DPAD}" fill="{NAVY}"/>
      <circle cx="42" cy="31" r="3" fill="{MAGENTA}" stroke="{NAVY}" stroke-width="0.8"/>
      <circle cx="48" cy="37" r="3" fill="{YELLOW}" stroke="{NAVY}" stroke-width="0.8"/>
    </g>"""
    if not mono:
        return f'<g filter="url(#neon)">{carts}{controller}</g>' if glow else carts + controller

    # Silhouette: everything white, with the D-pad and buttons cut out.
    silhouette = carts.replace(f'fill="{MAGENTA}"', 'fill="#fff"').replace(f'fill="{YELLOW}"', 'fill="#fff"').replace(
        f'fill="{MINT}"', 'fill="#fff"'
    )
    return f"""
    <mask id="holes">
      <rect width="1024" height="1024" fill="#fff"/>
      <g transform="translate(128 256) scale(12)">
        <path d="{DPAD}" fill="#000"/>
        <circle cx="42" cy="31" r="3" fill="#000"/>
        <circle cx="48" cy="37" r="3" fill="#000"/>
      </g>
      <g>{silhouette.replace('fill="url(#cartShade)"', 'fill="none"')}</g>
    </mask>
    <g mask="url(#holes)">
      {silhouette}
      <g transform="translate(128 256) scale(12)"><path d="{CONTROLLER}" fill="#fff"/></g>
    </g>"""


DEFS = f"""
  <defs>
    <radialGradient id="bg" cx="50%" cy="28%" r="80%">
      <stop offset="0" stop-color="{NAVY_TOP}"/>
      <stop offset="0.55" stop-color="{NAVY}"/>
      <stop offset="1" stop-color="{NAVY_DEEP}"/>
    </radialGradient>
    <radialGradient id="halo" cx="50%" cy="52%" r="42%">
      <stop offset="0" stop-color="{CYAN}" stop-opacity="0.28"/>
      <stop offset="1" stop-color="{CYAN}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="controllerFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7ff8ff"/>
      <stop offset="0.45" stop-color="{CYAN}"/>
      <stop offset="1" stop-color="{CYAN_DARK}"/>
    </linearGradient>
    <linearGradient id="cartShade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0.18"/>
    </linearGradient>
    <linearGradient id="gridFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="{MAGENTA}" stop-opacity="0"/>
      <stop offset="1" stop-color="{MAGENTA}" stop-opacity="0.35"/>
    </linearGradient>
    <filter id="neon" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="18" result="blur"/>
      <feFlood flood-color="{CYAN}" flood-opacity="0.45"/>
      <feComposite in2="blur" operator="in" result="glow"/>
      <feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>"""


def background():
    # Retro perspective floor grid + a few stars.
    lines = []
    horizon = 800
    for i in range(-8, 9):
        lines.append(f'<line x1="{512 + i * 40}" y1="{horizon}" x2="{512 + i * 170}" y2="1024"/>')
    y, gap = horizon, 14
    while y < 1024:
        lines.append(f'<line x1="0" y1="{y:.0f}" x2="1024" y2="{y:.0f}"/>')
        y += gap
        gap *= 1.45
    stars = "".join(
        f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#ffffff" opacity="{o}"/>'
        for cx, cy, r, o in [
            (170, 170, 5, 0.7), (850, 140, 4, 0.6), (900, 330, 3, 0.5), (120, 420, 3, 0.45),
            (760, 250, 2.5, 0.5), (300, 120, 2.5, 0.45), (640, 110, 3, 0.55),
        ]
    )
    return f"""
    <rect width="1024" height="1024" fill="url(#bg)"/>
    <g stroke="url(#gridFade)" stroke-width="3">{''.join(lines)}</g>
    {stars}
    <rect width="1024" height="1024" fill="url(#halo)"/>"""


def svg(body, size=1024):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1024 1024">'
        f"{DEFS}{body}</svg>\n"
    )


def scaled(content, scale):
    offset = 512 * (1 - scale)
    return f'<g transform="translate({offset} {offset}) scale({scale})">{content}</g>'


variants = {
    # iOS / store icon: full bleed and opaque (the OS rounds the corners).
    "icon.svg": svg(background() + mark()),
    # Rounded tile with transparent corners: splash, favicon, README.
    "logo.svg": svg(
        '<clipPath id="tile"><rect width="1024" height="1024" rx="230"/></clipPath>'
        f'<g clip-path="url(#tile)">{background()}{mark()}</g>'
    ),
    # Android adaptive icon layers. Launchers crop the foreground to a circle or squircle
    # of about 66% of the canvas, so the mark is scaled into that safe zone.
    "android-icon-foreground.svg": svg(scaled(mark(), 0.66)),
    "android-icon-background.svg": svg(background()),
    "android-icon-monochrome.svg": svg(scaled(mark(mono=True), 0.66)),
}
for name, content in variants.items():
    (OUT / name).write_text(content, encoding="utf-8", newline="\n")

# Wordmark for the README: tile + name.
# Website favicon: shown at 16-32 px, so no grid, stars or glow, and a bigger mark.
favicon = svg(
    '<clipPath id="tile"><rect width="1024" height="1024" rx="230"/></clipPath>'
    f'<g clip-path="url(#tile)"><rect width="1024" height="1024" fill="url(#bg)"/>'
    f"{scaled(mark(glow=False), 1.16)}</g>",
    size=64,
)
(OUT / "favicon.svg").write_text(favicon, encoding="utf-8", newline="\n")


def wordmark(title: str, tagline: str) -> str:
    """Tile + name. `title`/`tagline` are text colours: dark text for light pages, light
    text for dark ones (the README picks one with prefers-color-scheme)."""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="560" viewBox="0 0 1800 560">
  {DEFS}
  <g transform="translate(40 40) scale(0.4688)">
    <clipPath id="tile"><rect width="1024" height="1024" rx="230"/></clipPath>
    <g clip-path="url(#tile)">{background()}{mark()}</g>
  </g>
  <text x="600" y="300" font-family="'Segoe UI Black','Arial Black','Segoe UI',sans-serif" font-weight="900"
        font-size="168" fill="{title}" letter-spacing="-4">lcp<tspan fill="{MAGENTA}">game</tspan>col</text>
  <text x="608" y="400" font-family="'Segoe UI','Helvetica Neue',Arial,sans-serif" font-weight="600"
        font-size="64" fill="{tagline}" letter-spacing="8">LCP GAME COLLECTION</text>
</svg>
"""


(OUT / "logo-wordmark.svg").write_text(wordmark(NAVY, "#5b5f7a"), encoding="utf-8", newline="\n")
(OUT / "logo-wordmark-dark.svg").write_text(wordmark("#f2f0ff", "#a9a6c8"), encoding="utf-8", newline="\n")
print("\n".join(sorted(p.name for p in OUT.glob("*.svg"))))
