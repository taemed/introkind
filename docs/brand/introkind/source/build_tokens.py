"""Build dependency-free Introkind tokens and their WCAG contrast audit."""
import json
import math
import shutil
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
OUT = BASE / "exports"
TOKENS = OUT / "tokens"
PALETTE = {
    "forest": "#173c3a", "evergreen": "#176b59", "evergreen-deep": "#105244",
    "paper": "#f3f5ed", "card": "#fbfcf7", "mint": "#dcece1",
    "lime": "#d8e7a2", "gold": "#b57c36", "ink-soft": "#365957",
    "muted": "#4d6b64", "line": "#d9e3d9", "white": "#ffffff",
}
THEMES = {
    "light": {
        "background": "#f3f5ed", "surface": "#fbfcf7", "text": "#173c3a",
        "text-muted": "#4d6b64", "action": "#176b59", "action-hover": "#105244",
        "on-action": "#ffffff", "accent": "#d8e7a2", "on-accent": "#173c3a",
        "subtle": "#dcece1", "on-subtle": "#365957", "border": "#d9e3d9",
        "control-border": "#66807b", "focus": "#8a571c",
    },
    "dark": {
        "background": "#101b18", "surface": "#192e29", "text": "#edf4e9",
        "text-muted": "#b4c9bf", "action": "#a9d9bf", "action-hover": "#c3e8d2",
        "on-action": "#123c30", "accent": "#d8e7a2", "on-accent": "#173c3a",
        "subtle": "#28473e", "on-subtle": "#e0ede4", "border": "#35574b",
        "control-border": "#82a092", "focus": "#f1ca91",
    },
}
TYPE = {
    "display": {"family": '"Fraunces", Georgia, serif', "weight": 500,
                "size": "clamp(2rem, 4vw, 3.5rem)", "lineHeight": 1.12, "tracking": "-0.035em"},
    "heading": {"family": '"Fraunces", Georgia, serif', "weight": 500,
                "size": "1.5rem", "lineHeight": 1.25, "tracking": "-0.02em"},
    "body": {"family": '"DM Sans", system-ui, sans-serif', "weight": 400,
             "size": "1rem", "lineHeight": 1.6, "tracking": "0"},
    "label": {"family": '"DM Sans", system-ui, sans-serif', "weight": 600,
              "size": "1rem", "lineHeight": 1.4, "tracking": "0"},
    "caption": {"family": '"DM Sans", system-ui, sans-serif', "weight": 400,
                "size": "0.75rem", "lineHeight": 1.5, "tracking": "0"},
}


def linear(v):
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4


def rgb(h):
    return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


def oklch(h):
    r, g, b = map(linear, rgb(h))
    l = (.4122214708*r + .5363325363*g + .0514459929*b) ** (1/3)
    m = (.2119034982*r + .6806995451*g + .1073969566*b) ** (1/3)
    s = (.0883024619*r + .2817188376*g + .6299787005*b) ** (1/3)
    L = .2104542553*l + .793617785*m - .0040720468*s
    a = 1.9779984951*l - 2.428592205*m + .4505937099*s
    b = .0259040371*l + .7827717662*m - .808675766*s
    return [L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360]


def from_oklch(L, C, h):
    a, b = C*math.cos(math.radians(h)), C*math.sin(math.radians(h))
    l = (L + .3963377774*a + .2158037573*b) ** 3
    m = (L - .1055613458*a - .0638541728*b) ** 3
    s = (L - .0894841775*a - 1.291485548*b) ** 3
    vals = [4.0767416621*l - 3.3077115913*m + .2309699292*s,
            -1.2684380046*l + 2.6097574011*m - .3413193965*s,
            -.0041960863*l - .7034186147*m + 1.707614701*s]
    def encode(x):
        v = 12.92*x if x <= .0031308 else 1.055*x**(1/2.4)-.055
        return round(min(1, max(0, v))*255)
    return "#" + "".join(f"{encode(v):02x}" for v in vals)


def luminance(h):
    r, g, b = map(linear, rgb(h))
    return .2126*r + .7152*g + .0722*b


def contrast(a, b):
    x, y = sorted([luminance(a), luminance(b)])
    return (y + .05)/(x + .05)


def css_oklch(h):
    L, C, H = oklch(h)
    return f"oklch({L*100:.3f}% {C:.5f} {H:.3f})"


def main():
    TOKENS.mkdir(parents=True, exist_ok=True)
    hue = oklch(PALETTE["forest"])[2]
    # Even perceptual-lightness steps, restrained green chroma for neutrals.
    neutral = {str(k): from_oklch(L, min(.018, L*.08, (1-L)*.3), hue)
               for k, L in zip([50,100,200,300,400,500,600,700,800,900],
                                [.98,.90,.82,.74,.66,.58,.50,.42,.34,.26])}
    colors = {**PALETTE, **{"neutral-"+k: v for k, v in neutral.items()}}
    token_data = {
        "brand": "Introkind", "direction": "Personal concierge", "mark": "Common ground",
        "colors": {k: {"hex": v, "oklch": css_oklch(v)} for k, v in colors.items()},
        "themes": THEMES, "typography": TYPE,
        "accessibility": {"bodyMinPx": 16, "captionMinPx": 12,
                          "touchTargetMinPx": 44, "androidTouchTargetMinDp": 48,
                          "reducedMotion": "Remove decorative motion; preserve functional state changes."},
    }
    (TOKENS / "tokens.json").write_text(json.dumps(token_data, indent=2) + "\n")
    css = ['/* Introkind: opt-in tokens; does not change application styles. */', ':root {']
    for k, v in colors.items():
        css.extend([f"  --ik-{k}: {v};", f"  --ik-{k}-oklch: {css_oklch(v)};"])
    for kind, spec in TYPE.items():
        for prop, val in spec.items():
            name = {"lineHeight": "line-height"}.get(prop, prop)
            css.append(f"  --ik-type-{kind}-{name}: {val};")
    css += ['  --ik-touch-target: 44px;', '}']
    for theme, vals in THEMES.items():
        css.append(f'[data-introkind-theme="{theme}"] {{')
        css += [f"  --ik-{k}: {v};" for k, v in vals.items()]
        css.append("}")
    css += ['@media (prefers-reduced-motion: reduce) {',
            '  [data-introkind-motion="decorative"] { animation: none !important; transition: none !important; }', '}']
    (TOKENS / "tokens.css").write_text("\n".join(css) + "\n")
    (TOKENS / "_tokens.scss").write_text(
        "// Introkind palette. Semantic light/dark variables are in tokens.css.\n" +
        "\n".join(f"$ik-{k}: {v};" for k, v in colors.items()) + "\n")
    config = {"colors": {"introkind": {**PALETTE, "neutral": neutral}},
              "fontFamily": {"introkindDisplay": ["Fraunces", "Georgia", "serif"],
                             "introkindBody": ["DM Sans", "system-ui", "sans-serif"]}}
    (TOKENS / "tailwind.cjs").write_text(
        "// Tailwind v3: merge into theme.extend. For v4, use tokens.css.\nmodule.exports = " +
        json.dumps(config, indent=2) + ";\n")
    fonts = OUT / "fonts"
    fonts.mkdir(exist_ok=True)
    for f in ["Fraunces-VF.ttf", "DMSans-VF.ttf", "Fraunces-OFL.txt", "DMSans-OFL.txt"]:
        shutil.copyfile(BASE / "source/fonts" / f, fonts / f)
    (TOKENS / "fonts.css").write_text("""/* Load only where needed. Paths are relative to this stylesheet. */
@font-face { font-family: "Fraunces"; src: url("../fonts/Fraunces-VF.ttf") format("truetype"); font-weight: 100 900; font-style: normal; font-display: swap; }
@font-face { font-family: "DM Sans"; src: url("../fonts/DMSans-VF.ttf") format("truetype"); font-weight: 100 1000; font-style: normal; font-display: swap; }
""")
    audit = []
    for theme, vals in THEMES.items():
        pairs = [
            ("text", "background", 4.5), ("text", "surface", 4.5),
            ("text-muted", "background", 4.5), ("text-muted", "surface", 4.5),
            ("action", "surface", 4.5), ("on-action", "action", 4.5),
            ("on-action", "action-hover", 4.5), ("on-accent", "accent", 4.5),
            ("on-subtle", "subtle", 4.5), ("control-border", "surface", 3),
            ("control-border", "background", 3), ("focus", "surface", 3),
            ("focus", "background", 3),
        ]
        for fg, bg, required in pairs:
            ratio = contrast(vals[fg], vals[bg])
            audit.append({"theme": theme, "foreground": fg, "background": bg,
                          "foregroundHex": vals[fg], "backgroundHex": vals[bg],
                          "ratio": round(ratio, 3), "minimum": required, "pass": ratio >= required})
    assert all(p["pass"] for p in audit), [p for p in audit if not p["pass"]]
    (TOKENS / "contrast-audit.json").write_text(json.dumps(audit, indent=2) + "\n")
    lines = ["# Introkind contrast audit", "",
             "WCAG relative luminance computed from sRGB. AA: 4.5:1 normal text; 3:1 non-text controls.",
             "These are allowed semantic pairs, not blanket approval of all palette combinations.", "",
             "| Theme | Foreground | Background | Ratio | Minimum |",
             "| --- | --- | --- | ---: | ---: |"]
    lines += [f'| {p["theme"]} | {p["foreground"]} `{p["foregroundHex"]}` | '
              f'{p["background"]} `{p["backgroundHex"]}` | {p["ratio"]:.2f}:1 | {p["minimum"]}:1 |' for p in audit]
    lines += ["", "Decorative `border`, lime, mint, and gold are not general-purpose text colors.",
              "Use `control-border` for meaningful input boundaries; `border` is decorative only.",
              "Focus rings must be outside the control, separated from its fill by the surrounding surface.",
              "The prototype muted green #66807b is restricted to meaningful control boundaries here; use #4d6b64 for light-theme small text."]
    (TOKENS / "contrast-audit.md").write_text("\n".join(lines) + "\n")
    print(f"Built tokens and passed {len(audit)} contrast checks.")


if __name__ == "__main__":
    main()
