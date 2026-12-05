# Codex, vendored

The Codex design of this tool (`js/ui/codex.js`, `css/ui-codex.css`) uses the real
[Codex](https://doc.wikimedia.org/codex/latest/) design system of the Wikimedia Foundation,
pinned to **version 2.8.0** and copied here unchanged, so the tool keeps working from an
archived copy (`versions/X.Y.Z/`) and from `file://` without a CDN.

| File | From (npm) | Licence |
| --- | --- | --- |
| `codex-design-tokens.css` | `@wikimedia/codex-design-tokens@2.8.0`, `dist/theme-wikimedia-ui.css` | GPL-2.0-or-later |
| `codex.style.css` | `@wikimedia/codex@2.8.0`, `dist/codex.style.css` | GPL-2.0-or-later |
| `../../js/ui/codex-icons.js` | a subset of `@wikimedia/codex-icons@2.8.0`, `dist/codex-icons.json` | MIT |

The licence texts are next to this file. The icon subset is generated with
`python3 tools/codex-icons.py <path to codex-icons.json>`.

To update: `npm pack @wikimedia/codex@X @wikimedia/codex-design-tokens@X @wikimedia/codex-icons@X`,
copy the three files, re-run the icon script, and check the Codex design on screenshots.

Both style sheets are loaded only when the Codex design is active.
