# Introkind — quick usage guide

**Identity:** Personal concierge. **Approved symbol:** Common ground.
Warm, specific, attentive, and unhurried. Keep the next meaningful conversation
and its briefing first; never imitate a high-pressure sales dashboard.

## Choose the right file

| Context | Use |
| --- | --- |
| Light/paper background | `logos/introkind-lockup-primary.svg` |
| Dark/forest background | `logos/introkind-lockup-inverse.svg` |
| One-ink printing | `*-black.svg` or `*-white.svg` |
| Narrow space/avatar | `introkind-icon-*.svg` or app tile |
| Wordmark only | `introkind-wordmark-*.svg` |
| Browser icon | `favicon/favicon.svg`, ICO fallback |
| Apple home-screen icon | `favicon/apple-touch-icon.png` (180 × 180) |
| Social/link preview | `social/introkind-social-1200x630.png` |

SVGs are the masters and scale without loss. PNGs are provided at 1x/2x/3x.
Primary means forest artwork on a **transparent** background, not a white tile.
Inverse means paper artwork; white is a distinct pure-white monochrome export.

## Size, space, and placement

- Leave at least half the symbol height clear on every side of a logo.
- Prefer the symbol alone below 24 px. Symbol minimum: 16 px for browser favicon
  use; use 24 px or more for prominent identity.
- Horizontal lockup minimum: 24 px total height; wordmark-only minimum: 14 px
  ink height. Always check the actual rendered size.
- Use the supplied favicon at 16 px; its symbol is intentionally enlarged within
  its tile. Do not recreate a favicon by shrinking the standard app tile.
- Preserve proportions, gaps, and the outlined wordmark. Do not rotate, stretch,
  add shadows/gradients, substitute lettering, or place on busy images.
- The logo is not a status icon; do not rely on its colour to convey state.

## Colour and typography

Forest `#173c3a`, evergreen `#176b59`, deep evergreen `#105244`, paper `#f3f5ed`,
card `#fbfcf7`, mint `#dcece1`, lime `#d8e7a2`.

Fraunces 500 is for expressive headings at 24 px and above; DM Sans 400/600
is for body, controls, labels, and navigation. Body minimum 16 px, captions
minimum 12 px. Use 1.6 body line height. Do not use the display face for labels.
The outlined wordmark is an asset, not a text style to reproduce with CSS.

Load `tokens/fonts.css` and `tokens/tokens.css` if integrating later. Scope a
container with `data-introkind-theme="light"` or `"dark"`; this package does not
install styles into the application. Font paths are relative to `fonts.css`.
Tailwind v3 can merge `tokens/tailwind.cjs` into `theme.extend`; v4 projects can
use the CSS variables. SCSS and JSON equivalents are included.

### Accessibility

- Use only audited foreground/background combinations in
  `tokens/contrast-audit.md`. All 26 listed pairs pass their WCAG AA threshold:
  4.5:1 for normal text, 3:1 for controls.
- Forest on paper: **10.95:1**. White on evergreen: **6.39:1**.
  Light-theme muted text `#4d6b64` on paper: **5.30:1**.
- Mint, lime, and gold are accents/fills, not small-text colours. The prototype's
  `#66807b` is not approved for small text; it is a control-border colour only.
- `border` is decorative. Use `control-border` for a meaningful field boundary.
- Focus ring: 3 px using the theme's `focus` token, offset 3 px into the
  surrounding audited background/surface, not directly against an action fill.
- Touch targets: at least 44 × 44 CSS px; Android at least 48 × 48 dp.
- Identify errors and status with text/icons, not colour alone.
- Remove decorative motion under `prefers-reduced-motion`. Keep functional state
  changes understandable without animation.
- When embedding as an image, use `alt="Introkind"`; for a home link, label the
  link “Introkind home”. When adjacent text duplicates the name, use empty alt.
- Exported standalone SVGs carry accessible titles. If inserting several SVGs
  inline in one document, give their title/description IDs unique prefixes.
- Give a social image meaningful alternative text where the host supports it.

## Voice

Be thoughtful, direct, and grounded. Do not imply unverified facts or guaranteed
outcomes. Keep personal replies personal.

- Headline: “Walk in knowing why it matters.”
- Welcome: “Welcome to Introkind. What conversation would you like to start?”
- Empty state: “No conversations yet. Start with a goal that matters to you.”
- Error: “Your briefing couldn't load. Try again; nothing has been sent.”
- Action: “Open your briefing.”

## Rights and handoff

Fonts are distributed under SIL OFL 1.1; preserve `fonts/*-OFL.txt` when sharing.
The symbol was generated with QuiverAI and explicitly selected by the user.
Editable sources and generation provenance remain in the project's `source/`
directory; rejected candidates are not part of this final export package.

No trademark clearance, domain registration, or social-handle availability
has been established. Nothing has been bought or registered. Obtain appropriate
clearance separately before public launch; asset approval is not legal advice.
The visual guide's sample interfaces are illustrations, not app UI changes.
