#!/usr/bin/env python3
"""Introkind final brand asset build (approved mark: Common ground).

Prerequisites: Python 3.9+ (standard library only) and ImageMagick 7 (`magick`)
with the librsvg SVG delegate. No pip packages, no virtual environment.
Fonts are read from source/fonts (static instances already committed there).
All text in logo, social and overview SVGs is converted to outlines by the
small TrueType reader below, so rendering never depends on installed fonts.

Run from the repository root:
    python3 docs/brand/introkind/source/build_assets.py
"""
import base64, re, struct, subprocess, shutil, json
from pathlib import Path

HERE = Path(__file__).resolve().parent
BR = HERE.parent
FONTS = HERE / "fonts"
OUT = BR / "exports"
MARK_SRC = HERE / "marks/introkind-common-ground-flat.svg"

# Approved primary palette (Personal concierge)
FOREST, EVERGREEN, DEEP, PAPER, CARD, MINT, LIME = "#173c3a", "#176b59", "#105244", "#f3f5ed", "#fbfcf7", "#dcece1", "#d8e7a2"
MUTED, LINE, INV = "#4d6b64", "#d9e3d9", "#f3f5ed"

# ---------------------------------------------------------------- TrueType reader
class Font:
    def __init__(self, path):
        d = self.d = Path(path).read_bytes()
        n = struct.unpack(">H", d[4:6])[0]
        self.t = {d[12+16*i:16+16*i].decode(): struct.unpack(">II", d[20+16*i:28+16*i]) for i in range(n)}
        h = self.t["head"][0]
        self.upm = struct.unpack(">H", d[h+18:h+20])[0]
        locfmt = struct.unpack(">h", d[h+50:h+52])[0]
        ng = struct.unpack(">H", d[self.t["maxp"][0]+4:self.t["maxp"][0]+6])[0]
        nh = struct.unpack(">H", d[self.t["hhea"][0]+34:self.t["hhea"][0]+36])[0]
        o = self.t["hmtx"][0]
        adv = [struct.unpack(">H", d[o+4*i:o+4*i+2])[0] for i in range(nh)]
        self.adv = adv + [adv[-1]] * (ng - nh)
        o = self.t["loca"][0]
        if locfmt == 0: self.loca = [struct.unpack(">H", d[o+2*i:o+2*i+2])[0]*2 for i in range(ng+1)]
        else: self.loca = [struct.unpack(">I", d[o+4*i:o+4*i+4])[0] for i in range(ng+1)]
        os2 = self.t["OS/2"][0]
        self.xh, self.cap = struct.unpack(">hh", d[os2+86:os2+90])
        self.cmap = self._cmap()
        self.cache = {}

    def _cmap(self):
        d, o = self.d, self.t["cmap"][0]
        n = struct.unpack(">H", d[o+2:o+4])[0]; best = None
        for i in range(n):
            pid, eid, off = struct.unpack(">HHI", d[o+4+8*i:o+12+8*i])
            fmt = struct.unpack(">H", d[o+off:o+off+2])[0]
            if pid == 3 and fmt in (4, 12) and (best is None or fmt == 12): best = (fmt, o+off)
        fmt, s = best; m = {}
        if fmt == 12:
            ng = struct.unpack(">I", d[s+12:s+16])[0]
            for i in range(ng):
                a, b, g = struct.unpack(">III", d[s+16+12*i:s+28+12*i])
                for c in range(a, b+1): m[c] = g + c - a
            return m
        segx2 = struct.unpack(">H", d[s+6:s+8])[0]; seg = segx2 // 2
        ends = struct.unpack(f">{seg}H", d[s+14:s+14+segx2]); p = s+16+segx2
        starts = struct.unpack(f">{seg}H", d[p:p+segx2]); deltas = struct.unpack(f">{seg}h", d[p+segx2:p+2*segx2])
        ro = p + 2*segx2
        for i in range(seg):
            r = struct.unpack(">H", d[ro+2*i:ro+2*i+2])[0]
            for c in range(starts[i], ends[i]+1):
                if c == 0xFFFF: continue
                if r == 0: g = (c + deltas[i]) & 0xFFFF
                else:
                    a = ro + 2*i + r + 2*(c - starts[i]); g = struct.unpack(">H", d[a:a+2])[0]
                    if g: g = (g + deltas[i]) & 0xFFFF
                m[c] = g
        return m

    def contours(self, g):
        if g in self.cache: return self.cache[g]
        d = self.d; base = self.t["glyf"][0] + self.loca[g]
        if self.loca[g+1] == self.loca[g]: self.cache[g] = []; return []
        nc = struct.unpack(">h", d[base:base+2])[0]; p = base + 10; res = []
        if nc >= 0:
            ends = struct.unpack(f">{nc}H", d[p:p+2*nc]); p += 2*nc
            il = struct.unpack(">H", d[p:p+2])[0]; p += 2 + il
            npts = ends[-1] + 1 if nc else 0; flags = []
            while len(flags) < npts:
                f = d[p]; p += 1; flags.append(f)
                if f & 8:
                    r = d[p]; p += 1; flags += [f] * r
            def coords(short, same):
                nonlocal p; v, out = 0, []
                for f in flags:
                    if f & short:
                        dv = d[p]; p += 1; v += dv if f & same else -dv
                    elif not f & same:
                        v += struct.unpack(">h", d[p:p+2])[0]; p += 2
                    out.append(v)
                return out
            xs = coords(2, 16); ys = coords(4, 32); s = 0
            for e in ends:
                res.append([(xs[i], ys[i], flags[i] & 1) for i in range(s, e+1)]); s = e + 1
        else:
            more = True
            while more:
                fl, gi = struct.unpack(">HH", d[p:p+4]); p += 4
                if fl & 1: dx, dy = struct.unpack(">hh", d[p:p+4]); p += 4
                else: dx, dy = struct.unpack(">bb", d[p:p+2]); p += 2
                a, b, c, e = 1, 0, 0, 1
                if fl & 8: a = e = struct.unpack(">h", d[p:p+2])[0] / 16384; p += 2
                elif fl & 0x40: a, e = [v/16384 for v in struct.unpack(">hh", d[p:p+4])]; p += 4
                elif fl & 0x80: a, b, c, e = [v/16384 for v in struct.unpack(">hhhh", d[p:p+8])]; p += 8
                for cn in self.contours(gi):
                    res.append([(a*x + c*y + dx, b*x + e*y + dy, on) for x, y, on in cn])
                more = bool(fl & 0x20)
        self.cache[g] = res; return res

    def glyph(self, ch): return self.cmap.get(ord(ch), self.cmap.get(ord("?")))

    def path(self, g, ox, oy, s):
        """SVG path for glyph g, origin (ox, oy) at baseline, scale s, y flipped."""
        def P(x, y): return f"{ox + x*s:.2f} {oy - y*s:.2f}"
        out = []
        for cn in self.contours(g):
            n = len(cn)
            if not n: continue
            st = next((i for i in range(n) if cn[i][2]), None)
            if st is None:
                x0 = (cn[0][0]+cn[1][0])/2; y0 = (cn[0][1]+cn[1][1])/2; pts = cn + [cn[0]]; cur = (x0, y0)
            else:
                pts = cn[st+1:] + cn[:st+1]; cur = cn[st][:2]
            out.append("M" + P(*cur)); ctrl = None
            for x, y, on in pts:
                if on:
                    out.append(("Q" + P(*ctrl) + " " if ctrl else "L") + P(x, y)); ctrl = None
                else:
                    if ctrl:
                        mx, my = (ctrl[0]+x)/2, (ctrl[1]+y)/2
                        out.append("Q" + P(*ctrl) + " " + P(mx, my))
                    ctrl = (x, y)
            if ctrl: out.append("Q" + P(*ctrl) + " " + P(*cur))
            out.append("Z")
        return "".join(out)

    def bbox(self, g):
        pts = [pt for cn in self.contours(g) for pt in cn]
        if not pts: return None
        return min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)

    def width(self, text, size, track=0.0):
        s = size / self.upm
        return sum(self.adv[self.glyph(c)] * s + track*size for c in text) - (track*size if text else 0)

    def text(self, text, size, x, y, fill, track=0.0, anchor="start", extra=""):
        s = size / self.upm; w = self.width(text, size, track)
        if anchor == "middle": x -= w/2
        elif anchor == "end": x -= w
        d = []
        for c in text:
            g = self.glyph(c); d.append(self.path(g, x, y, s)); x += self.adv[g]*s + track*size
        return f'<path fill="{fill}"{extra} d="{"".join(d)}"/>'

    def lines(self, text, size, maxw, track=0.0):
        out, cur = [], ""
        for w in text.split():
            t = (cur + " " + w).strip()
            if cur and self.width(t, size, track) > maxw: out.append(cur); cur = w
            else: cur = t
        return out + [cur]

FR = Font(FONTS / "Fraunces-500-static.ttf")
FRL = Font(FONTS / "Fraunces-300-static.ttf")
DM = Font(FONTS / "DMSans-400-static.ttf")
DMB = Font(FONTS / "DMSans-600-static.ttf")

def para(font, text, size, x, y, maxw, lh, fill, track=0.0):
    return "".join(font.text(l, size, x, y + i*lh, fill, track) for i, l in enumerate(font.lines(text, size, maxw, track)))

# ---------------------------------------------------------------- final wordmark
# Fraunces 500 / opsz 72 / SOFT 50, outlined. Base tracking -0.022em, then
# per-pair optical spacing in em (tightens r-o and k-i joins, opens I-n so the
# capital does not crowd the arch, keeps the round o centred between stems).
WM_TEXT = "Introkind"
WM_TRACK = -0.022
WM_PAIRS = {"In": 0.010, "nt": -0.008, "tr": -0.010, "ro": -0.024, "ok": -0.004,
            "ki": -0.016, "in": 0.002, "nd": -0.004}

def build_wordmark():
    u = FR.upm; x = 0; parts = []
    for i, ch in enumerate(WM_TEXT):
        g = FR.glyph(ch)
        parts.append(FR.path(g, x, 0, 1))
        if i < len(WM_TEXT) - 1:
            x += FR.adv[g] + (WM_TRACK + WM_PAIRS.get(ch + WM_TEXT[i+1], 0)) * u
    # tight ink box from glyph extremes (TrueType places on-curve points at extrema)
    xs, ys, x = [], [], 0
    for i, ch in enumerate(WM_TEXT):
        g = FR.glyph(ch); b = FR.bbox(g)
        xs += [x + b[0], x + b[2]]; ys += [b[1], b[3]]
        if i < len(WM_TEXT) - 1: x += FR.adv[g] + (WM_TRACK + WM_PAIRS.get(ch + WM_TEXT[i+1], 0)) * u
    return "".join(parts), (min(xs), -max(ys), max(xs) - min(xs), max(ys) - min(ys))

WM_D, WM_BOX = build_wordmark()   # box in font units, y-down: (x, y, w, h)

# ---------------------------------------------------------------- mark (Quiver paths, unchanged)
mark_raw = MARK_SRC.read_text()
MARK_PATHS = [m for m in re.findall(r'd="([^"]+)"', mark_raw)]

def mark_bbox():
    """Measure the true ink box of the approved Quiver paths by rasterising at 2048 px."""
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 512 512">' + \
          "".join(f'<path d="{d}"/>' for d in MARK_PATHS) + "</svg>"
    r = subprocess.run(["magick", "-background", "none", "svg:-", "-format", "%@", "info:"],
                       input=svg.encode(), capture_output=True, check=True).stdout.decode()
    w, h, x, y = map(int, re.match(r"(\d+)x(\d+)\+(\d+)\+(\d+)", r).groups())
    k = 512 / 2048
    return x*k, y*k, w*k, h*k

MX, MY, MW, MH = mark_bbox()
# Optical frame: square box centred on the ink box (no scaling or redrawing of paths)
MS = max(MW, MH)
MCX, MCY = MX + MW/2, MY + MH/2

def mark_g(color, x, y, size):
    """Place the mark so its ink square (MS) occupies size px at (x, y)."""
    k = size / MS
    tx, ty = x + size/2 - MCX*k, y + size/2 - MCY*k
    return f'<g fill="{color}" transform="translate({tx:.3f} {ty:.3f}) scale({k:.5f})">' + \
           "".join(f'<path d="{d}"/>' for d in MARK_PATHS) + "</g>"

def wm_g(color, x, y, height):
    """Place wordmark so its ink box top-left is (x, y) with ink height `height`."""
    bx, by, bw, bh = WM_BOX; k = height / bh
    return f'<path fill="{color}" transform="translate({x - bx*k:.3f} {y - by*k:.3f}) scale({k:.6f})" d="{WM_D}"/>', bw * k

# baseline/cap geometry of wordmark (font units -> fraction of ink height)
WM_ASC = -WM_BOX[1]                 # ink top above baseline (ascender of k/d)
WM_BASE_FRAC = WM_ASC / WM_BOX[3]   # where baseline sits within ink height

# ---------------------------------------------------------------- SVG writers
def svg_doc(w, h, title, body, desc=None, slug="logo"):
    tid = f"{slug}-title"
    dd = f'<desc id="{slug}-desc">{desc}</desc>' if desc else ""
    lab = f'aria-labelledby="{tid}{" " + slug + "-desc" if desc else ""}"'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.2f} {h:.2f}" role="img" {lab}>'
            f'<title id="{tid}">{title}</title>{dd}{body}</svg>\n')

VARIANTS = {  # name: (mark/wordmark color, description)
    "primary": (FOREST, "forest ink for light backgrounds"),
    "inverse": (INV, "warm paper for dark forest backgrounds"),
    "black": ("#000000", "single-colour black"),
    "white": ("#ffffff", "single-colour white"),
}

ICON_SIZE = 512
def icon_svg(color, label):
    pad = 0
    return svg_doc(ICON_SIZE, ICON_SIZE, "Introkind", mark_g(color, pad, pad, ICON_SIZE), f"Introkind symbol, {label}", "introkind-icon")

WM_H = 200
def wordmark_svg(color, label):
    p, w = wm_g(color, 0, 0, WM_H)
    return svg_doc(w, WM_H, "Introkind", p, f"Introkind wordmark, {label}", "introkind-wordmark")

# Lockup: mark is 1.18x the wordmark ink height, centred on the x-height band
# optically (baseline-to-ascender midpoint nudged toward x-height). Gap = 0.36 x mark.
def lockup_geom(wm_ink_h):
    mark = wm_ink_h * 1.18
    gap = mark * 0.36
    base = wm_ink_h * WM_BASE_FRAC
    xmid = base - (FR.xh / WM_BOX[3]) * wm_ink_h * 0.5  # centre of x-height band from ink top
    centre = (xmid + wm_ink_h/2) / 2                      # between x-height centre and ink centre
    my = centre - mark/2
    top = min(0, my); bottom = max(wm_ink_h, my + mark)
    return mark, gap, my, top, bottom

def lockup_body(color, x, y, wm_ink_h):
    mark, gap, my, top, bottom = lockup_geom(wm_ink_h)
    p, w = wm_g(color, x + mark + gap, y - top, wm_ink_h)
    return mark_g(color, x, y + my - top, mark) + p, mark + gap + w, bottom - top

def lockup_svg(color, label):
    b, w, h = lockup_body(color, 0, 0, 160)
    return svg_doc(w, h, "Introkind", b, f"Introkind horizontal lockup, {label}", "introkind-lockup")

def app_icon_svg(size=512, rx_frac=0.225, mark_frac=0.60, bg=FOREST, fg=INV, title="Introkind app icon"):
    m = size * mark_frac; o = (size - m) / 2
    body = f'<rect width="{size}" height="{size}" rx="{size*rx_frac:.1f}" fill="{bg}"/>' + mark_g(fg, o, o, m)
    return svg_doc(size, size, title, body, "Paper-coloured Introkind symbol on a forest rounded square", "introkind-app-icon")

def square_tile_svg(size, mark_frac, rx_frac):
    m = size * mark_frac; o = (size - m) / 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">'
            f'<rect width="{size}" height="{size}" rx="{size*rx_frac:.2f}" fill="{FOREST}"/>{mark_g(INV, o, o, m)}</svg>')

# ---------------------------------------------------------------- render helper
def render(svg_text, out, w, h):
    out.parent.mkdir(parents=True, exist_ok=True)
    s = re.sub(r'width="[\d.]+" height="[\d.]+"', f'width="{w}" height="{h}"', svg_text, count=1)
    subprocess.run(["magick", "-background", "none", "svg:-", "-resize", f"{w}x{h}!",
                    "-depth", "8", "-define", "png:exclude-chunks=date,time", str(out)], input=s.encode(), check=True)

def dims(svg_text):
    m = re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg_text); return float(m.group(1)), float(m.group(2))

# ---------------------------------------------------------------- social card
def social_svg():
    W, H = 1200, 630
    b = [f'<rect width="{W}" height="{H}" fill="{PAPER}"/>',
         f'<g fill="none" stroke="{EVERGREEN}" stroke-opacity=".12"><circle cx="942" cy="295" r="250"/><circle cx="942" cy="295" r="320" stroke-opacity=".07"/><circle cx="942" cy="295" r="395" stroke-opacity=".045"/></g>',
         f'<rect x="764" y="117" width="356" height="356" rx="82" fill="{FOREST}"/>',
         mark_g(INV, 834, 187, 216),
         ]
    lb, lw, lh = lockup_body(FOREST, 80, 78, 44); b.append(lb)
    b.append(FR.text("Walk in knowing", 76, 80, 300, FOREST, -0.035))
    b.append(FR.text("why it matters.", 76, 80, 384, EVERGREEN, -0.035))
    b.append(para(DM, "Your personal networking concierge. Who you are meeting, why now, and what is worth asking, prepared before every conversation.", 25, 82, 452, 640, 36, MUTED))
    b.append(f'<rect x="80" y="566" width="12" height="12" rx="6" fill="{LIME}" stroke="{EVERGREEN}" stroke-width="1.5"/>')
    b.append(DMB.text("NEXT CONVERSATION, BRIEFED", 15, 104, 577, EVERGREEN, 0.14))
    return svg_doc(W, H, "Introkind: walk in knowing why it matters", "".join(b),
                   "Social preview card with the Introkind lockup and headline on warm paper", "introkind-social")

# ---------------------------------------------------------------- overview board (fully outlined)
def overview_svg():
    W, H = 1600, 1000
    o = [f'<rect width="{W}" height="{H}" fill="{PAPER}"/>']
    o.append(DMB.text("INTROKIND  /  BRAND ASSET KIT  /  COMMON GROUND", 13, 64, 74, EVERGREEN, 0.16))
    o.append(FR.text("A quieter way to say hello.", 54, 62, 140, FOREST, -0.035))
    # hero lockup card
    o.append(f'<rect x="64" y="180" width="900" height="380" rx="28" fill="{CARD}" stroke="{LINE}"/>')
    lb, lw, lh = lockup_body(FOREST, 0, 0, 96)
    o.append(f'<g transform="translate({64 + (900-lw)/2:.1f} {180 + (380-lh)/2:.1f})">{lb}</g>')
    o.append(DM.text("Primary lockup, forest on paper", 14, 92, 535, MUTED))
    # dark card
    o.append(f'<rect x="992" y="180" width="544" height="380" rx="28" fill="{FOREST}"/>')
    o.append(mark_g(INV, 1192, 236, 144))
    w2b, w2w, w2h = lockup_body(INV, 0, 0, 40)
    o.append(f'<g transform="translate({992 + (544-w2w)/2:.1f} 430)">{w2b}</g>')
    o.append(DM.text("Inverse, paper on forest", 14, 1020, 535, "#c8d8cf"))
    # palette
    pal = [("Forest ink", FOREST, PAPER), ("Evergreen", EVERGREEN, "#ffffff"), ("Deep evergreen", DEEP, "#ffffff"),
           ("Warm paper", PAPER, FOREST), ("Card", CARD, FOREST), ("Mint", MINT, FOREST), ("Lime", LIME, FOREST)]
    x = 64
    for name, c, t in pal:
        o.append(f'<rect x="{x}" y="596" width="196" height="150" rx="18" fill="{c}" stroke="{LINE}"/>')
        o.append(FR.text("Aa", 34, x + 20, 650, t, -0.02))
        o.append(DMB.text(name, 15, x + 20, 712, t))
        o.append(DM.text(c.upper(), 13, x + 20, 732, t, 0.04))
        x += 210
    # small sizes + app icon
    o.append(f'<rect x="64" y="776" width="700" height="168" rx="22" fill="{CARD}" stroke="{LINE}"/>')
    o.append(DMB.text("HOLDS AT SMALL SIZES", 12, 92, 812, EVERGREEN, 0.16))
    x = 92
    for s in (16, 24, 32, 48):
        o.append(mark_g(FOREST, x, 900 - s, s)); o.append(DM.text(f"{s} px", 13, x, 924, MUTED)); x += s + 52
    lb3, lw3, lh3 = lockup_body(FOREST, 0, 0, 22)
    o.append(f'<g transform="translate({x+10} {900 - lh3:.1f})">{lb3}</g>')
    o.append(DM.text("lockup at 22 px", 13, x + 10, 924, MUTED))
    o.append(f'<rect x="792" y="776" width="744" height="168" rx="22" fill="{MINT}"/>')
    o.append(app_icon_svg(112).split(">", 1)[1].replace("</svg>", "").replace('<title id="introkind-app-icon-title">Introkind app icon</title>', "").replace('<desc id="introkind-app-icon-desc">Paper-coloured Introkind symbol on a forest rounded square</desc>', "")
             .join([f'<g transform="translate(820 804)">', "</g>"]))
    o.append(FR.text("Fraunces for voice.", 30, 964, 846, FOREST, -0.03))
    o.append(DM.text("DM Sans for every label, button and paragraph.", 18, 966, 880, MUTED))
    o.append(DM.text("App icon, favicon, social card and guide included.", 14, 966, 912, EVERGREEN))
    return svg_doc(W, H, "Introkind brand asset overview", "".join(o), "Overview of the final Introkind lockups, palette, small sizes and app icon", "introkind-overview")

# ---------------------------------------------------------------- brand guide HTML
def inline(svg_text, cls=""):
    s = svg_text.strip()
    s = re.sub(r' width="[\d.]+" height="[\d.]+"', f' class="{cls}"' if cls else "", s, count=1)
    # A guide repeats the same logo; avoid duplicate title IDs in the HTML.
    title = re.search(r"<title[^>]*>(.*?)</title>", s).group(1)
    s = re.sub(r'\saria-labelledby="[^"]+"', f' aria-label="{title}"', s)
    s = re.sub(r'\sid="[^"]+"', "", s)
    return s

def b64(p): return base64.b64encode(Path(p).read_bytes()).decode()

def guide_html(files):
    ic = {k: inline(icon_svg(c, d), "mk") for k, (c, d) in VARIANTS.items()}
    wm = {k: inline(wordmark_svg(c, d), "wmk") for k, (c, d) in VARIANTS.items()}
    lk = {k: inline(lockup_svg(c, d), "lk") for k, (c, d) in VARIANTS.items()}
    app = inline(app_icon_svg(), "app")
    social = inline(social_svg(), "social")
    def mk(color, px, label=None):
        a = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
        return f'<svg {a} width="{px}" height="{px}" viewBox="0 0 {px} {px}">{mark_g(color, 0, 0, px)}</svg>'
    def lks(color, h, label="Introkind"):
        b, w, hh = lockup_body(color, 0, 0, 100)
        return f'<svg role="img" aria-label="{label}" style="height:{h}px;width:auto" viewBox="0 0 {w:.1f} {hh:.1f}">{b}</svg>'
    swatches = [
        ("Forest ink", FOREST, "Primary text, logo, dark surfaces", "Text on paper 10.95:1", "#f3f5ed"),
        ("Evergreen", EVERGREEN, "Primary actions, links, emphasis", "White text on it; it on card", "#ffffff"),
        ("Deep evergreen", DEEP, "Hover and pressed states", "White text on it", "#ffffff"),
        ("Warm paper", PAPER, "Page background", "Forest text", FOREST),
        ("Card", CARD, "Raised surfaces", "Forest or evergreen text", FOREST),
        ("Mint", MINT, "Selected states, quiet fills", "Forest text; decorative fill", FOREST),
        ("Lime", LIME, "Highlights, tags, accents", "Forest text only", FOREST),
        ("Muted text", MUTED, "Secondary text at small sizes", "Replaces #66807b", "#ffffff"),
    ]
    sw = "".join(f'<li class="sw"><span class="chip" style="background:{c};color:{t}">Aa</span><b>{n}</b><code>{c}</code><span>{u}</span><em>{p}</em></li>' for n, c, u, p, t in swatches)
    token_data = json.loads((OUT / "tokens/tokens.json").read_text())
    ramp = "".join(f'<span style="display:inline-block;padding:12px;min-width:96px"><span style="display:block;height:40px;background:{v["hex"]}"></span><b>{k.replace("neutral-", "")}</b><br><code>{v["hex"]}</code><br><small>{v["oklch"]}</small></span>'
                   for k, v in token_data["colors"].items() if k.startswith("neutral-"))
    palette_values = "".join(f'<li><b>{k}</b>: <code>{v["hex"]}</code> / <code>{v["oklch"]}</code></li>'
                             for k, v in token_data["colors"].items() if not k.startswith("neutral-"))
    css = CSS.replace("__FR5__", b64(FONTS/"Fraunces-500-static.ttf")).replace("__FR3__", b64(FONTS/"Fraunces-300-static.ttf")) \
             .replace("__DM4__", b64(FONTS/"DMSans-400-static.ttf")).replace("__DM6__", b64(FONTS/"DMSans-600-static.ttf"))
    filelist = "".join(f"<li><code>{f}</code></li>" for f in files)
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Introkind brand guide</title><style>{css}</style></head><body>
<a class="skip" href="#color">Skip to guide</a>
<header class="top"><div class="wrap topin">{lks(FOREST, 34)}<nav aria-label="Guide sections"><a href="#color">Colour and type</a><a href="#logo">Logo system</a><a href="#apps">Applications</a><a href="#usage">Usage and voice</a></nav></div></header>
<main>
<section class="hero wrap"><p class="kicker">Brand guide, version 1.0, Common ground</p>
<h1>Prepared, not pushy.</h1>
<p class="lede">Introkind is a personal networking concierge. It helps people walk into a conversation knowing who they are meeting and why it matters, then gets out of the way. The identity should feel like a well-briefed friend: warm, specific, unhurried.</p>
<div class="herogrid"><div class="herocard">{lk['primary']}</div><div class="herocard dark">{ic['inverse']}</div></div></section>

<section id="color" class="wrap sec"><p class="num">01</p><h2>Colour and type</h2>
<p class="sub">Forest ink carries the voice. Evergreen does the work. Paper, mint and lime are rooms to stand in, not things to read.</p>
<ul class="swatches">{sw}</ul>
<details class="files"><summary>Colour values and neutral ramp</summary><p>HEX values are the sRGB fallback; OKLCH values describe the same colours. The neutral ramp uses even perceptual-lightness steps.</p><ul>{palette_values}</ul><div>{ramp}</div></details>
<div class="pairs"><h3>Tested text pairs</h3><p class="note">Reference pairs approved for text. The computed contrast audit ships separately in the tokens package.</p>
<div class="pairrow"><div style="background:{PAPER};color:{FOREST}"><b>Forest on paper</b><span>{FOREST} / {PAPER}</span></div>
<div style="background:{CARD};color:{EVERGREEN}"><b>Evergreen on card</b><span>{EVERGREEN} / {CARD}</span></div>
<div style="background:{EVERGREEN};color:#ffffff"><b>White on evergreen</b><span>#ffffff / {EVERGREEN}</span></div>
<div style="background:{LIME};color:{FOREST}"><b>Forest on lime</b><span>{FOREST} / {LIME}</span></div>
<div style="background:{CARD};color:{MUTED}"><b>Muted on card</b><span>{MUTED} / {CARD}</span></div></div>
<p class="warnline">Do not use the former reference muted <code>#66807b</code> for small text. Use <code>#4d6b64</code>. Mint and lime are fills, never text colours.</p></div>
<div class="dark-variant" style="background:#101b18"><div><p class="kicker light">Dark variant</p><h3>Prepared for the evening.</h3><p>Background #101b18, surface #192e29, text #edf4e9 and secondary text #b4c9bf. Actions use #a9d9bf with #123c30 labels. Lime remains a restrained accent. This is a static illustration, not a working briefing.</p></div>
<div class="dvdemo" style="background:#192e29"><span class="dvchip">Next conversation</span><p class="dvh" style="color:#edf4e9">Priya Raman</p><p class="dvp" style="color:#b4c9bf">Thursday, 10:30. Briefing ready.</p><span class="dvbtn" style="display:inline-flex;align-items:center;background:#a9d9bf;color:#123c30;cursor:default">Open briefing</span></div></div>
<div class="type"><div class="spec"><p class="kicker">Display, Fraunces 500</p><p class="fr">Who you are meeting, and why now.</p><p class="meta">Headlines, names, the wordmark. 24 px and up. Tracking -0.02 to -0.04em. Never for buttons, labels or navigation.</p></div>
<div class="spec"><p class="kicker">Interface and body, DM Sans</p><p class="dm">Body text is set at 16 px or larger with 1.6 line height. Captions sit at 12 px minimum. Labels use 600 weight; uppercase only for short eyebrows with 0.14em tracking.</p><p class="meta">Body 16-18 px. Captions 12-14 px. Buttons 16 px, 600.</p></div></div>
<div class="scale"><span style="font:500 48px/1 var(--fr);letter-spacing:-.035em">Display 48</span><span style="font:500 32px/1.1 var(--fr);letter-spacing:-.03em">Heading 32</span><span style="font:500 24px/1.2 var(--fr)">Heading 24</span><span style="font:400 18px var(--dm)">Body large 18</span><span style="font:400 16px var(--dm)">Body 16</span><span style="font:400 12px var(--dm);color:{MUTED}">Caption 12</span></div>
</section>

<section id="logo" class="wrap sec"><p class="num">02</p><h2>Logo system</h2>
<p class="sub">Two people holding a shared note. The Common ground symbol is the approved QuiverAI vector, optically framed and never redrawn. The wordmark is Fraunces 500, hand-spaced and outlined.</p>
<div class="logogrid">
<figure class="lg"><div class="stage">{lk['primary']}</div><figcaption>Horizontal lockup, primary</figcaption></figure>
<figure class="lg"><div class="stage">{wm['primary']}</div><figcaption>Wordmark only</figcaption></figure>
<figure class="lg"><div class="stage">{ic['primary']}</div><figcaption>Symbol only</figcaption></figure>
<figure class="lg dk"><div class="stage">{lk['inverse']}</div><figcaption>Inverse, paper on forest</figcaption></figure>
<figure class="lg"><div class="stage">{lk['black']}</div><figcaption>Mono black</figcaption></figure>
<figure class="lg blk"><div class="stage">{lk['white']}</div><figcaption>Mono white</figcaption></figure>
</div>
<div class="logorow"><div class="clear"><h3>Clear space and minimum size</h3><div class="cs">{lks(FOREST, 64)}</div><p>Keep clear space equal to half the symbol height on every side. Minimum sizes: lockup 24 px tall on screen, symbol 16 px for favicon use (24 px preferred elsewhere), wordmark 14 px tall. Below 24 px, use the symbol alone.</p></div>
<div class="small"><h3>At real size</h3><div class="sizes">{''.join(f'<span>{mk(FOREST, s)}<i>{s}</i></span>' for s in (16, 20, 24, 32, 48))}</div><div class="sizes dk">{''.join(f'<span>{mk(INV, s)}<i>{s}</i></span>' for s in (16, 24, 32))}</div><div class="sizes">{lks(FOREST, 20)}<i>lockup 20</i></div></div>
<div class="appwrap"><h3>App icon</h3><div class="apps">{app}<span class="appsm">{app}</span><span class="appxs">{app}</span></div><p>Paper symbol at 60 percent on a forest rounded square. Favicon and touch icons are exported from the same source.</p></div></div>
<div class="donts"><h3>Please do not</h3><ul>
<li><div class="dn">{mk(FOREST, 56)}</div><span style="display:none"></span><p>Stretch, rotate or redraw the symbol.</p></li>
<li><div class="dn" style="background:{LIME}">{mk("#e46a3a", 56)}</div><p>Recolour it outside the palette.</p></li>
<li><div class="dn" style="background:{EVERGREEN}">{mk(FOREST, 56)}</div><p>Place forest on evergreen or other low-contrast grounds.</p></li>
<li><div class="dn dnt">Introkind</div><p>Retype the wordmark in a live font.</p></li></ul></div>
</section>

<section id="apps" class="wrap sec"><p class="num">03</p><h2>Applications</h2>
<p class="sub">Illustrations of the identity in use. These are presentation drawings, not changes to the product.</p>
<div class="appsgrid">
<figure class="ill wide"><div class="mock hdr"><div class="hl">{lks(INV, 26, "Introkind")}</div><div class="hn"><span class="on">Today</span><span>People</span><span>Briefings</span></div><div class="hu">MA</div></div>
<div class="mock body"><p class="kicker">Thursday, 4 June</p><p class="h">Good morning, Maya.</p><p class="b">One conversation today. Everything you need is ready.</p></div><figcaption>Concierge header</figcaption></figure>
<figure class="ill"><div class="mock nc"><p class="lab"><i></i>Your next conversation</p><p class="nm">Priya Raman</p><p class="rl">Head of Climate Risk, Northmere Bank</p><p class="why">She moved from credit to climate risk in March. You both spoke at Lisbon Fintech Week, two years apart.</p><p class="tm">Thursday, 10:30, 25 minutes <span>Video</span></p><div class="btns"><button type="button" class="pb">Open briefing</button><button type="button" class="sb">Reschedule</button></div></div><figcaption>Next conversation card</figcaption></figure>
<figure class="ill"><div class="mock br"><div class="brh"><b>Briefing</b><span>Ready, 6 of 7 checked</span></div><div class="bar"><span></span></div><ol><li><b>Why now</b>Her team is hiring two analysts this quarter.<small>Source: Northmere careers page, 2 June</small></li><li><b>Shared ground</b>You both studied in Utrecht, three years apart.<small>Source: your notes</small></li><li><b>Worth asking</b>What changed her mind about transition risk models?<small>Suggested, not scripted</small></li></ol></div><figcaption>Briefing panel</figcaption></figure>
<figure class="ill"><div class="mock tab"><div class="tb"><span class="tabx">{mk(FOREST, 16)}<b>Introkind, Today</b></span><span class="tabx off">Calendar</span></div><div class="tbody"><div class="phone">{app}<span>Introkind</span></div></div></div><figcaption>Favicon and home screen</figcaption></figure>
<figure class="ill wide"><div class="mock soc">{social}</div><figcaption>Social preview, 1200 by 630</figcaption></figure>
</div></section>

<section id="usage" class="wrap sec"><p class="num">04</p><h2>Usage, accessibility and voice</h2>
<div class="usage">
<div class="ucard"><h3>Accessibility floor</h3><ul><li>Body text 16 px minimum; captions 12 px minimum.</li><li>Touch targets at least 44 by 44 px.</li><li>Small text uses forest, evergreen or <code>#4d6b64</code> only.</li><li>Fraunces is for display, never for UI labels or buttons.</li><li>Focus rings: 3 px, offset 3 px, clearly visible on every surface.</li><li>Decorative motion is absent or honours reduced motion.</li><li>Logo SVGs carry a title and role for screen readers.</li></ul></div>
<div class="ucard"><h3>Voice</h3><dl><dt>Say</dt><dd>"You have one conversation today. Here is why it matters."</dd><dt>Not</dt><dd>"Crush your networking goals and close more deals."</dd><dt>Say</dt><dd>"Worth asking: what changed her mind?"</dd><dt>Not</dt><dd>"Use this proven opener to build rapport."</dd></dl><p>Specific, calm, second person. Suggest; do not script. No urgency, no pressure, no exclamation marks.</p></div>
<div class="ucard"><h3>Rights and status</h3><p>Introkind is the selected product name. Preliminary name screening is not trademark clearance, domain registration, or confirmation of social-handle availability. None has been established, and nothing has been purchased or registered.</p><p>The symbol is a QuiverAI-generated vector (Arrow), recorded in source/candidate-provenance.json.</p></div>
<div class="ucard"><h3>Fonts and credits</h3><p><b>Fraunces</b> by Undercase Type (Phaedra Charles, Flavia Zimbardi). <b>DM Sans</b> by Colophon Foundry, Jonny Pinhorn and Indian Type Foundry. Both are licensed under the SIL Open Font License 1.1; full license texts are in source/fonts. Fonts are embedded in this guide for display only.</p></div>
</div>
<details class="files"><summary>Files in this kit</summary><ul>{filelist}</ul></details>
</section></main>
<footer class="wrap foot">{mk(FOREST, 24)}<span>Introkind brand guide. Regenerate with <code>python3 docs/brand/introkind/source/build_assets.py</code>.</span></footer>
</body></html>"""

CSS = """
@font-face{font-family:"Fraunces";font-weight:500;src:url(data:font/ttf;base64,__FR5__) format("truetype")}
@font-face{font-family:"Fraunces";font-weight:300;src:url(data:font/ttf;base64,__FR3__) format("truetype")}
@font-face{font-family:"DM Sans";font-weight:400;src:url(data:font/ttf;base64,__DM4__) format("truetype")}
@font-face{font-family:"DM Sans";font-weight:600;src:url(data:font/ttf;base64,__DM6__) format("truetype")}
:root{--fr:"Fraunces",Georgia,serif;--dm:"DM Sans",system-ui,sans-serif;--forest:#173c3a;--ever:#176b59;--deep:#105244;--paper:#f3f5ed;--card:#fbfcf7;--mint:#dcece1;--lime:#d8e7a2;--muted:#4d6b64;--line:#d9e3d9}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--forest);font:400 16px/1.55 var(--dm);min-height:100dvh}
code{font:600 .9em var(--dm);background:#e8efe2;border-radius:5px;padding:1px 6px}
a{color:var(--ever)}
:focus-visible{outline:3px solid #b57c36;outline-offset:3px}
.skip{position:absolute;left:-999px}.skip:focus{left:16px;top:12px;background:var(--card);padding:10px 14px;z-index:9}
.wrap{max-width:1240px;margin:0 auto;padding:0 clamp(20px,4vw,48px)}
.top{position:sticky;top:0;background:rgba(243,245,237,.94);border-bottom:1px solid var(--line);z-index:5}
.topin{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:72px;flex-wrap:wrap}
.top nav{display:flex;gap:4px;flex-wrap:wrap}.top nav a{min-height:44px;display:inline-flex;align-items:center;padding:0 14px;border-radius:10px;color:var(--forest);text-decoration:none;font-weight:600;font-size:15px}.top nav a:hover{background:var(--mint)}
.kicker{font:600 12px var(--dm);letter-spacing:.14em;text-transform:uppercase;color:var(--ever);margin:0 0 12px}.kicker.light{color:var(--lime)}
.hero{padding-top:72px;padding-bottom:40px}
h1{font:500 clamp(48px,8vw,104px)/.98 var(--fr);letter-spacing:-.045em;margin:0 0 22px}
.lede{font:400 clamp(18px,2vw,22px)/1.5 var(--dm);max-width:720px;color:#2d4f4b;margin:0}
.herogrid{display:grid;grid-template-columns:1.7fr 1fr;gap:20px;margin-top:48px}
.herocard{background:var(--card);border:1px solid var(--line);border-radius:28px;min-height:300px;display:grid;place-items:center;padding:48px}
.herocard .lk{width:min(100%,560px);height:auto}.herocard.dark{background:var(--forest);border:0}.herocard.dark .mk{width:150px;height:150px}
.sec{padding-top:96px;padding-bottom:24px;border-top:1px solid var(--line);margin-top:56px;position:relative}
.num{font:300 20px var(--fr);color:var(--ever);margin:0}
h2{font:500 clamp(36px,5vw,60px)/1.02 var(--fr);letter-spacing:-.04em;margin:6px 0 14px}
h3{font:500 24px/1.2 var(--fr);letter-spacing:-.02em;margin:0 0 12px}
.sub{max-width:700px;font-size:18px;color:#2d4f4b;margin:0 0 40px}
.swatches{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.sw{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:12px 12px 16px;display:flex;flex-direction:column;gap:4px;font-size:14px}
.sw .chip{height:110px;border-radius:12px;display:flex;align-items:flex-end;padding:12px 14px;font:500 32px var(--fr);margin-bottom:8px;border:1px solid rgba(23,60,58,.08)}
.sw b{font-size:16px}.sw code{align-self:flex-start}.sw span:not(.chip){color:var(--muted)}.sw em{font-style:normal;font-size:13px;color:var(--ever)}
.pairs{margin-top:44px}.note{color:var(--muted);margin:0 0 16px}
.pairrow{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}.pairrow div{border-radius:16px;padding:22px 18px;border:1px solid var(--line);display:flex;flex-direction:column;gap:6px}.pairrow b{font:500 20px/1.2 var(--fr)}.pairrow span{font-size:13px}
.warnline{margin:16px 0 0;padding:14px 18px;background:#f4ecdc;border-radius:12px;color:#5e4320}
.dark-variant{margin-top:44px;background:var(--forest);color:var(--paper);border-radius:28px;padding:clamp(28px,4vw,52px);display:grid;grid-template-columns:1.2fr 1fr;gap:36px;align-items:center}
.dark-variant h3{color:var(--paper);font-size:34px}.dark-variant p{color:#d3e1d8;margin:0;max-width:520px}
.dvdemo{background:#21504c;border-radius:20px;padding:26px}.dvchip{display:inline-block;background:var(--lime);color:var(--forest);font-weight:600;font-size:13px;border-radius:30px;padding:4px 12px}
.dvdemo .dvh{font:500 34px/1.1 var(--fr);color:var(--paper);margin:14px 0 4px;letter-spacing:-.03em}.dvdemo .dvp{color:#d3e1d8}
.dvbtn{margin-top:18px;min-height:44px;padding:0 20px;border-radius:10px;border:0;background:var(--mint);color:var(--forest);font:600 15px var(--dm);cursor:pointer}
.type{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:44px}.spec{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:32px}
.spec .fr{font:500 clamp(34px,4vw,52px)/1.04 var(--fr);letter-spacing:-.035em;margin:0 0 18px}.spec .dm{font-size:18px;margin:0 0 18px}.spec .meta{color:var(--muted);font-size:14px;margin:0}
.scale{display:flex;flex-wrap:wrap;align-items:baseline;gap:12px 32px;margin-top:20px;padding:24px 4px;border-top:1px solid var(--line)}
.logogrid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.lg{margin:0;background:var(--card);border:1px solid var(--line);border-radius:22px;overflow:hidden}
.lg .stage{height:220px;display:grid;place-items:center;padding:36px;background-image:linear-gradient(rgba(23,60,58,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(23,60,58,.05) 1px,transparent 1px);background-size:24px 24px}
.lg .lk{width:88%;height:auto}.lg .wmk{width:80%;height:auto}.lg .mk{width:120px;height:120px}
.lg.dk .stage{background-color:var(--forest)}.lg.blk .stage{background-color:#1d1f1e}
.lg figcaption{padding:14px 18px;font-size:14px;font-weight:600;border-top:1px solid var(--line)}
.logorow{display:grid;grid-template-columns:1.2fr 1fr .9fr;gap:16px;margin-top:16px}
.logorow>div{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:28px}.logorow p{color:var(--muted);font-size:15px;margin:16px 0 0}
.cs{display:inline-block;padding:32px;outline:1.5px dashed #9daf5e;background:repeating-linear-gradient(45deg,transparent 0 8px,rgba(216,231,162,.35) 8px 9px)}.cs svg{background:var(--card);display:block}
.sizes{display:flex;align-items:flex-end;gap:22px;padding:16px;border-radius:14px;flex-wrap:wrap}.sizes span{display:flex;flex-direction:column;align-items:center;gap:6px}.sizes i{font-style:normal;font-size:12px;color:var(--muted)}
.sizes.dk{background:var(--forest)}.sizes.dk i{color:#c8d8cf}
.apps{display:flex;align-items:flex-end;gap:18px}.apps .app{width:112px;height:112px}.appsm .app{width:60px;height:60px}.appxs .app{width:32px;height:32px}
.donts{margin-top:16px}.donts ul{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.donts li{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:16px}.donts p{margin:12px 0 0;font-size:15px}
.dn{height:110px;border-radius:12px;display:grid;place-items:center;background:#eef3e8;position:relative;overflow:hidden}
.donts li:first-child .dn svg{transform:scaleX(1.5) rotate(-12deg)}.dnt{font:400 30px Georgia,serif;letter-spacing:.08em}
.dn:after{content:"";position:absolute;width:140%;height:2px;background:#b5482c;transform:rotate(-24deg)}
.appsgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.ill{margin:0;background:#e6eee2;border-radius:24px;padding:20px;display:flex;flex-direction:column}.ill.wide{grid-column:span 3}
.ill figcaption{font-size:13px;color:var(--muted);margin-top:14px;font-weight:600;letter-spacing:.04em}
.mock{border-radius:16px;overflow:hidden;box-shadow:0 14px 36px rgba(36,76,64,.08)}
.hdr{background:var(--forest);display:flex;align-items:center;gap:28px;padding:0 24px;min-height:72px;border-radius:16px 16px 0 0}.hn{display:flex;gap:6px;flex:1}.hn span{color:#c8d8cf;padding:10px 14px;border-radius:10px;font-size:15px;min-height:44px;display:flex;align-items:center}.hn .on{background:var(--mint);color:var(--forest);font-weight:600}
.hu{width:44px;height:44px;border-radius:50%;background:var(--lime);color:var(--forest);display:grid;place-items:center;font:500 16px var(--fr)}
.mock.body{background:var(--card);padding:32px 28px;border-radius:0 0 16px 16px;box-shadow:none}.body .h{font:500 40px/1.05 var(--fr);letter-spacing:-.035em;margin:0}.body .b{color:var(--muted);margin:8px 0 0}
.nc,.br{background:var(--card);padding:26px;flex:1}.tab{background:var(--card);flex:1}
.lab{display:flex;align-items:center;gap:8px;font:600 12px var(--dm);letter-spacing:.14em;text-transform:uppercase;color:var(--ever);margin:0}.lab i{width:8px;height:8px;border-radius:50%;background:#9daf5e}
.nm{font:500 34px/1.05 var(--fr);letter-spacing:-.035em;margin:16px 0 4px}.rl{color:var(--muted);font-size:14px;margin:0}.why{font:400 17px/1.5 var(--fr);color:#2d4f4b;margin:16px 0}.tm{font-size:14px;margin:0}.tm span{background:var(--lime);border-radius:20px;padding:2px 10px;font-size:12px;margin-left:6px}
.btns{display:flex;gap:8px;margin-top:18px;flex-wrap:wrap}.pb,.sb{min-height:44px;padding:0 18px;border-radius:10px;font:600 15px var(--dm);cursor:pointer}.pb{background:var(--ever);color:#fff;border:0}.pb:hover{background:var(--deep)}.sb{background:transparent;border:1px solid var(--line);color:var(--forest)}
.br{background:#e8f0e5}.brh{display:flex;justify-content:space-between;align-items:baseline;gap:10px}.brh b{font:500 22px var(--fr)}.brh span{font-size:13px;color:#2f6150}
.bar{height:5px;border-radius:5px;background:#cfdfcf;margin:12px 0 18px}.bar span{display:block;width:86%;height:100%;border-radius:5px;background:var(--ever)}
.br ol{list-style:none;margin:0;padding:0;display:grid;gap:14px}.br li{font-size:15px;line-height:1.45}.br li b{display:block;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--ever)}.br small{display:block;font-size:12px;color:var(--muted);margin-top:2px}
.tb{display:flex;gap:4px;padding:10px 10px 0;background:#dfe7da}.tabx{display:flex;align-items:center;gap:8px;background:var(--card);border-radius:10px 10px 0 0;padding:10px 14px;font-size:13px}.tabx.off{background:transparent;color:var(--muted)}
.tbody{display:grid;place-items:center;padding:30px;background:linear-gradient(160deg,#cfe0d2,#e9efdc)}.phone{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:13px}.phone .app{width:84px;height:84px}
.soc .social{display:block;width:100%;height:auto}
.usage{display:grid;grid-template-columns:1fr 1fr;gap:16px}.ucard{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:30px}.ucard ul{margin:0;padding-left:20px;display:grid;gap:8px}.ucard p{margin:0 0 12px}
dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:0 0 16px}dt{font-weight:600;color:var(--ever)}dt:nth-of-type(even){color:#8a4b2a}dd{margin:0;font:400 18px/1.4 var(--fr)}
.files{margin-top:24px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:0 24px}.files summary{min-height:56px;display:flex;align-items:center;cursor:pointer;font-weight:600}.files ul{columns:2;font-size:13px;padding-bottom:20px}
.foot{display:flex;align-items:center;gap:12px;padding-top:40px;padding-bottom:56px;color:var(--muted);font-size:14px;flex-wrap:wrap}
@media (max-width:900px){.herogrid,.dark-variant,.type,.logorow,.usage,.appsgrid{grid-template-columns:1fr}.ill.wide{grid-column:auto}.swatches,.donts ul{grid-template-columns:1fr 1fr}.pairrow,.logogrid{grid-template-columns:1fr 1fr}.files ul{columns:1}.hn{display:none}}
@media (max-width:560px){.swatches,.pairrow,.logogrid,.donts ul{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
"""

# ---------------------------------------------------------------- build
def main():
    for d in ("logos", "png", "favicon", "social"):
        p = OUT / d
        if p.exists(): shutil.rmtree(p)
        p.mkdir(parents=True)
    files = []
    def write(rel, text):
        p = OUT / rel; p.write_text(text); files.append(rel); return text
    BASE_H = {"icon": 64, "wordmark": 40, "lockup": 56}
    for v, (c, desc) in VARIANTS.items():
        for kind, fn in (("icon", icon_svg), ("wordmark", wordmark_svg), ("lockup", lockup_svg)):
            s = write(f"logos/introkind-{kind}-{v}.svg", fn(c, desc))
            w, h = dims(s)
            for sc in (1, 2, 3):
                hh = BASE_H[kind] * sc; ww = round(w / h * hh)
                rel = f"png/introkind-{kind}-{v}@{sc}x.png"; render(s, OUT / rel, ww, hh); files.append(rel)
    app = write("logos/introkind-app-icon.svg", app_icon_svg())
    for sc in (1, 2, 3):
        rel = f"png/introkind-app-icon@{sc}x.png"; render(app, OUT / rel, 128*sc, 128*sc); files.append(rel)
    # favicons: small sizes get a larger mark for legibility
    fav = app_icon_svg(64, 0.22, 0.74, title="Introkind")
    write("favicon/favicon.svg", fav)
    for s in (16, 32, 48):
        rel = f"favicon/favicon-{s}.png"; render(square_tile_svg(s, 0.78 if s == 16 else 0.74, 0.2), OUT / rel, s, s); files.append(rel)
    subprocess.run(["magick"] + [str(OUT / f"favicon/favicon-{s}.png") for s in (16, 32, 48)] + [str(OUT / "favicon/favicon.ico")], check=True)
    files.append("favicon/favicon.ico")
    render(square_tile_svg(180, 0.60, 0), OUT / "favicon/apple-touch-icon.png", 180, 180); files.append("favicon/apple-touch-icon.png")
    for s in (192, 512):
        render(app_icon_svg(s), OUT / f"favicon/icon-{s}.png", s, s); files.append(f"favicon/icon-{s}.png")
    soc = write("social/introkind-social-1200x630.svg", social_svg())
    render(soc, OUT / "social/introkind-social-1200x630.png", 1200, 630); files.append("social/introkind-social-1200x630.png")
    ov = write("brand-overview.svg", overview_svg())
    render(ov, OUT / "brand-overview.png", 1600, 1000)
    subprocess.run(["magick", str(OUT / "brand-overview.png"), "-strip", "-define", "png:compression-level=9", str(OUT / "brand-overview.png")], check=True)
    files.append("brand-overview.png")
    files.append("brand-guide.html")
    (OUT / "brand-guide.html").write_text(guide_html(sorted(files)))
    print(f"mark ink box (512 grid): x={MX:.1f} y={MY:.1f} w={MW:.1f} h={MH:.1f}")
    print(f"wrote {len(files)} files to {OUT.relative_to(BR.parents[2])}")

if __name__ == "__main__":
    main()
