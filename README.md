# Islamic places atlas — site

Static pages only; no project data lives here. Source of truth: the private repo `alakhba110/islamic-places-atlas` (`site/`, copied here as is).

- `/` — site v0: globe with the pilot journeys, timeline and narrations (`data/` built by `scripts/build_geojson.py`; place and road data: al-Thurayya Gazetteer, CC BY 4.0; MapLibre GL JS and topojson-client served from `quickwin/vendor/` with their licences)
- `/quickwin/` — the earlier quick-win preview
- `/admin/` — lead approval panel; reads the private repo with the lead's own GitHub token and writes only `data/pilot/review/approvals.json`

Live: https://alakhba110.github.io/islamic-places-atlas-site/ (panel: /admin/)
