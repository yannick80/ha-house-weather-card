# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

## 0.6.0 - 2026-12-27

### Added

- `show_clock: true` (also a switch in the editor): the time in the top right
  corner, the next sunrise and sunset from `sun.sun` below it. High and low
  move beside the temperature. 12 or 24 hours as in the Home Assistant
  profile. Default stays off.

### Changed

- The card updates right after every full minute instead of every 60 seconds
  from loading, and at once when it comes back on screen.

## 0.5.0 - 2026-12-08

### Added

- `forecast: daily | none` (also a choice in the editor): instead of the hour
  strip, a narrower row of the next five days with icon, high, low and chance
  of rain, or nothing below the weather now. Default stays `hourly`.

## 0.4.0 - 2026-12-08

### Added

- `show_advice: false` (also a switch in the editor) hides *What should I
  wear today?*: the card then shows only the weather now and the hour strip,
  without school hours in bold, and subscribes only to the home forecast.

## 0.3.0 - 2026-12-08

### Added

- Sunscreen from the UV index: when the forecast has `uv_index`, the
  sunscreen tile shows from UV 3 during the hours (new threshold `uv`), also
  on cool or cloudy days, and not below it. The reason names the strongest
  hour, e.g. "UV 6 at 1 PM". Without a UV index the rule stays sunny, dry and
  25 °C.

## 0.2.0 - 2026-11-28

### Changed

- After school (and after the family window) the block no longer says
  "Over for today" but shows the advice for now: this hour and the next two,
  with "now" next to the place. The hour strip marks these hours. The
  morning's advice is no longer kept in localStorage.

## 0.1.0 - 2026-11-28

### Added

- House weather card (`custom:house-weather-card`): weather now at home with
  feels like, chance of rain, wind, today's high and low, and an hour strip
  for the next 14 hours.
- One block per child for the weather at their school during school hours
  (default 7:00–16:00, per child `from`/`to`): picture tiles for hat, scarf,
  gloves, winter coat or jacket, T-shirt, umbrella or rain jacket and
  sunscreen, a sentence in kids' language and the reason for the parents.
- Days without school from your own sensor (`free_day_entity`,
  `free_day_state`) or Saturday and Sunday: one family block from the weather
  at home (default 9:00–19:00).
- Hourly forecasts through `weather/subscribe_forecast`, daily forecast as a
  fallback; wind chill when the forecast has no apparent temperature; °F, mph
  and inches.
- After school the morning's advice stays until midnight, also across a
  reload.
- Adjustable `thresholds`, visual editor with one group per child, English and
  German.
