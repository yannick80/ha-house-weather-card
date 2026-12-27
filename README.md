<p align="center">
  <a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=yannick80&repository=ha-house-weather-card&category=plugin">
    <img alt="Open in the Home Assistant Marketplace" src="https://my.home-assistant.io/badges/marketplace_repository.svg"/>
  </a>
</p>
<p align="center">
  <a href="https://github.com/yannick80/ha-house-weather-card/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/yannick80/ha-house-weather-card?label=release"/></a>
  <a href="https://www.home-assistant.io"><img alt="HA 2024.12+" src="https://img.shields.io/badge/HA-2024.12%2B-blue.svg"/></a>
  <a href="https://github.com/yannick80/ha-house-weather-card/actions/workflows/validate.yml"><img alt="Validate" src="https://img.shields.io/github/actions/workflow/status/yannick80/ha-house-weather-card/validate.yml?branch=main&label=validate"/></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/yannick80/ha-house-weather-card.svg"/></a>
</p>

# House Weather Card

A Home Assistant dashboard card for leaving the house: today's weather at home, and for every child what to wear at **their school, during their school hours**: hat, scarf, gloves, jacket, umbrella. Big picture tiles a child understands without reading, one short sentence in kids' language and a small line with the reason for the parents.

On weekends and holidays the card shows one block for the whole family instead, from the weather at home. It replaces the built-in weather forecast card on a "leaving the house" dashboard.

![The card in light and dark theme: a cold and wet school morning with hat, scarf, gloves, winter coat and umbrella for both children, a spring day with only a jacket, a frosty day without school with one family block, and the weather only with five days and the clock](docs/preview.png)

<!-- ha-marketplace:exclude-start -->
**Contents:**
[What the card shows](#what-the-card-shows) ·
[Before you start](#before-you-start) ·
[Installation](#installation) ·
[Add the card](#add-the-card) ·
[How the advice is made](#how-the-advice-is-made) ·
[Options](#options) ·
[Troubleshooting & FAQ](#troubleshooting--faq) ·
[For developers](#for-developers)
<!-- ha-marketplace:exclude-end -->

## What the card shows

| Part | Shows |
|---|---|
| **Weather now** | Condition, temperature, feels like, chance of rain in the next hour, wind, today's high and low at home |
| **Clock** | With `show_clock: true`: the time in the top right corner, sunrise and sunset below it |
| **Hour strip** | The next 14 hours in 2-hour steps: symbol, temperature, chance of rain. School hours (or the family window) are in bold. |
| **One block per child** | Name, school location and hours, a sentence like *Cold and wet – hat and scarf on, take an umbrella!*, the tiles, and the reason: *Way to school 1° (feels like −2°) · max. 5° · rain 90 % at 10 AM* |
| **No school** | Badge *No school* and one *Family* block from the weather at home, 9 am to 7 pm |

The day changes at midnight. Once school has started, only the rest of the school day counts. After school (or after the family window) the block shows the advice for **now**: this hour and the next two, marked *now* next to the place.

Tap the weather or a child's block to open the forecast of that place.

<details>
<summary>German interface (Deutsch)</summary>

![Die Karte auf Deutsch, helles und dunkles Theme](docs/preview-de.png)

</details>

## Before you start

- [ ] **Home Assistant 2024.12 or newer.**
- [ ] **One weather entity per place**: home and each school. With [Met.no](https://www.home-assistant.io/integrations/met/) or [Open-Meteo](https://www.home-assistant.io/integrations/open_meteo/) add the integration once more for every school, with the school's coordinates. An **hourly** forecast gives the best advice; with only a daily forecast the card uses the day's low and high.
- [ ] **Optional: a sensor for days without school**, such as a holiday calendar, a template sensor or the [Workday](https://www.home-assistant.io/integrations/workday/) integration. Without one, Saturday and Sunday are days without school.

<!-- ha-marketplace:exclude-start -->
## Installation

### Home Assistant 2026.11 and newer (Marketplace)

[![Open Marketplace repository on My Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=yannick80&repository=ha-house-weather-card&category=plugin)

Or go to **Settings** > **Marketplace** > **Add from link**, enter `https://github.com/yannick80/ha-house-weather-card` (type **Dashboard**), install, and reload the browser.

### Home Assistant 2026.10 and older (HACS)

[![Open in HACS on My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=yannick80&repository=ha-house-weather-card&category=plugin)

In HACS, add `https://github.com/yannick80/ha-house-weather-card` as a custom repository of type **Dashboard**, download it, and reload the browser.

### Manual installation

1. Download `house-weather-card.js` from the [latest release](https://github.com/yannick80/ha-house-weather-card/releases/latest) to `config/www/`.
2. Under **Settings** > **Dashboards** > three dots > **Resources**, add `/local/house-weather-card.js?v=0.5.0` as **JavaScript module**.
3. Reload the browser. Raise the `?v=` number after each update.
<!-- ha-marketplace:exclude-end -->

## Add the card

Search for **House Weather** in the card picker. Pick the weather at home, then open *Add a child* for each child.

```yaml
type: custom:house-weather-card
weather_entity: weather.home
free_day_entity: binary_sensor.no_school
kids:
  - name: Emma
    weather_entity: weather.bensheim
    location: Bensheim
  - name: Noah
    weather_entity: weather.darmstadt
    location: Darmstadt
```

### Weather only

For a second dashboard without the clothing advice:

```yaml
type: custom:house-weather-card
weather_entity: weather.home
show_advice: false
```

On a small wall display, `forecast: daily` replaces the hour strip with a narrower row of the next five days (icon, high, low, chance of rain); `forecast: none` leaves only the weather now:

```yaml
type: custom:house-weather-card
weather_entity: weather.home
show_advice: false
forecast: daily
```

## How the advice is made

The card takes every forecast hour between the start and the end of school (default 7:00 to 16:00) at the school's location and looks at the **lowest feels-like temperature**. Without an apparent temperature in the forecast, the card works it out from temperature and wind (wind chill).

| Tile | When (default) |
|---|---|
| Hat | feels like 8 °C or colder |
| Scarf | feels like 5 °C or colder |
| Gloves | feels like 2 °C or colder |
| Winter coat | feels like 10 °C or colder |
| Jacket | feels like 16 °C or colder (and warmer than 10 °C) |
| T-shirt | warmest hour feels like 20 °C or more, or the whole day is warmer than 16 °C |
| Umbrella | an hour with a 40 % chance of rain or more. Without a probability: 0.2 mm in an hour or 0.5 mm in total, or a rainy condition. |
| Rain jacket | instead of the umbrella when the wind reaches 40 km/h |
| Sunscreen | UV index 3 or more during the hours. Without a UV index in the forecast: sunny, dry and 25 °C or more. |

During school hours, rain after school does not ask for an umbrella; once school is over, the next three hours count. When sunscreen is shown because of the UV index, the reason names the strongest hour, for example *· UV 6 at 1 PM*. Whether the forecast has a UV index depends on the weather integration. All thresholds can be changed under `thresholds` (in °C, %, mm and km/h, also when Home Assistant shows °F or mph).

## Options

| Option | Default | Description |
|---|---|---|
| `weather_entity` | – | **Required.** Weather at home: the top of the card, the family block, and every child without their own weather entity |
| `location` | *Home* / *Zuhause* | Name of the home location |
| `title` | – | Optional title above the card |
| `show_advice` | `true` | `false` shows only the weather now and the hour strip, without *What should I wear today?*, for example on a second dashboard. The children's options are then ignored. |
| `show_clock` | `false` | `true` shows the time in the top right corner with the next sunrise and sunset (from `sun.sun`) below it. High and low move beside the temperature, the home location is not shown. 12 or 24 hours as in your Home Assistant profile. |
| `forecast` | `hourly` | What is shown below the weather now: `hourly` (hour strip), `daily` (the next five days with icon, high, low and chance of rain; without a daily forecast the days are made from the hours) or `none`. With `daily` the today column replaces *↑ high ↓ low* beside the weather now. |
| `kids` | – | List of children, see below. Without children the card always shows the family block. |
| `school_from` / `school_to` | `07:00` / `16:00` | School hours for all children |
| `free_day_entity` | – | Entity that says whether there is school today. Without it: Saturday and Sunday. |
| `free_day_state` | `on` | State (or list of states) of `free_day_entity` that means *no school*. For a Workday sensor use `off`. |
| `family_from` / `family_to` | `09:00` / `19:00` | Hours of the family block |
| `thresholds` | see above | `beanie`, `scarf`, `gloves`, `winter_jacket`, `jacket`, `tshirt`, `sun` (°C, only without UV index), `rain_probability` (%), `rain_amount` (mm), `raincoat_wind` (km/h), `uv` (UV index, default 3) |

Each child:

| Option | Default | Description |
|---|---|---|
| `name` | – | Shown above the block |
| `weather_entity` | `weather_entity` of the card | Weather at the school |
| `location` | name of the weather entity | Place shown next to the name |
| `from` / `to` | `school_from` / `school_to` | Own school hours |

### Example

```yaml
type: custom:house-weather-card
weather_entity: weather.forecast_home
location: Weinheim
free_day_entity: binary_sensor.workday_sensor
free_day_state: "off"
school_to: "15:30"
kids:
  - name: Emma
    weather_entity: weather.bensheim
    location: Bensheim
    to: "13:00"
  - name: Noah
    weather_entity: weather.darmstadt
    location: Darmstadt
thresholds:
  beanie: 10
  rain_probability: 50
```

## Troubleshooting & FAQ

**The block says *Loading forecast …* forever.** The weather entity offers no forecast the card can subscribe to. Check under **Developer tools** > **Actions** with `weather.get_forecasts` and `type: hourly` (or `daily`) that the entity returns a forecast.

**There is never a chance of rain, only amounts.** Some integrations (Met.no, for example) have no precipitation probability. The card then uses the amount per hour and the condition.

**The kids should keep the hat at 9 °C.** Raise `thresholds.beanie`. The thresholds compare the *feels like* temperature.

**The card shows the old version.** Reload with the cache cleared. The browser console shows `house-weather-card x.y.z`.

Issues: [github.com/yannick80/ha-house-weather-card/issues](https://github.com/yannick80/ha-house-weather-card/issues/new/choose). Please include the card version, Home Assistant version, your YAML, and the weather integration.

## For developers

One plain JavaScript file, `dist/house-weather-card.js`, no build step or dependencies. Tests need only Node.js 22: `node --test tests/*.mjs`. Preview images: `sh docs/render-previews.sh` (Google Chrome and Python 3). See [AGENTS.md](AGENTS.md) and [CHANGELOG.md](CHANGELOG.md).

Weather icons from [Material Design Icons](https://pictogrammers.com/library/mdi/); hat, scarf, gloves and jacket are drawn for this card.

## License

[MIT](LICENSE)
