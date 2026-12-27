# AGENTS.md – ha-house-weather-card

Dashboard card for leaving the house: weather now at home plus, per child,
what to wear at their school during school hours; on days without school one
family block. Distributed through HACS as a **Dashboard** (plugin) repository.
Sister project of ha-house-lights-card, ha-house-openings-card and
ha-house-climate-card; same rules.

## Working agreement

- Work on a feature branch. Commit locally, never push. Push, tags on remotes
  and GitHub releases only on explicit request.
- Commit as the agent with the attribution trailers the session provides.
- Release = two commits: the change, then `vX.Y.Z -- <summary>` that bumps
  `VERSION` in `dist/house-weather-card.js` and moves the CHANGELOG entry from
  *Unreleased* to the new version. Annotated tag `vX.Y.Z` locally.
  The release workflow refuses a tag that does not match `VERSION`.
- Semver: feature = minor, fix = patch.
- TDD: every bug gets a regression test that fails on the old code (check it).
- Never claim "tested in Home Assistant" when only the node tests and a
  mocked browser ran.

## Project structure

```
dist/house-weather-card.js  the card (single file, no build step, no deps)
tests/card.test.mjs         node tests (vm + minimal DOM stub)
hacs.json                   HACS metadata (filename, min. HA version)
.github/workflows/          validate.yml (HACS, syntax, tests), release.yml
docs/                       preview.html + render-previews.sh -> README images
README.md, CHANGELOG.md, LICENSE
```

## Card rules

- Whole file in `(function () { … })();`, syntax ≤ ES2019 (no `?.`, `??`,
  logical assignment, `.at()`, `replaceAll`, `replaceChildren`, `#private`,
  regex lookbehind).
- Every `color-mix()` has a plain fallback declaration directly before it;
  no flex/grid `gap`, no `inset`.
- Registration guarded (`customElements.get`, `window.customCards` by type).
- Render errors are caught and shown in the card (`_safeUpdate`).
- DOM built with `createElement`/`createElementNS`; names only via
  `textContent`.
- Forecasts only through `weather/subscribe_forecast` (hourly if the entity
  supports it, else daily); subscribe once per entity/type, unsubscribe on
  disconnect. Never call services.
- Logic works in °C, km/h and mm; display stays in the entity's units.
  Thresholds compare the feels-like temperature (apparent temperature, else
  wind chill).
- Only hours inside the window and not yet over count. Once the window is
  over, the block shows the advice for now (`NOW_HOURS` from the current
  hour), with "now" instead of the hours. The day changes at midnight,
  nothing else. No cache.
- Clock (`show_clock`): the time is not part of the model or the signature; a
  new minute changes only the `.clock` text. Updates run right after the full
  minute (`_schedule`).
- All logic (`model`, `advise`, `sentence`, `hourOf`, `isFreeDay`,
  `wantedForecasts`, …) is DOM-free and exported through the test hook.
- No silent empty card: missing entity, loading and "no forecast" are
  shown as text.
- Editor: load `ha-form` via `loadCardHelpers()` before use; kids are
  expandable groups `kid0…`; it drops empty values and defaults.

## Tests

```sh
ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --test tests/*.mjs
```

Visual check: `docs/preview.html` with mocked `ha-card`/`ha-icon`, light and
dark, section and phone width, clock fixed to a Friday 7:05 (launch entry
`house-weather-preview`, port 8777).
