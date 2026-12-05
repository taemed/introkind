# Introkind contrast audit

WCAG relative luminance computed from sRGB. AA: 4.5:1 normal text; 3:1 non-text controls.
These are allowed semantic pairs, not blanket approval of all palette combinations.

| Theme | Foreground | Background | Ratio | Minimum |
| --- | --- | --- | ---: | ---: |
| light | text `#173c3a` | background `#f3f5ed` | 10.95:1 | 4.5:1 |
| light | text `#173c3a` | surface `#fbfcf7` | 11.68:1 | 4.5:1 |
| light | text-muted `#4d6b64` | background `#f3f5ed` | 5.30:1 | 4.5:1 |
| light | text-muted `#4d6b64` | surface `#fbfcf7` | 5.65:1 | 4.5:1 |
| light | action `#176b59` | surface `#fbfcf7` | 6.20:1 | 4.5:1 |
| light | on-action `#ffffff` | action `#176b59` | 6.39:1 | 4.5:1 |
| light | on-action `#ffffff` | action-hover `#105244` | 9.08:1 | 4.5:1 |
| light | on-accent `#173c3a` | accent `#d8e7a2` | 9.10:1 | 4.5:1 |
| light | on-subtle `#365957` | subtle `#dcece1` | 6.29:1 | 4.5:1 |
| light | control-border `#66807b` | surface `#fbfcf7` | 4.12:1 | 3:1 |
| light | control-border `#66807b` | background `#f3f5ed` | 3.87:1 | 3:1 |
| light | focus `#8a571c` | surface `#fbfcf7` | 5.89:1 | 3:1 |
| light | focus `#8a571c` | background `#f3f5ed` | 5.52:1 | 3:1 |
| dark | text `#edf4e9` | background `#101b18` | 15.70:1 | 4.5:1 |
| dark | text `#edf4e9` | surface `#192e29` | 12.78:1 | 4.5:1 |
| dark | text-muted `#b4c9bf` | background `#101b18` | 10.11:1 | 4.5:1 |
| dark | text-muted `#b4c9bf` | surface `#192e29` | 8.23:1 | 4.5:1 |
| dark | action `#a9d9bf` | surface `#192e29` | 9.13:1 | 4.5:1 |
| dark | on-action `#123c30` | action `#a9d9bf` | 7.79:1 | 4.5:1 |
| dark | on-action `#123c30` | action-hover `#c3e8d2` | 9.21:1 | 4.5:1 |
| dark | on-accent `#173c3a` | accent `#d8e7a2` | 9.10:1 | 4.5:1 |
| dark | on-subtle `#e0ede4` | subtle `#28473e` | 8.44:1 | 4.5:1 |
| dark | control-border `#82a092` | surface `#192e29` | 5.05:1 | 3:1 |
| dark | control-border `#82a092` | background `#101b18` | 6.20:1 | 3:1 |
| dark | focus `#f1ca91` | surface `#192e29` | 9.29:1 | 3:1 |
| dark | focus `#f1ca91` | background `#101b18` | 11.41:1 | 3:1 |

Decorative `border`, lime, mint, and gold are not general-purpose text colors.
Use `control-border` for meaningful input boundaries; `border` is decorative only.
Focus rings must be outside the control, separated from its fill by the surrounding surface.
The prototype muted green #66807b is restricted to meaningful control boundaries here; use #4d6b64 for light-theme small text.
