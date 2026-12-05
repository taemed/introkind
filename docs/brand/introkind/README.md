# Introkind brand assets

The user approved **Personal concierge** and selected the **Common ground**
symbol. The final identity retains that Quiver-generated three-part symbol and
pairs it with an optically spaced, outlined Fraunces wordmark.

## Start here

- `exports/brand-guide.html`: self-contained visual guide; open in a browser.
- `exports/USAGE.md`: concise usage and accessibility rules.
- `exports/introkind-brand-kit.zip`: shareable package of the finished exports.
- `exports/logos/`: transparent SVG marks, wordmarks and horizontal lockups.
- `exports/favicon/`: ready-to-use favicon and icon files.
- `exports/social/`: 1200 × 630 social preview, SVG and PNG.
- `exports/tokens/`: CSS, JSON, SCSS, Tailwind configuration, and contrast audit.
- `exports/fonts/`: open-source variable fonts with their SIL OFL licenses.

## Separation of concerns

`source/` contains original candidates, provenance, approval, font sources, and
build scripts. `review/` preserves the candidate presentation as history.
`exports/` is the final distribution. The final ZIP excludes rejected concepts.
No app pages, sandbox variants, authentication settings, or live metadata were
changed. Installing the identity into the product is separate work.

## Rebuild and verify

Run from the repository root, using Python 3.9+ and ImageMagick 7 (`magick`) with
SVG support. The final build needs only the Python standard library, not a
virtual environment, fontTools, or remotely hosted fonts.

```sh
python3 docs/brand/introkind/source/build_tokens.py
python3 docs/brand/introkind/source/build_assets.py
python3 docs/brand/introkind/source/package_assets.py
python3 docs/brand/introkind/source/validate_assets.py
```

The historical candidate-board script uses fontTools; it is not needed to rebuild
the approved exports. Keep the static source fonts, licenses, and original
Quiver paths intact. Final social and logo SVG text is outlined, so it cannot
substitute fonts on another machine. PNG @1x heights are 64 px for the symbol,
40 px for the wordmark, 56 px for the lockup, and 128 px for the app tile; @2x
and @3x multiply these dimensions.

Name selection and logo approval are not trademark clearance, domain
registration, or handle-availability confirmation. None has been established;
nothing has been purchased or registered.
