"""Build Introkind logo-candidate approval board.
Run with a Python that has fontTools:  python3 build_board.py
Outputs: source/marks/*.svg, source/fonts/*-static.ttf, source/wordmark-provisional.svg,
review/logo-candidates.svg, review/logo-candidates.html  (PNG rendered separately via ImageMagick/librsvg).
"""
import base64, io, re, os
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools import subset

ROOT = Path(__file__).resolve().parents[4]
BR = ROOT / "docs/brand/introkind"
SRC, REV, FONTS, MARKS = BR / "source", BR / "review", BR / "source/fonts", BR / "source/marks"
INK = "#173c3a"
CANDS = [
    ("open-door", "Open door", "01",
     "Two seated figures face each other across a narrow gap, one hand reaching out, like a first conversation across a table. "
     "Warm, human and immediately readable at size. Mirrored pairs of people are a familiar motif, and at 24 px the "
     "gesture between them closes up into two soft blobs."),
    ("kindred", "Kindred", "02",
     "A lowercase k built from two people: a tall figure forms the stem, a second leans into its arm, and the leg sweeps out "
     "like a serif. Clever and brand-specific, it echoes the k in Introkind. Five separate parts make it the busiest; the "
     "heads and arm crowd together below 32 px."),
    ("common-ground", "Common ground", "03",
     "Two heavy crescents curl around a tilted rounded card, like two people holding a shared note between them; "
     "the whole reads as a turning, circular seal. Three parts with clear gaps, compact and stamp-like. It holds "
     "up best at 24 px and has the most distinctive outline."),
]
RECOMMENDED = "common-ground"

# ---------- marks: flat fill, transparent, original shapes ----------
MARKS.mkdir(parents=True, exist_ok=True)
inner = {}
for key, *_ in CANDS:
    raw = (SRC / f"originals/introkind-{key}.svg").read_text()
    s = re.sub(r"<defs>.*?</defs>", "", raw, flags=re.S)
    s = re.sub(r'fill="url\([^)]*\)"', f'fill="{INK}"', s)
    s = re.sub(r'fill="#[0-9a-fA-F]{6}"', f'fill="{INK}"', s)
    s = s.replace(' fill="none" viewBox', ' viewBox')
    s = re.sub(r"\n\s*\n", "\n", s)
    (MARKS / f"introkind-{key}-flat.svg").write_text(s)
    body = re.search(r"<svg[^>]*>(.*)</svg>", s, re.S).group(1)
    body = re.sub(r"<!--.*?-->", "", body)
    inner[key] = re.sub(r'\s*fill="#173c3a"', "", body).strip()

def mark(key, x, y, size, color):
    return f'<svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="0 0 512 512"><g fill="{color}">{inner[key]}</g></svg>'

# ---------- fonts: static instances ----------
def inst(vf, out, loc):
    f = TTFont(FONTS / vf)
    st = instantiateVariableFont(f, loc)
    st.save(FONTS / out)
    return FONTS / out
fr500 = inst("Fraunces-VF.ttf", "Fraunces-500-static.ttf", {"wght": 500, "opsz": 72, "SOFT": 50, "WONK": 0})
fr400i = None
dm400 = inst("DMSans-VF.ttf", "DMSans-400-static.ttf", {"wght": 400, "opsz": 14})
dm600 = inst("DMSans-VF.ttf", "DMSans-600-static.ttf", {"wght": 600, "opsz": 14})
fr300 = inst("Fraunces-VF.ttf", "Fraunces-300-static.ttf", {"wght": 300, "opsz": 144, "SOFT": 100, "WONK": 0})

# ---------- outlined wordmark ----------
def outline(text, fontpath, tracking=-0.045):
    f = TTFont(fontpath); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f["head"].unitsPerEm
    hm = f["hmtx"]; x = 0; parts = []
    for ch in text:
        g = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
        parts.append(pen.getCommands())
        x += hm[g][0] + tracking * upm
    x -= tracking * upm
    asc = f["OS/2"].sCapHeight
    return " ".join(parts), x, upm, asc
WM_D, WM_W, UPM, CAP = outline("Introkind", fr500)

def wordmark(x, baseline, size, color):
    s = size / UPM
    return f'<path transform="translate({x} {baseline}) scale({s:.5f})" d="{WM_D}" fill="{color}"/>'
def wm_width(size): return WM_W * size / UPM

(SRC / "wordmark-provisional.svg").write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {-UPM*0.78:.0f} {WM_W:.0f} {UPM:.0f}">'
    f'<!-- Provisional Introkind wordmark: Fraunces 500, opsz 72, SOFT 50, tracking -0.045em, outlined. Not final. -->'
    f'<path d="{WM_D}" fill="{INK}"/></svg>')

# ---------- board svg ----------
W, H = 1680, 1250
P = dict(paper="#f3f5ed", card="#fbfcf7", line="#d9e3d9", ink=INK, soft="#365957", muted="#66807b",
         green="#176b59", mint="#dcece1", lime="#d8e7a2", gold="#b57c36", inv="#e9f1e2")
def esc(t): return t.replace("&", "&amp;")
def wrap(text, chars):
    out, line = [], ""
    for w in text.split():
        if len(line) + len(w) + 1 > chars: out.append(line); line = w
        else: line = (line + " " + w).strip()
    return out + [line]
def tspan_block(x, y, lines, lh): return "".join(f'<tspan x="{x}" y="{y + i*lh}">{esc(l)}</tspan>' for i, l in enumerate(lines))

o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
     '<style>.dm{font-family:"DM Sans";} .fr{font-family:"Fraunces";} .cap{font-family:"DM Sans";font-weight:600;letter-spacing:2.2px;font-size:11px;}</style>',
     f'<rect width="{W}" height="{H}" fill="{P["paper"]}"/>',
     # soft rings in top-right, like the app's side panel
     f'<g fill="none" stroke="#3d7157" stroke-opacity=".10"><circle cx="1560" cy="40" r="170"/><circle cx="1560" cy="40" r="230" stroke-opacity=".06"/><circle cx="1560" cy="40" r="300" stroke-opacity=".04"/></g>']
# header
o.append(f'<circle cx="80" cy="76" r="4" fill="#9daf5e"/><text x="94" y="80" class="cap" fill="{P["green"]}">INTROKIND  ·  LOGO CANDIDATES  ·  ROUND ONE</text>')
o.append(f'<text x="76" y="150" class="fr" font-size="58" font-weight="500" letter-spacing="-2.4" fill="{P["ink"]}">Three ways to say hello.</text>')
o.append(f'<text class="dm" font-size="16" fill="{P["muted"]}">{tspan_block(78, 190, ["Icon alternatives within the approved Personal concierge direction: warm forest greens, Fraunces and DM Sans.", "Each is the supplied QuiverAI vector, flattened to a single #173c3a ink. Choose one to carry into production."], 24)}</text>')
o.append(f'<rect x="1330" y="104" width="274" height="40" rx="20" fill="{P["card"]}" stroke="{P["gold"]}" stroke-opacity=".55"/><circle cx="1354" cy="124" r="4" fill="{P["gold"]}"/><text x="1368" y="129" class="dm" font-size="13" font-weight="600" fill="#7d5525">For review — not approved assets</text>')

cw, cy0, gap, x0 = 496, 250, 34, 76
for i, (key, name, num, desc) in enumerate(CANDS):
    cx = x0 + i * (cw + gap); rec = key == RECOMMENDED
    o.append(f'<rect x="{cx}" y="{cy0}" width="{cw}" height="812" rx="24" fill="{P["card"]}" stroke="{P["green"] if rec else P["line"]}" stroke-width="{2 if rec else 1}"/>')
    # hero tile
    o.append(f'<rect x="{cx+16}" y="{cy0+16}" width="{cw-32}" height="300" rx="16" fill="#eef3e8"/>')
    o.append(f'<g fill="none" stroke="{P["ink"]}" stroke-opacity=".07"><line x1="{cx+cw/2}" y1="{cy0+30}" x2="{cx+cw/2}" y2="{cy0+302}"/><line x1="{cx+30}" y1="{cy0+166}" x2="{cx+cw-30}" y2="{cy0+166}"/></g>')
    o.append(mark(key, cx + cw/2 - 120, cy0 + 46, 240, P["ink"]))
    o.append(f'<text x="{cx+34}" y="{cy0+48}" class="cap" fill="{P["muted"]}">{num}</text>')
    if rec:
        o.append(f'<rect x="{cx+cw-166}" y="{cy0+30}" width="134" height="28" rx="14" fill="{P["green"]}"/><text x="{cx+cw-99}" y="{cy0+49}" text-anchor="middle" class="dm" font-size="12" font-weight="600" fill="#f3f5ed">Recommended</text>')
    # name + desc
    o.append(f'<text x="{cx+32}" y="{cy0+366}" class="fr" font-size="32" font-weight="500" letter-spacing="-1" fill="{P["ink"]}">{name}</text>')
    o.append(f'<text class="dm" font-size="13.5" fill="{P["soft"]}">{tspan_block(cx+32, cy0+396, wrap(desc, 66), 20)}</text>')
    # lockup on card
    ly = cy0 + 512
    o.append(f'<text x="{cx+32}" y="{ly}" class="cap" fill="{P["muted"]}">LOCKUP</text>')
    o.append(f'<line x1="{cx+32}" y1="{ly+14}" x2="{cx+cw-32}" y2="{ly+14}" stroke="{P["line"]}"/>')
    o.append(mark(key, cx + 40, ly + 30, 58, P["ink"]))
    o.append(wordmark(cx + 110, ly + 72, 44, P["ink"]))
    # inverse
    iy = ly + 104
    o.append(f'<rect x="{cx+16}" y="{iy}" width="{cw-32}" height="104" rx="14" fill="{P["ink"]}"/>')
    o.append(mark(key, cx + 40, iy + 24, 56, P["inv"]))
    o.append(wordmark(cx + 110, iy + 66, 42, "#f2f4e8"))
    o.append(f'<text x="{cx+cw-36}" y="{iy+92}" text-anchor="end" class="cap" font-size="9" fill="#a6c0b4">INVERSE · FOREST</text>')
    # small sizes
    sy = iy + 156
    o.append(f'<text x="{cx+32}" y="{sy}" class="cap" fill="{P["muted"]}">ACTUAL SIZE</text>')
    sx = cx + 170
    for sz in (24, 32):
        o.append(mark(key, sx, sy - 22 - (sz-24)/2 , sz, P["ink"]))
        o.append(f'<text x="{sx+sz+8}" y="{sy-4}" class="dm" font-size="11" fill="{P["muted"]}">{sz}px</text>')
        sx += sz + 52
    o.append(f'<rect x="{sx}" y="{sy-30}" width="40" height="40" rx="9" fill="{P["ink"]}"/>')
    o.append(mark(key, sx + 8, sy - 22, 24, P["inv"]))
    o.append(f'<text x="{sx+48}" y="{sy-4}" class="dm" font-size="11" fill="{P["muted"]}">app tile</text>')

# footer
fy = 1110
o.append(f'<line x1="76" y1="{fy-10}" x2="{W-76}" y2="{fy-10}" stroke="{P["line"]}"/>')
o.append(f'<text x="76" y="{fy+22}" class="cap" fill="{P["green"]}">RECOMMENDATION</text>')
o.append(f'<text class="fr" font-size="19" fill="{P["ink"]}">{tspan_block(76, fy+54, ["Common ground. Clearest silhouette at 24 px, three distinct parts with honest", "negative space, and a compact seal no other candidate matches. Open door second."], 26)}</text>')
o.append(f'<text x="880" y="{fy+22}" class="cap" fill="{P["gold"]}">PLEASE NOTE</text>')
o.append(f'<text class="dm" font-size="12.5" fill="{P["muted"]}">{tspan_block(880, fy+48, ["Candidates only — not approved final assets. No trademark, domain or social-handle", "clearance has been established. The Fraunces wordmark is a provisional specimen", "(500 weight, −0.045em, outlined, no manual kerning); production export follows selection."], 19)}</text>')
o.append("</svg>")
board = "\n".join(o)
REV.mkdir(parents=True, exist_ok=True)
(REV / "logo-candidates.svg").write_text(board)

# ---------- HTML ----------
def b64font(path, text):
    f = TTFont(path); opts = subset.Options(); opts.layout_features = ["*"]
    sub = subset.Subsetter(opts); sub.populate(text=text); sub.subset(f)
    bio = io.BytesIO(); f.save(bio); return base64.b64encode(bio.getvalue()).decode()
charset = "".join(chr(c) for c in range(32, 127)) + "—·’“”é"
ff = f"""
@font-face{{font-family:"Fraunces";font-weight:500;src:url(data:font/ttf;base64,{b64font(fr500, charset)}) format("truetype");}}
@font-face{{font-family:"Fraunces";font-weight:300;src:url(data:font/ttf;base64,{b64font(fr300, charset)}) format("truetype");}}
@font-face{{font-family:"DM Sans";font-weight:400;src:url(data:font/ttf;base64,{b64font(dm400, charset)}) format("truetype");}}
@font-face{{font-family:"DM Sans";font-weight:600;src:url(data:font/ttf;base64,{b64font(dm600, charset)}) format("truetype");}}"""
def hmark(key, size, color, label=None):
    a = f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    return f'<svg {a} width="{size}" height="{size}" viewBox="0 0 512 512"><g fill="{color}">{inner[key]}</g></svg>'
def hwm(h, color):
    return f'<svg class="wm" aria-label="Introkind" role="img" height="{h}" viewBox="0 {-UPM*0.78:.0f} {WM_W:.0f} {UPM:.0f}"><path d="{WM_D}" fill="{color}"/></svg>'
cards = ""
for i, (key, name, num, desc) in enumerate(CANDS):
    rec = key == RECOMMENDED
    cards += f"""
<article class="cand{' rec' if rec else ''}" style="--d:{i*90}ms">
  <div class="hero"><span class="num">{num}</span>{'<span class="badge">Recommended</span>' if rec else ''}{hmark(key, 220, INK, name + ' candidate mark')}</div>
  <h2>{name}</h2><p class="desc">{desc}</p>
  <div class="lbl">Lockup</div>
  <div class="lockup">{hmark(key, 56, INK)}{hwm(52, INK)}</div>
  <div class="lockup inv">{hmark(key, 54, P['inv'])}{hwm(50, '#f2f4e8')}<span>Inverse · forest</span></div>
  <div class="lbl">Actual size</div>
  <div class="sizes"><span>{hmark(key, 24, INK)}24px</span><span>{hmark(key, 32, INK)}32px</span><span><i class="tile">{hmark(key, 24, P['inv'])}</i>app tile</span><span>{hmark(key, 16, INK)}16px</span></div>
</article>"""
html = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Introkind — logo candidates, round one</title>
<style>{ff}
:root{{--ink:#173c3a;--soft:#365957;--muted:#66807b;--paper:#f3f5ed;--card:#fbfcf7;--line:#d9e3d9;--green:#176b59;--gold:#b57c36;--mint:#dcece1}}
*{{box-sizing:border-box}} body{{margin:0;background:var(--paper);color:var(--ink);font:400 15px/1.55 "DM Sans",sans-serif;min-height:100dvh;position:relative;overflow-x:hidden}}
body:before{{content:"";position:fixed;width:520px;height:520px;right:-180px;top:-240px;border-radius:50%;border:1px solid rgba(61,113,87,.12);box-shadow:0 0 0 60px rgba(61,113,87,.035),0 0 0 130px rgba(61,113,87,.025);pointer-events:none}}
main{{max-width:1600px;margin:0 auto;padding:64px clamp(20px,4.5vw,76px) 56px}}
.kicker,.lbl,.num{{font:600 11px "DM Sans";letter-spacing:.2em;text-transform:uppercase}}
.kicker{{color:var(--green);display:flex;align-items:center;gap:10px}} .kicker:before{{content:"";width:8px;height:8px;border-radius:50%;background:#9daf5e}}
header{{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;flex-wrap:wrap}}
h1{{font:500 clamp(40px,5vw,64px)/1.02 "Fraunces",Georgia,serif;letter-spacing:-.04em;margin:18px 0 14px}}
.intro{{color:var(--muted);max-width:640px;margin:0}}
.status{{border:1px solid rgba(181,124,54,.5);color:#7d5525;background:var(--card);border-radius:30px;padding:9px 18px;font-weight:600;font-size:13px;display:flex;gap:10px;align-items:center;white-space:nowrap}} .status:before{{content:"";width:8px;height:8px;border-radius:50%;background:var(--gold)}}
.grid{{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:30px;margin-top:44px}}
.cand{{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:16px 16px 26px;box-shadow:0 12px 35px rgba(36,76,64,.055);animation:rise .6s cubic-bezier(.2,.7,.2,1) both;animation-delay:var(--d)}}
.cand.rec{{border:2px solid var(--green)}}
.hero{{position:relative;background:#eef3e8;border-radius:16px;height:300px;display:grid;place-items:center;overflow:hidden}}
.hero:before,.hero:after{{content:"";position:absolute;background:rgba(23,60,58,.07)}} .hero:before{{width:1px;top:14px;bottom:14px;left:50%}} .hero:after{{height:1px;left:14px;right:14px;top:50%}}
.hero svg{{position:relative;z-index:1;transition:transform .5s cubic-bezier(.2,.7,.2,1)}} .cand:hover .hero svg{{transform:scale(1.04)}}
.num{{position:absolute;left:18px;top:16px;color:var(--muted)}}
.badge{{position:absolute;right:16px;top:14px;background:var(--green);color:#f3f5ed;border-radius:20px;padding:5px 13px;font-weight:600;font-size:12px}}
h2{{font:500 32px/1.1 "Fraunces",Georgia,serif;letter-spacing:-.03em;margin:26px 16px 10px}}
.desc{{color:var(--soft);font-size:14px;margin:0 16px 22px;min-height:7.8em}}
.lbl{{color:var(--muted);margin:0 16px;padding-bottom:12px;border-bottom:1px solid var(--line)}}
.lockup{{display:flex;align-items:center;gap:14px;padding:20px 22px}} .wm{{display:block;width:auto}}
.lockup.inv{{background:var(--ink);border-radius:14px;margin-bottom:22px;position:relative}} .lockup.inv span{{position:absolute;right:16px;bottom:9px;font:600 9px "DM Sans";letter-spacing:.2em;text-transform:uppercase;color:#a6c0b4}}
.sizes{{display:flex;align-items:center;gap:22px;flex-wrap:wrap;padding:18px 16px 0;color:var(--muted);font-size:11px}} .sizes span{{display:flex;align-items:center;gap:8px}}
.tile{{width:40px;height:40px;border-radius:9px;background:var(--ink);display:grid;place-items:center}}
.specimen{{margin-top:44px;background:var(--ink);color:#edf4e9;border-radius:24px;padding:clamp(28px,4vw,56px);display:grid;grid-template-columns:1.3fr 1fr;gap:40px;align-items:center}}
.specimen .kicker{{color:#c7db8f}} .specimen .big{{margin:22px 0 14px}} .specimen .big svg{{height:clamp(70px,9vw,128px)}}
.specimen p{{color:#a9c0b5;font-size:13px;margin:0;max-width:520px}}
.alpha{{font:300 clamp(34px,4vw,54px)/1.1 "Fraunces",serif;letter-spacing:-.03em;color:#dcece1}} .alpha small{{display:block;font:400 14px/1.7 "DM Sans";letter-spacing:0;color:#a9c0b5;margin-top:14px}}
footer{{display:grid;grid-template-columns:1.2fr 1fr;gap:48px;border-top:1px solid var(--line);margin-top:44px;padding-top:28px}}
footer .lbl{{border:0;margin:0 0 10px;padding:0;color:var(--green)}} footer .warn .lbl{{color:var(--gold)}}
footer .rec-text{{font:400 21px/1.45 "Fraunces",serif;margin:0}} footer .warn p{{color:var(--muted);font-size:13px;margin:0}}
@keyframes rise{{from{{opacity:0;transform:translateY(14px)}}to{{opacity:1;transform:none}}}}
@media (max-width:1100px){{.grid{{grid-template-columns:1fr 1fr}}}}
@media (max-width:767px){{.grid,.specimen,footer{{grid-template-columns:1fr}} .desc{{min-height:0}} .lockup .wm{{height:40px}}}}
@media (prefers-reduced-motion:reduce){{*{{animation:none!important;transition:none!important}}}}
</style></head><body><main>
<header><div><div class="kicker">Introkind · Logo candidates · Round one</div><h1>Three ways to say hello.</h1>
<p class="intro">Icon alternatives within the approved Personal concierge direction: warm forest greens, Fraunces and DM Sans. Each is the supplied QuiverAI vector, flattened to a single #173c3a ink on a transparent ground. Choose one to carry into production.</p></div>
<div class="status">For review — not approved assets</div></header>
<section class="grid">{cards}</section>
<section class="specimen"><div><div class="kicker">Provisional wordmark specimen</div><div class="big">{hwm(110, '#f2f4e8')}</div>
<p>Fraunces 500 · optical size 72 · SOFT 50 · tracking −0.045em, converted to outlines so it renders identically everywhere. No manual kerning or custom letterforms yet; refinement and final export follow selection.</p></div>
<div class="alpha">Aa Ii Kk<small>Fraunces for voice and names · DM Sans for interface and body. Both SIL Open Font License; files and licenses in source/fonts.</small></div></section>
<footer><div><div class="lbl">Recommendation</div><p class="rec-text">Common ground. It has the clearest silhouette at 24 px: three distinct parts with honest negative space and a compact, badge-like outline that neither of the others matches. Open door is a strong second; Kindred tells the best story but scatters at small sizes.</p></div>
<div class="warn"><div class="lbl">Please note</div><p>These are candidates only — not approved final assets. No trademark, domain or social-handle clearance has been established. Marks are QuiverAI-generated vectors (Arrow); provenance in source/candidate-provenance.json. Production export follows selection.</p></div></footer>
</main></body></html>"""
(REV / "logo-candidates.html").write_text(html)
print("ok", len(html))
