/**
 * House Weather Card – a Home Assistant dashboard card for leaving the house:
 * today's weather at home plus, for every child, what to wear at their school
 * (hat, scarf, gloves, jacket, umbrella), from the hourly forecast of the
 * school's location during school hours. On weekends and holidays one block
 * for the whole family, from the weather at home.
 * https://github.com/yannick80/ha-house-weather-card
 *
 * Plain custom element, no build step and no dependencies. Forecasts come from
 * the weather entities' forecast subscription (weather/subscribe_forecast).
 */

(function () {
"use strict";

const VERSION = "0.5.0";

const DEFAULTS = {
  school_from: "07:00",
  school_to: "16:00",
  family_from: "09:00",
  family_to: "19:00",
  free_day_state: "on",
};

// °C, km/h, mm and % – compared with the "feels like" temperature
const THRESHOLDS = {
  beanie: 8,
  scarf: 5,
  gloves: 2,
  winter_jacket: 10,
  jacket: 16,
  tshirt: 20,
  sun: 25,
  rain_probability: 40,
  rain_amount: 0.5,
  raincoat_wind: 40,
  uv: 3,
};

// Without precipitation data, an hour counts as wet by its condition
const WET = ["rainy", "pouring", "lightning-rainy", "snowy", "snowy-rainy", "hail"];
const SNOW = ["snowy", "snowy-rainy"];
const SUNNY = ["sunny", "partlycloudy"];

const FEATURE_DAILY = 1;
const FEATURE_HOURLY = 2;

const HOUR = 3600000;
const STRIP_SLOTS = 7;
const STRIP_STEP = 2;
const DAY_SLOTS = 5;
const FORECAST_MODES = ["hourly", "daily", "none"];
const MAX_KIDS = 6;
// After the window: advice for this hour and the next ones
const NOW_HOURS = 3;

const COND_ICON = {
  "clear-night": "mdi:weather-night",
  cloudy: "mdi:weather-cloudy",
  exceptional: "mdi:alert-circle-outline",
  fog: "mdi:weather-fog",
  hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy",
  partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring",
  rainy: "mdi:weather-rainy",
  snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy",
  sunny: "mdi:weather-sunny",
  windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};

// MDI has no beanie, scarf, gloves or jacket – own 24×24 paths
const OWN_ICONS = {
  beanie: "M12 2.4a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM4 15a8 8 0 0 1 16 0ZM3.5 16h17a1 1 0 0 1 1 1v2.5a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1V17a1 1 0 0 1 1-1Z",
  scarf: "M5 4h14a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm8 7.5h4.4l1.4 8.5h-4.4ZM14.4 20.8h1v1.7h-1Zm2.2 0h1v1.7h-1Zm2.2 0h1v1.7h-1Z",
  gloves: "M9 2.5a4 4 0 0 1 4 4V9l1.7-1.7a2 2 0 0 1 2.8 2.8L13 14.6V17H5V6.5a4 4 0 0 1 4-4ZM5 18h8v3.5H5Z",
  jacket: "M8.6 3 5 4.8 2 10.5l2 5.5 2-.9V21h12v-5.9l2 .9 2-5.5-3-5.7L15.4 3 12 6.2Zm2.9 5v13h1V8Z",
};

// Tile: icon (own or mdi:), colour class
const TILES = {
  beanie: ["beanie", "cold"],
  scarf: ["scarf", "cold"],
  gloves: ["gloves", "cold"],
  winter_jacket: ["jacket", "cold"],
  jacket: ["jacket", "good"],
  tshirt: ["mdi:tshirt-crew", "good"],
  umbrella: ["mdi:umbrella", "rain"],
  raincoat: ["jacket", "rain"],
  sun: ["mdi:sunglasses", "sun"],
};

const STRINGS = {
  de: {
    kids_today: "Was ziehe ich heute an?",
    family_today: "Was ziehen wir heute an?",
    free: "Schulfrei",
    family: "Familie",
    home: "Zuhause",
    today: "Heute",
    feels: "gefühlt {v}",
    rain_pct: "Regen {v} %",
    rain_mm: "Regen {v}",
    wind: "Wind {v}",
    way: "Schulweg",
    morning: "Morgens",
    now: "Jetzt",
    max: "max.",
    rain_at: "Regen {v} um {h}",
    snow_at: "Schnee {v} um {h}",
    rain_from: "Regen {v} ab {h}",
    snow_from: "Schnee {v} ab {h}",
    uv_at: "UV {v} um {h}",
    dry: "trocken",
    span: "{a}–{b} Uhr",
    loading: "Vorhersage wird geladen …",
    no_forecast: "Keine Vorhersage für diese Zeit.",
    now_where: "jetzt",
    missing: "Wetter-Entität nicht gefunden: {e}",
    pick_entity: "Wähle in den Optionen eine Wetter-Entität (weather.*).",
    tiles: {
      beanie: "Mütze", scarf: "Schal", gloves: "Handschuhe", winter_jacket: "Winterjacke", jacket: "Jacke",
      tshirt: "T-Shirt", umbrella: "Schirm", raincoat: "Regenjacke", sun: "Sonnencreme",
    },
    level: { freezing: "Sehr kalt", cold: "Kalt", cool: "Frisch", warm: "Warm", sunny: "Sonnig und warm" },
    wet: " und nass",
    snowy: " mit Schnee",
    say: {
      acc: "{v} an",
      winter_jacket: "Winterjacke an",
      winter_tshirt: "morgens Winterjacke, später T-Shirt",
      jacket_tshirt: "morgens Jacke, später T-Shirt",
      jacket: "eine Jacke reicht",
      tshirt: "T-Shirt-Wetter",
      umbrella: "Schirm mit",
      raincoat: "Regenjacke an",
      sun: "Sonnencreme nicht vergessen",
    },
    acc: { beanie: "Mütze", scarf: "Schal", gloves: "Handschuhe" },
    and: "und",
    conditions: {
      "clear-night": "Klar", cloudy: "Bewölkt", exceptional: "Außergewöhnlich", fog: "Nebel", hail: "Hagel",
      lightning: "Gewitter", "lightning-rainy": "Gewitter mit Regen", partlycloudy: "Teilweise bewölkt",
      pouring: "Starkregen", rainy: "Regen", snowy: "Schnee", "snowy-rainy": "Schneeregen", sunny: "Sonnig",
      windy: "Windig", "windy-variant": "Windig und bewölkt",
    },
    editor: {
      weather_entity: "Wetter zu Hause",
      show_advice: "„Was ziehe ich heute an?“ anzeigen",
      show_clock: "Uhrzeit, Sonnenauf- und -untergang anzeigen",
      forecast: "Vorhersage unter dem aktuellen Wetter",
      forecast_hourly: "Stunden",
      forecast_daily: "5 Tage",
      forecast_none: "Keine",
      title: "Titel (optional)",
      location: "Ortsname",
      school_from: "Schule von",
      school_to: "Schule bis",
      free_day_entity: "Sensor für schulfreie Tage (leer = Samstag und Sonntag)",
      free_day_state: "Zustand, der „schulfrei“ bedeutet",
      family_from: "Familie von",
      family_to: "Familie bis",
      kid: "Kind {n}",
      kid_new: "Kind hinzufügen",
      name: "Name",
      kid_weather: "Wetter am Schulort (leer = zu Hause)",
      kid_location: "Schulort",
      from: "Von (leer = Standard)",
      to: "Bis (leer = Standard)",
      thresholds: "Schwellen",
      beanie: "Mütze ab gefühlt (°C)",
      scarf: "Schal ab gefühlt (°C)",
      gloves: "Handschuhe ab gefühlt (°C)",
      winter_jacket: "Winterjacke ab gefühlt (°C)",
      jacket: "Jacke ab gefühlt (°C)",
      tshirt: "T-Shirt ab gefühlt (°C)",
      sun: "Sonnencreme ab (°C, sonnig, ohne UV-Index)",
      rain_probability: "Schirm ab Regenwahrscheinlichkeit (%)",
      rain_amount: "Schirm ab Regenmenge (mm)",
      raincoat_wind: "Regenjacke statt Schirm ab Wind (km/h)",
      uv: "Sonnencreme ab UV-Index",
    },
  },
  en: {
    kids_today: "What should I wear today?",
    family_today: "What should we wear today?",
    free: "No school",
    family: "Family",
    home: "Home",
    today: "Today",
    feels: "feels like {v}",
    rain_pct: "rain {v} %",
    rain_mm: "rain {v}",
    wind: "wind {v}",
    way: "Way to school",
    morning: "Morning",
    now: "Now",
    max: "max.",
    rain_at: "rain {v} at {h}",
    snow_at: "snow {v} at {h}",
    rain_from: "rain {v} from {h}",
    snow_from: "snow {v} from {h}",
    uv_at: "UV {v} at {h}",
    dry: "dry",
    span: "{a}–{b}",
    loading: "Loading forecast …",
    no_forecast: "No forecast for this time.",
    now_where: "now",
    missing: "Weather entity not found: {e}",
    pick_entity: "Pick a weather entity (weather.*) in the options.",
    tiles: {
      beanie: "Hat", scarf: "Scarf", gloves: "Gloves", winter_jacket: "Winter coat", jacket: "Jacket",
      tshirt: "T-shirt", umbrella: "Umbrella", raincoat: "Rain jacket", sun: "Sunscreen",
    },
    level: { freezing: "Very cold", cold: "Cold", cool: "Cool", warm: "Warm", sunny: "Sunny and warm" },
    wet: " and wet",
    snowy: " with snow",
    say: {
      acc: "{v} on",
      winter_jacket: "winter coat on",
      winter_tshirt: "winter coat in the morning, T-shirt later",
      jacket_tshirt: "jacket in the morning, T-shirt later",
      jacket: "a jacket is enough",
      tshirt: "T-shirt weather",
      umbrella: "take an umbrella",
      raincoat: "rain jacket on",
      sun: "don't forget sunscreen",
    },
    acc: { beanie: "hat", scarf: "scarf", gloves: "gloves" },
    and: "and",
    conditions: {
      "clear-night": "Clear", cloudy: "Cloudy", exceptional: "Exceptional", fog: "Fog", hail: "Hail",
      lightning: "Lightning", "lightning-rainy": "Lightning, rainy", partlycloudy: "Partly cloudy",
      pouring: "Pouring", rainy: "Rainy", snowy: "Snowy", "snowy-rainy": "Snowy, rainy", sunny: "Sunny",
      windy: "Windy", "windy-variant": "Windy, cloudy",
    },
    editor: {
      weather_entity: "Weather at home",
      show_advice: "Show “What should I wear today?”",
      show_clock: "Show the time, sunrise and sunset",
      forecast: "Forecast below the weather now",
      forecast_hourly: "Hours",
      forecast_daily: "5 days",
      forecast_none: "None",
      title: "Title (optional)",
      location: "Place name",
      school_from: "School from",
      school_to: "School until",
      free_day_entity: "Sensor for days without school (empty = Saturday and Sunday)",
      free_day_state: "State that means “no school”",
      family_from: "Family from",
      family_to: "Family until",
      kid: "Child {n}",
      kid_new: "Add a child",
      name: "Name",
      kid_weather: "Weather at the school (empty = home)",
      kid_location: "School location",
      from: "From (empty = default)",
      to: "Until (empty = default)",
      thresholds: "Thresholds",
      beanie: "Hat at feels like (°C)",
      scarf: "Scarf at feels like (°C)",
      gloves: "Gloves at feels like (°C)",
      winter_jacket: "Winter coat at feels like (°C)",
      jacket: "Jacket at feels like (°C)",
      tshirt: "T-shirt from feels like (°C)",
      sun: "Sunscreen from (°C, sunny, without UV index)",
      rain_probability: "Umbrella from rain probability (%)",
      rain_amount: "Umbrella from rain amount (mm)",
      raincoat_wind: "Rain jacket instead of umbrella from wind (km/h)",
      uv: "Sunscreen from UV index",
    },
  },
};

function langOf(hass) {
  const l = (hass && ((hass.locale && hass.locale.language) || hass.language)) || "en";
  return String(l).toLowerCase();
}

function strings(hass) {
  return STRINGS[langOf(hass).split("-")[0]] || STRINGS.en;
}

function fmt(template, values) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (values[k] !== undefined ? values[k] : m));
}

function list(value) {
  if (value === undefined || value === null || value === "") return [];
  return Array.isArray(value) ? value : [value];
}

function num(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = typeof v === "number" ? v : parseFloat(v);
  return isFinite(n) ? n : undefined;
}

function joinWords(words, and) {
  if (words.length < 2) return words.join("");
  return `${words.slice(0, -1).join(", ")} ${and} ${words[words.length - 1]}`;
}

// ------------------------------------------------------------ units

function isFahrenheit(unit) {
  return /F/.test(String(unit || ""));
}

function toC(v, unit) {
  return v === undefined ? undefined : isFahrenheit(unit) ? ((v - 32) * 5) / 9 : v;
}

function fromC(v, unit) {
  return v === undefined ? undefined : isFahrenheit(unit) ? (v * 9) / 5 + 32 : v;
}

function toKmh(v, unit) {
  if (v === undefined) return undefined;
  const u = String(unit || "km/h");
  if (u === "m/s") return v * 3.6;
  if (u === "mph") return v * 1.609344;
  if (u === "kn") return v * 1.852;
  if (u === "ft/s") return v * 1.09728;
  return v;
}

function toMm(v, unit) {
  if (v === undefined) return undefined;
  return /^in/.test(String(unit || "mm")) ? v * 25.4 : v;
}

// Wind chill (°C, km/h) – used when the forecast has no apparent temperature
function windChill(t, wind) {
  if (t === undefined) return undefined;
  if (wind === undefined || t > 10 || wind < 4.8) return t;
  const p = Math.pow(wind, 0.16);
  return 13.12 + 0.6215 * t - 11.37 * p + 0.3965 * t * p;
}

function unitsOf(hass, entityId) {
  const st = hass && hass.states && hass.states[entityId];
  const a = (st && st.attributes) || {};
  const cfg = (hass && hass.config && hass.config.unit_system) || {};
  return {
    temp: a.temperature_unit || cfg.temperature || "°C",
    wind: a.wind_speed_unit || cfg.wind_speed || "km/h",
    precip: a.precipitation_unit || cfg.accumulated_precipitation || cfg.length || "mm",
  };
}

// One forecast entry in display units (native) and logic units (°C, km/h, mm)
function hourOf(f, u) {
  const t = Date.parse(f && f.datetime);
  if (!isFinite(t)) return undefined;
  const temp = num(f.temperature);
  const tempC = toC(temp, u.temp);
  const windK = toKmh(num(f.wind_speed), u.wind);
  const app = num(f.apparent_temperature);
  const feelsC = app !== undefined ? toC(app, u.temp) : windChill(tempC, windK);
  const precip = num(f.precipitation);
  return {
    t,
    cond: f.condition,
    night: f.is_daytime === false,
    temp,
    tempC,
    low: num(f.templow),
    feels: app !== undefined ? app : fromC(feelsC, u.temp),
    feelsC,
    pop: num(f.precipitation_probability),
    precip,
    precipMm: toMm(precip, u.precip),
    windK,
    uv: num(f.uv_index),
  };
}

function hoursOf(forecast, u) {
  return list(forecast)
    .map((f) => hourOf(f, u))
    .filter(Boolean)
    .sort((a, b) => a.t - b.t);
}

// A daily entry as two pseudo hours (low in the morning, high later)
function dailyAsHours(day, from, unit) {
  if (!day) return [];
  const lowC = day.low !== undefined ? toC(day.low, unit) : day.tempC;
  const feelsC = windChill(lowC, day.windK);
  const morning = { ...day, t: from, temp: day.low !== undefined ? day.low : day.temp, tempC: lowC, feelsC, feels: fromC(feelsC, unit) };
  // precipitation belongs to the day once, not to both halves
  const later = { ...day, t: from + 1, precip: undefined, precipMm: undefined };
  return [morning, later];
}

// ------------------------------------------------------------ time

// "07:00", "7:30", "07:00:00" -> minutes after midnight
function parseTime(v, fallback) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v === undefined || v === null ? "" : v));
  if (!m) return typeof fallback === "number" || fallback === undefined ? fallback : parseTime(fallback);
  return Math.min(24 * 60, parseInt(m[1], 10) * 60 + parseInt(m[2], 10));
}

function at(now, minutes) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(minutes / 60), minutes % 60).getTime();
}

function dayKey(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function sameDay(a, b) {
  return dayKey(a) === dayKey(b);
}

function hourLabel(t, lang) {
  const d = new Date(t);
  if (lang.indexOf("de") === 0) return `${d.getHours()} Uhr`;
  try {
    return d.toLocaleTimeString(lang, { hour: "numeric" });
  } catch (e) {
    return `${d.getHours()}:00`;
  }
}

function clock(minutes, lang) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (lang.indexOf("de") === 0) return m ? `${h}:${m < 10 ? "0" : ""}${m}` : String(h);
  const h12 = h % 12 || 12;
  return `${h12}${m ? `:${m < 10 ? "0" : ""}${m}` : ""} ${h < 12 || h === 24 ? "am" : "pm"}`;
}

// 12 or 24 hours as set in the Home Assistant profile ("language", "system", "12", "24")
function usesAmPm(hass) {
  const f = String((hass && hass.locale && hass.locale.time_format) || "language");
  if (f === "12") return true;
  if (f === "24") return false;
  try {
    return !!new Intl.DateTimeFormat(f === "system" ? undefined : langOf(hass), { hour: "numeric" }).resolvedOptions().hour12;
  } catch (e) {
    return false;
  }
}

// "7:05", "16:27" or "4:27 PM"
function timeText(ms, hass) {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  const mm = `${m < 10 ? "0" : ""}${m}`;
  return usesAmPm(hass) ? `${h % 12 || 12}:${mm} ${h < 12 ? "AM" : "PM"}` : `${h}:${mm}`;
}

// Next sunrise and sunset from sun.sun, or undefined. After sunrise this is
// tomorrow's sunrise, a minute or two off today's.
function sunTimes(hass) {
  const st = hass.states && hass.states["sun.sun"];
  const a = (st && st.attributes) || {};
  const up = Date.parse(a.next_rising);
  const down = Date.parse(a.next_setting);
  if (!isFinite(up) || !isFinite(down)) return undefined;
  return { up: timeText(up, hass), down: timeText(down, hass) };
}

// ------------------------------------------------------------ free days

function isFreeDay(hass, config, now) {
  const id = config.free_day_entity;
  const st = id && hass.states && hass.states[id];
  if (st && st.state !== "unavailable" && st.state !== "unknown") {
    const want = list(config.free_day_state !== undefined ? config.free_day_state : DEFAULTS.free_day_state).map(String);
    return want.indexOf(String(st.state)) >= 0;
  }
  const day = new Date(now).getDay();
  return day === 0 || day === 6;
}

// ------------------------------------------------------------ advice

function thresholdsOf(config) {
  const out = { ...THRESHOLDS };
  const th = (config && config.thresholds) || {};
  Object.keys(THRESHOLDS).forEach((k) => {
    const v = num(th[k]);
    if (v !== undefined) out[k] = v;
  });
  return out;
}

function isWetHour(h, th) {
  if (h.pop !== undefined) return h.pop >= th.rain_probability;
  if (h.precipMm !== undefined) return h.precipMm >= 0.2;
  return WET.indexOf(h.cond) >= 0;
}

// What to wear for the given hours. Undefined without hours.
function advise(hours, th) {
  if (!hours.length) return undefined;
  let minF;
  let maxF;
  let max;
  let pop;
  let firstWet;
  let firstMm;
  let sumMm = 0;
  let wind = 0;
  let wet = false;
  let snow = false;
  let sunny = false;
  let uv;
  for (const h of hours) {
    const f = h.feelsC !== undefined ? h.feelsC : h.tempC;
    if (f !== undefined) {
      if (minF === undefined || f < minF) minF = f;
      if (maxF === undefined || f > maxF) maxF = f;
    }
    if (h.tempC !== undefined && (!max || h.tempC > max.tempC)) max = h;
    if (h.pop !== undefined && (!pop || h.pop > pop.pop)) pop = h;
    if (h.precipMm !== undefined) {
      sumMm += h.precipMm;
      if (h.precipMm > 0 && !firstMm) firstMm = h;
    }
    if (h.windK !== undefined && h.windK > wind) wind = h.windK;
    if (isWetHour(h, th)) {
      wet = true;
      if (!firstWet) firstWet = h;
      if (SNOW.indexOf(h.cond) >= 0) snow = true;
    }
    if (SUNNY.indexOf(h.cond) >= 0 && !h.night) sunny = true;
    if (h.uv !== undefined && !h.night && (!uv || h.uv > uv.uv)) uv = h;
  }
  if (sumMm >= th.rain_amount && sumMm > 0) {
    wet = true;
    if (!firstWet) firstWet = firstMm;
  }

  const tiles = [];
  if (minF !== undefined) {
    if (minF <= th.beanie) tiles.push("beanie");
    if (minF <= th.scarf) tiles.push("scarf");
    if (minF <= th.gloves) tiles.push("gloves");
    if (minF <= th.winter_jacket) tiles.push("winter_jacket");
    else if (minF <= th.jacket) tiles.push("jacket");
    if (maxF >= th.tshirt || minF > th.jacket) tiles.push("tshirt");
  }
  if (wet) tiles.push(wind >= th.raincoat_wind ? "raincoat" : "umbrella");
  // With a UV index in the forecast it decides alone; else sunny, dry and warm
  if (uv ? uv.uv >= th.uv : sunny && !wet && max && max.tempC >= th.sun) tiles.push("sun");

  const has = (k) => tiles.indexOf(k) >= 0;
  let level;
  if (minF !== undefined) {
    if (has("gloves")) level = "freezing";
    else if (has("scarf") || has("beanie")) level = "cold";
    else if (has("winter_jacket") || has("jacket")) level = "cool";
    else level = sunny && !wet ? "sunny" : "warm";
  }
  return { tiles, level, wet, snow, minFeelsC: minF, max, pop, firstWet, sumMm, wind, uv };
}

// "Kalt und nass – Mütze, Schal und Handschuhe an, Schirm mit!"
function sentence(a, t) {
  if (!a) return "";
  const has = (k) => a.tiles.indexOf(k) >= 0;
  const parts = [];
  const acc = ["beanie", "scarf", "gloves"].filter(has).map((k) => t.acc[k]);
  if (acc.length) parts.push(fmt(t.say.acc, { v: joinWords(acc, t.and) }));
  else if (has("winter_jacket")) parts.push(has("tshirt") ? t.say.winter_tshirt : t.say.winter_jacket);
  else if (has("jacket") && has("tshirt")) parts.push(t.say.jacket_tshirt);
  else if (has("jacket")) parts.push(t.say.jacket);
  else if (has("tshirt")) parts.push(t.say.tshirt);
  if (has("umbrella")) parts.push(t.say.umbrella);
  if (has("raincoat")) parts.push(t.say.raincoat);
  if (has("sun")) parts.push(t.say.sun);
  let head = a.level ? t.level[a.level] : "";
  if (a.wet && head) head += a.snow ? t.snowy : t.wet;
  const tail = parts.join(", ");
  if (!head) return tail ? `${tail.charAt(0).toUpperCase()}${tail.slice(1)}!` : "";
  return tail ? `${head} – ${tail}!` : `${head}.`;
}

function deg(v) {
  return v === undefined ? "–" : `${String(Math.round(v)).replace("-", "−")}°`;
}

function decimal(v, lang, digits) {
  try {
    return v.toLocaleString(lang, { maximumFractionDigits: digits === undefined ? 1 : digits });
  } catch (e) {
    return String(Math.round(v * 10) / 10);
  }
}

// Short reason for the parents: [{ text, bold }]
function reason(a, first, label, t, lang, u) {
  const out = [];
  const push = (text, bold) => out.push({ text, bold: !!bold });
  push(`${label} `);
  push(deg(first.temp), true);
  if (first.feelsC !== undefined && first.tempC !== undefined && Math.abs(first.feelsC - first.tempC) >= 1) {
    push(` (${fmt(t.feels, { v: deg(first.feels) })})`);
  }
  if (a.max && a.max.tempC !== undefined && first.tempC !== undefined && a.max.tempC - first.tempC >= 1) {
    push(` · ${t.max} `);
    push(deg(a.max.temp), true);
  }
  push(" · ");
  if (!a.wet) {
    push(t.dry);
  } else if (a.pop && a.pop.pop !== undefined) {
    const s = fmt(a.snow ? t.snow_at : t.rain_at, { v: "\u0000", h: hourLabel(a.pop.t, lang) }).split("\u0000");
    push(s[0]);
    push(`${Math.round(a.pop.pop)} %`, true);
    push(s[1]);
  } else {
    const inch = /^in/.test(u.precip);
    const mm = a.sumMm > 0 ? `${decimal(a.sumMm / (inch ? 25.4 : 1), lang, inch ? 2 : 1)} ${u.precip}` : "";
    const s = fmt(a.snow ? t.snow_from : t.rain_from, { v: "\u0000", h: a.firstWet ? hourLabel(a.firstWet.t, lang) : "" }).split("\u0000");
    push(s[0]);
    if (mm) push(mm, true);
    push(s[1].replace(/\s+$/, ""));
  }
  if (a.uv && a.tiles.indexOf("sun") >= 0) {
    const s = fmt(t.uv_at, { v: "\u0000", h: hourLabel(a.uv.t, lang) }).split("\u0000");
    push(` · ${s[0]}`);
    push(String(Math.round(a.uv.uv)), true);
    push(s[1]);
  }
  return out.filter((p) => p.text);
}

// ------------------------------------------------------------ model

function supports(hass, id, bit) {
  const st = hass.states && hass.states[id];
  const f = st && st.attributes ? num(st.attributes.supported_features) : undefined;
  return f !== undefined && (f & bit) !== 0;
}

// Forecast subscriptions the card needs: ["weather.x|hourly", …]
function wantedForecasts(hass, config) {
  const out = [];
  const add = (w) => {
    if (out.indexOf(w) < 0) out.push(w);
  };
  const home = config.weather_entity;
  if (home) {
    if (supports(hass, home, FEATURE_HOURLY)) add(`${home}|hourly`);
    if (supports(hass, home, FEATURE_DAILY)) add(`${home}|daily`);
  }
  if (config.show_advice === false) return out;
  list(config.kids).forEach((k) => {
    const id = (k && k.weather_entity) || home;
    if (!id) return;
    if (supports(hass, id, FEATURE_HOURLY)) add(`${id}|hourly`);
    else if (supports(hass, id, FEATURE_DAILY)) add(`${id}|daily`);
  });
  return out;
}

function friendlyName(hass, id) {
  const st = hass.states && hass.states[id];
  return (st && st.attributes && st.attributes.friendly_name) || id;
}

function condName(hass, st, t) {
  if (hass.formatEntityState) {
    try {
      const s = hass.formatEntityState(st);
      if (s && s !== st.state) return s;
    } catch (e) {
      /* fall through */
    }
  }
  return t.conditions[st.state] || st.state;
}

function condIcon(cond, night) {
  if (night && cond === "partlycloudy") return "mdi:weather-night-partly-cloudy";
  if (night && cond === "sunny") return "mdi:weather-night";
  return COND_ICON[cond] || "mdi:weather-cloudy";
}

function condClass(cond) {
  if (WET.indexOf(cond) >= 0) return "rain";
  if (cond === "sunny") return "sun";
  return "";
}

function nowBlock(hass, config, forecasts, now, t, lang) {
  const id = config.weather_entity;
  const st = hass.states && hass.states[id];
  if (!st) return { missing: fmt(t.missing, { e: id }) };
  const a = st.attributes || {};
  const u = unitsOf(hass, id);
  const hourly = hoursOf(forecasts[`${id}|hourly`], u).filter((h) => h.t + HOUR > now);
  const daily = hoursOf(forecasts[`${id}|daily`], u);
  const temp = num(a.temperature);
  const app = num(a.apparent_temperature);
  const windK = toKmh(num(a.wind_speed), u.wind);
  const feelsC = app !== undefined ? toC(app, u.temp) : windChill(toC(temp, u.temp), windK);
  const meta = [];
  if (feelsC !== undefined && temp !== undefined && Math.abs(feelsC - toC(temp, u.temp)) >= 1) {
    meta.push(fmt(t.feels, { v: deg(app !== undefined ? app : fromC(feelsC, u.temp)) }));
  }
  const next = hourly[0];
  if (next && next.pop !== undefined) meta.push(fmt(t.rain_pct, { v: Math.round(next.pop) }));
  else if (next && next.precip > 0) meta.push(fmt(t.rain_mm, { v: `${decimal(next.precip, lang, /^in/.test(u.precip) ? 2 : 1)} ${u.precip}` }));
  if (num(a.wind_speed) !== undefined) meta.push(fmt(t.wind, { v: `${Math.round(num(a.wind_speed))} ${u.wind}` }));

  let hi;
  let lo;
  const today = daily.filter((d) => sameDay(d.t, now))[0];
  if (today) {
    hi = today.temp;
    lo = today.low;
  }
  const todayHours = hourly.filter((h) => sameDay(h.t, now));
  if (hi === undefined && todayHours.length) hi = Math.max.apply(null, todayHours.map((h) => h.temp).filter((v) => v !== undefined));
  if (lo === undefined && todayHours.length) lo = Math.min.apply(null, todayHours.map((h) => h.temp).filter((v) => v !== undefined));
  if (temp !== undefined) {
    if (hi === undefined || temp > hi) hi = temp;
    if (lo === undefined || temp < lo) lo = temp;
  }
  return {
    entity: id,
    icon: condIcon(st.state, next ? next.night : false),
    cls: condClass(st.state),
    temp: deg(temp),
    cond: condName(hass, st, t),
    meta: meta.join(" · "),
    loc: config.location || t.home,
    hi: isFinite(hi) ? deg(hi) : "",
    lo: isFinite(lo) ? deg(lo) : "",
    clock: config.show_clock === true,
    sun: config.show_clock === true ? sunTimes(hass) : undefined,
    hourly,
    daily: daily.filter((d) => d.t + 24 * HOUR > now),
  };
}

function strip(hourly, now, win, lang) {
  if (!hourly.length) return [];
  const startHour = new Date(now);
  startHour.setMinutes(0, 0, 0);
  const out = [];
  for (let i = 0; i < STRIP_SLOTS; i++) {
    const s = startHour.getTime() + i * STRIP_STEP * HOUR;
    const hs = hourly.filter((h) => h.t >= s && h.t < s + STRIP_STEP * HOUR);
    if (!hs.length) continue;
    const pops = hs.map((h) => h.pop).filter((v) => v !== undefined);
    const mms = hs.map((h) => h.precip).filter((v) => v !== undefined);
    const slot = { label: String(new Date(s).getHours()), icon: condIcon(hs[0].cond, hs[0].night), temp: deg(hs[0].temp), in: s >= win[0] && s < win[1] };
    if (pops.length) {
      const p = Math.max.apply(null, pops);
      slot.bar = Math.round(Math.min(100, p));
      slot.rain = p >= 20 ? `${Math.round(p)} %` : "";
    } else if (mms.length) {
      const mm = mms.reduce((x, y) => x + y, 0);
      slot.bar = Math.round(Math.min(100, (mm / 2) * 100));
      slot.rain = mm >= 0.1 ? decimal(mm, lang) : "";
    } else {
      slot.bar = 0;
      slot.rain = "";
    }
    out.push(slot);
  }
  return out;
}

function forecastMode(config) {
  return FORECAST_MODES.indexOf(config.forecast) >= 0 ? config.forecast : "hourly";
}

function dayLabel(t, now, lang, tr) {
  if (sameDay(t, now)) return tr.today;
  try {
    return new Date(t).toLocaleDateString(lang, { weekday: "short" }).replace(/\.$/, "");
  } catch (e) {
    return ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][new Date(t).getDay()];
  }
}

// Daily entries from today on; without a daily forecast made from the hours
function dayList(daily, hourly, now) {
  const today = at(now, 0);
  const fromDaily = daily.filter((d) => d.t >= today || sameDay(d.t, now));
  if (fromDaily.length) return fromDaily.map((d) => ({ t: d.t, cond: d.cond, hi: d.temp, lo: d.low, pop: d.pop, precip: d.precip }));
  const byDay = {};
  const order = [];
  hourly.forEach((h) => {
    const k = dayKey(h.t);
    if (!byDay[k]) {
      byDay[k] = [];
      order.push(k);
    }
    byDay[k].push(h);
  });
  return order.map((k) => {
    const hs = byDay[k];
    const temps = hs.map((h) => h.temp).filter((v) => v !== undefined);
    const pops = hs.map((h) => h.pop).filter((v) => v !== undefined);
    const mms = hs.map((h) => h.precip).filter((v) => v !== undefined);
    // the condition around noon tells the day best
    const noon = hs.filter((h) => new Date(h.t).getHours() >= 12)[0] || hs[hs.length - 1];
    return {
      t: hs[0].t,
      cond: noon.cond,
      hi: temps.length ? Math.max.apply(null, temps) : undefined,
      lo: temps.length ? Math.min.apply(null, temps) : undefined,
      pop: pops.length ? Math.max.apply(null, pops) : undefined,
      precip: mms.length ? mms.reduce((x, y) => x + y, 0) : undefined,
    };
  });
}

function days(daily, hourly, now, lang, tr) {
  return dayList(daily, hourly, now)
    .slice(0, DAY_SLOTS)
    .map((d) => {
      let rain = "";
      let dry = false;
      if (d.pop !== undefined) {
        rain = `${Math.round(d.pop)} %`;
        dry = Math.round(d.pop) === 0;
      } else if (d.precip !== undefined) {
        rain = `${decimal(d.precip, lang)} mm`;
        dry = d.precip < 0.1;
      }
      return {
        label: dayLabel(d.t, now, lang, tr),
        icon: condIcon(d.cond, false),
        hi: d.hi !== undefined ? deg(d.hi) : "",
        lo: d.lo !== undefined ? deg(d.lo) : "",
        rain,
        dry,
      };
    });
}

// Hour strip or days below the weather now, as configured
function below(nb, config, now, win, lang, tr) {
  const mode = forecastMode(config);
  const out = { strip: [], days: [] };
  if (!nb.hourly) return out;
  if (mode === "hourly") out.strip = strip(nb.hourly, now, win, lang);
  if (mode === "daily") out.days = days(nb.daily, nb.hourly, now, lang, tr);
  return out;
}

function cleanNow(nb, config) {
  if (!nb.hourly) return nb;
  const out = { ...nb };
  delete out.hourly;
  delete out.daily;
  // the today column already says high and low
  if (forecastMode(config) === "daily") {
    out.hi = "";
    out.lo = "";
    if (config.show_advice === false) out.loc = "";
  }
  return out;
}

// The hours that count: the window, or – once it is over – the next NOW_HOURS from now
function adviceWindow(now, spec) {
  const from = at(now, spec.from);
  const to = at(now, spec.to);
  if (now < to) return { from, to, over: false };
  const start = new Date(now);
  start.setMinutes(0, 0, 0);
  return { from: start.getTime(), to: start.getTime() + NOW_HOURS * HOUR, over: true };
}

function adviceBlock(hass, config, forecasts, now, t, lang, spec) {
  const win = adviceWindow(now, spec);
  const block = { entity: spec.entity, name: spec.name, where: win.over ? spec.whereNow : spec.where, tiles: [], say: "", why: [], note: "" };
  const st = hass.states && hass.states[spec.entity];
  if (!st) {
    block.note = fmt(t.missing, { e: spec.entity });
    return block;
  }
  const u = unitsOf(hass, spec.entity);
  const th = thresholdsOf(config);
  const from = win.from;
  const to = win.to;
  const hourlyRaw = forecasts[`${spec.entity}|hourly`];
  const dailyRaw = forecasts[`${spec.entity}|daily`];
  let hours;
  if (hourlyRaw) {
    hours = hoursOf(hourlyRaw, u).filter((h) => h.t + HOUR > from && h.t < to && h.t + HOUR > now);
  } else if (dailyRaw) {
    const day = hoursOf(dailyRaw, u).filter((d) => sameDay(d.t, now))[0];
    hours = day ? dailyAsHours(day, Math.max(from, now), u.temp) : [];
  }
  if (hours === undefined) {
    block.note = t.loading;
    return block;
  }
  if (!hours.length) {
    block.note = t.no_forecast;
    return block;
  }
  const a = advise(hours, th);
  // until an hour after the start it is still the way there
  const label = win.over || now > from + HOUR ? t.now : spec.kid ? t.way : t.morning;
  return {
    ...block,
    tiles: a.tiles.map((k) => ({ key: k, label: t.tiles[k], icon: TILES[k][0], cls: TILES[k][1] })),
    say: sentence(a, t),
    why: reason(a, hours[0], label, t, lang, u),
  };
}

// Everything the card shows, independent of the DOM
function model(hass, config, forecasts, now) {
  const t = strings(hass);
  const lang = langOf(hass);
  if (!config.weather_entity) return { hint: t.pick_entity };
  const free = isFreeDay(hass, config, now);
  const kids = list(config.kids).filter((k) => k && (k.name || k.weather_entity));
  const familyMode = free || !kids.length;
  const schoolFrom = parseTime(config.school_from, DEFAULTS.school_from);
  const schoolTo = parseTime(config.school_to, DEFAULTS.school_to);
  const famFrom = parseTime(config.family_from, DEFAULTS.family_from);
  const famTo = parseTime(config.family_to, DEFAULTS.family_to);
  const span = (a, b) => (lang.indexOf("de") === 0 ? fmt(t.span, { a: clock(a, lang), b: clock(b, lang) }) : `${clock(a, lang)}–${clock(b, lang)}`);

  const nb = nowBlock(hass, config, forecasts, now, t, lang);
  const homeLoc = config.location || t.home;

  // Weather only: no advice blocks, no section, no window in the strip
  if (config.show_advice === false) {
    const b = below(nb, config, now, [0, 0], lang, t);
    return { title: config.title || "", now: cleanNow(nb, config), strip: b.strip, days: b.days, section: "", badge: "", blocks: [] };
  }

  let blocks;
  if (familyMode) {
    blocks = [
      adviceBlock(hass, config, forecasts, now, t, lang, {
        entity: config.weather_entity,
        name: t.family,
        where: `${homeLoc} · ${span(famFrom, famTo)}`,
        whereNow: `${homeLoc} · ${t.now_where}`,
        from: famFrom,
        to: famTo,
        kid: false,
      }),
    ];
  } else {
    blocks = kids.map((k) => {
      const entity = k.weather_entity || config.weather_entity;
      const from = parseTime(k.from, schoolFrom);
      const to = parseTime(k.to, schoolTo);
      const loc = k.location || (k.weather_entity ? friendlyName(hass, entity) : homeLoc);
      return adviceBlock(hass, config, forecasts, now, t, lang, {
        entity,
        name: k.name || "",
        where: `${loc} · ${span(from, to)}`,
        whereNow: `${loc} · ${t.now_where}`,
        from,
        to,
        kid: true,
      });
    });
  }

  const first = familyMode ? { from: famFrom, to: famTo } : { from: parseTime(kids[0].from, schoolFrom), to: parseTime(kids[0].to, schoolTo) };
  const w = adviceWindow(now, first);
  const win = [w.from, w.to];
  const b = below(nb, config, now, win, lang, t);
  return {
    title: config.title || "",
    now: cleanNow(nb, config),
    strip: b.strip,
    days: b.days,
    section: familyMode ? t.family_today : t.kids_today,
    badge: free ? t.free : "",
    blocks,
  };
}

// ------------------------------------------------------------ DOM helpers

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function icon(name, cls) {
  if (OWN_ICONS[name]) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", `own${cls ? ` ${cls}` : ""}`);
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", OWN_ICONS[name]);
    p.setAttribute("fill-rule", "evenodd");
    svg.appendChild(p);
    return svg;
  }
  const i = el("ha-icon", cls);
  i.setAttribute("icon", name);
  return i;
}

const STYLE = `
  :host { display: block; container-type: inline-size; }
  ha-card { padding: 14px 16px 12px; overflow: hidden; }
  .warning { color: var(--error-color, #db4437); }
  .hint-empty { color: var(--secondary-text-color); font-size: 14px; line-height: 1.5; }
  .head { font-size: 16px; font-weight: 500; color: var(--primary-text-color); margin-bottom: 10px; }
  .now { display: flex; align-items: center; cursor: pointer; }
  .now > ha-icon { --mdc-icon-size: 56px; color: var(--secondary-text-color); margin-right: 12px; flex: none; }
  .now > ha-icon.rain { color: var(--hw-rain); }
  .now > ha-icon.sun { color: var(--hw-sun); }
  .now-main { flex: 1 1 auto; min-width: 0; }
  .now-temp { font-size: 34px; font-weight: 300; line-height: 1; color: var(--primary-text-color); }
  .now-cond { font-size: 14px; margin-top: 2px; color: var(--primary-text-color); }
  .now-meta { font-size: 12px; color: var(--secondary-text-color); margin-top: 2px; }
  .now-top { display: flex; flex-wrap: wrap; align-items: baseline; }
  .now-top .now-temp { margin-right: 10px; }
  .now-top .hilo { font-size: 13px; white-space: nowrap; color: var(--primary-text-color); }
  .now-top .lo { color: var(--secondary-text-color); margin-left: 6px; }
  .now-side { flex: none; margin-left: 8px; text-align: right; font-size: 13px; white-space: nowrap; color: var(--primary-text-color); }
  .now-side .loc { font-size: 12px; color: var(--secondary-text-color); margin-bottom: 4px; }
  .now-side .lo { color: var(--secondary-text-color); margin-left: 6px; }
  .now-side.with-clock { align-self: flex-start; }
  .clock { font-size: 34px; font-weight: 300; line-height: 1; font-variant-numeric: tabular-nums; }
  .sun-times { display: flex; justify-content: flex-end; margin-top: 7px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .sun-time { display: flex; align-items: center; margin-left: 10px; }
  .sun-time ha-icon { --mdc-icon-size: 17px; margin-right: 4px; color: var(--hw-sun); }
  .hours { display: flex; justify-content: space-between; margin: 12px -4px 4px; }
  .h { flex: 1 1 0; min-width: 0; text-align: center; font-size: 12px; color: var(--primary-text-color); }
  .h .t { color: var(--secondary-text-color); }
  .h.in .t { color: var(--primary-text-color); font-weight: 500; }
  .h ha-icon { --mdc-icon-size: 22px; display: block; margin: 3px auto; color: var(--secondary-text-color); }
  .h .tmp { font-size: 13px; }
  .h .bar { height: 3px; margin: 4px 6px 2px; border-radius: 2px; background: rgba(127,127,127,0.15); position: relative; overflow: hidden; }
  .h .bar span { position: absolute; left: 0; top: 0; bottom: 0; background: var(--hw-rain); }
  .h .p { font-size: 10px; color: var(--hw-rain); min-height: 12px; }
  .days { display: flex; justify-content: space-between; margin: 10px -4px 2px; }
  .d { flex: 1 1 0; min-width: 0; text-align: center; font-size: 12px; color: var(--primary-text-color); }
  .d .t { color: var(--secondary-text-color); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .d .mid { display: flex; align-items: center; justify-content: center; margin: 2px 0 1px; }
  .d ha-icon { --mdc-icon-size: 24px; color: var(--secondary-text-color); margin-right: 4px; flex: none; }
  .d .mm { text-align: left; line-height: 13px; }
  .d .hi { display: block; font-size: 13px; }
  .d .lo { display: block; font-size: 12px; color: var(--secondary-text-color); }
  .d .p { font-size: 11px; color: var(--hw-rain); min-height: 13px; white-space: nowrap; }
  .d .p.dry { color: var(--secondary-text-color); opacity: 0.7; }
  .sep { border-top: 1px solid var(--divider-color); margin: 10px 0 8px; }
  .sec { display: flex; align-items: center; justify-content: space-between; font-size: 13px; color: var(--secondary-text-color); margin-bottom: 4px; }
  .badge { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: rgba(127,127,127,0.15); color: var(--secondary-text-color); }
  .kid { padding: 8px 0 6px; cursor: pointer; }
  .kid + .kid { border-top: 1px dashed var(--divider-color); }
  .kid-head { display: flex; align-items: baseline; justify-content: space-between; }
  .kid-name { font-size: 15px; font-weight: 500; color: var(--primary-text-color); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kid-where { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; margin-left: 8px; }
  .kid-say { font-size: 14px; margin: 4px 0 8px; color: var(--primary-text-color); }
  .kid-note { font-size: 13px; margin: 4px 0; color: var(--secondary-text-color); }
  .tiles { display: flex; flex-wrap: wrap; margin: 0 -4px; }
  .tile { display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 72px; height: 66px;
    padding: 0 4px; margin: 0 4px 6px; border-radius: 12px; font-size: 12px; font-weight: 500; box-sizing: border-box; }
  .tile ha-icon { --mdc-icon-size: 30px; margin-bottom: 4px; }
  .tile svg.own { width: 30px; height: 30px; fill: currentColor; margin-bottom: 4px; display: block; }
  .tile.cold { color: var(--hw-cold); background: rgba(30,136,229,0.13); background: color-mix(in srgb, var(--hw-cold) 14%, transparent); }
  .tile.rain { color: var(--hw-rain); background: rgba(92,107,192,0.13); background: color-mix(in srgb, var(--hw-rain) 16%, transparent); }
  .tile.good { color: var(--hw-good); background: rgba(67,160,71,0.13); background: color-mix(in srgb, var(--hw-good) 14%, transparent); }
  .tile.sun { color: var(--hw-sun); background: rgba(255,166,0,0.15); background: color-mix(in srgb, var(--hw-sun) 16%, transparent); }
  .kid-why { font-size: 11px; color: var(--secondary-text-color); line-height: 1.45; }
  .kid-why b { font-weight: 500; color: var(--primary-text-color); }
  @container (max-width: 399px) {
    .tiles { margin: 0 -3px; }
    .tile { min-width: 54px; height: 58px; font-size: 10px; padding: 0 2px; margin: 0 3px 6px; }
    .tile ha-icon { --mdc-icon-size: 26px; }
    .tile svg.own { width: 26px; height: 26px; }
    .now-temp, .clock { font-size: 30px; }
    .sun-times { flex-direction: column; align-items: flex-end; font-size: 12px; margin-top: 5px; }
    .sun-time { margin: 1px 0 0; }
    .sun-time ha-icon { --mdc-icon-size: 15px; }
    .now > ha-icon { --mdc-icon-size: 48px; }
  }
`;

// ------------------------------------------------------------ card

class HouseWeatherCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("house-weather-card-editor");
  }

  static getStubConfig(hass) {
    const ids = Object.keys((hass && hass.states) || {}).filter((id) => id.indexOf("weather.") === 0);
    return ids.length ? { weather_entity: ids[0] } : {};
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._signature = "";
    this._forecasts = {};
    this._subs = [];
    this._subKey = "";
  }

  setConfig(config) {
    if (config === null || config === undefined) config = {};
    if (typeof config !== "object") throw new Error("Invalid configuration");
    if (config.weather_entity && String(config.weather_entity).indexOf("weather.") !== 0) {
      throw new Error("'weather_entity' must be a weather entity");
    }
    if (config.kids !== undefined && config.kids !== null && !Array.isArray(config.kids)) {
      throw new Error("'kids' must be a list");
    }
    list(config.kids).forEach((k, i) => {
      if (!k || typeof k !== "object") throw new Error(`'kids' entry ${i + 1} must be an object`);
      if (k.weather_entity && String(k.weather_entity).indexOf("weather.") !== 0) {
        throw new Error(`'kids' entry ${i + 1}: 'weather_entity' must be a weather entity`);
      }
    });
    if (config.forecast !== undefined && config.forecast !== null && FORECAST_MODES.indexOf(config.forecast) < 0) {
      throw new Error("'forecast' must be hourly, daily or none");
    }
    if (config.thresholds !== undefined && config.thresholds !== null && typeof config.thresholds !== "object") {
      throw new Error("'thresholds' must be a mapping");
    }
    this._config = { ...config };
    this._signature = "";
    if (this._hass) {
      this._subscribe();
      this._safeUpdate();
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    this._subscribe();
    this._safeUpdate();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    if (this._config && this._config.show_advice === false) return forecastMode(this._config) === "none" ? 2 : 3 + (forecastMode(this._config) === "hourly" ? 1 : 0);
    return 4 + 2 * Math.max(1, list(this._config && this._config.kids).length);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  getLayoutOptions() {
    return { grid_columns: 4, grid_rows: "auto" };
  }

  connectedCallback() {
    this._connected = true;
    if (this._hass && this._config) {
      this._subscribe();
      this._safeUpdate();
    }
    this._schedule();
  }

  // The clock, the strip and the time windows move on without a state change:
  // update right after every full minute
  _schedule() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      if (this._hass && this._config) this._safeUpdate();
      this._schedule();
    }, 60000 - (Date.now() % 60000) + 50);
  }

  disconnectedCallback() {
    this._connected = false;
    clearTimeout(this._timer);
    this._unsubscribe();
  }

  _subscribe() {
    const conn = this._hass && this._hass.connection;
    if (!this._connected || !conn || typeof conn.subscribeMessage !== "function") return;
    const want = wantedForecasts(this._hass, this._config);
    const key = want.join(",");
    if (conn === this._conn && key === this._subKey) return;
    this._unsubscribe();
    this._conn = conn;
    this._subKey = key;
    want.forEach((w) => {
      const parts = w.split("|");
      let p;
      try {
        p = conn.subscribeMessage(
          (msg) => {
            this._forecasts[w] = (msg && msg.forecast) || [];
            this._safeUpdate();
          },
          { type: "weather/subscribe_forecast", forecast_type: parts[1], entity_id: parts[0] }
        );
      } catch (e) {
        p = Promise.reject(e);
      }
      p = Promise.resolve(p);
      p.then(undefined, (e) => console.warn(`house-weather-card: no ${parts[1]} forecast for ${parts[0]}`, e));
      this._subs.push(p);
    });
  }

  _unsubscribe() {
    this._subs.forEach((p) =>
      p.then(
        (un) => {
          if (typeof un === "function") un();
        },
        () => {}
      )
    );
    this._subs = [];
    this._subKey = "";
    this._conn = undefined;
  }

  _safeUpdate() {
    try {
      this._update();
    } catch (e) {
      console.error("house-weather-card: render failed", e);
      this._showMessage(`house-weather-card: ${(e && e.message) || e}`, "warning");
    }
  }

  _update() {
    const now = Date.now();
    const data = model(this._hass, this._config, this._forecasts, now);
    const dark = !!(this._hass && this._hass.themes && this._hass.themes.darkMode);
    const sig = JSON.stringify([data, dark]);
    if (sig !== this._signature) {
      this._signature = sig;
      this._render(data, dark);
    }
    // The time is not part of the signature: a new minute changes only this text
    if (this._clock) {
      const text = timeText(now, this._hass);
      if (this._clock.textContent !== text) this._clock.textContent = text;
    }
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
  }

  _shell(dark) {
    const root = this.shadowRoot;
    root.innerHTML = "";
    this._clock = undefined;
    const style = el("style");
    style.textContent = STYLE;
    root.appendChild(style);
    const card = el("ha-card");
    card.style.setProperty("--hw-cold", dark ? "#64b5f6" : "#1e88e5");
    card.style.setProperty("--hw-rain", dark ? "#9fa8da" : "#5c6bc0");
    card.style.setProperty("--hw-sun", "var(--warning-color, #ffa600)");
    card.style.setProperty("--hw-good", "var(--success-color, #43a047)");
    root.appendChild(card);
    return card;
  }

  _showMessage(text, cls) {
    this._signature = "";
    const card = this._shell(false);
    card.appendChild(el("div", cls, text));
  }

  _highLow(parent, n) {
    if (n.hi) parent.appendChild(el("span", "hi", `↑ ${n.hi}`));
    if (n.lo) parent.appendChild(el("span", "lo", `↓ ${n.lo}`));
  }

  _render(data, dark) {
    const card = this._shell(dark);
    if (data.hint) {
      card.appendChild(el("div", "hint-empty", data.hint));
      return;
    }
    if (data.title) card.appendChild(el("div", "head", data.title));

    const n = data.now;
    if (n.missing) {
      card.appendChild(el("div", "hint-empty", n.missing));
    } else {
      const now = card.appendChild(el("div", "now"));
      now.appendChild(icon(n.icon, n.cls));
      const main = now.appendChild(el("div", "now-main"));
      if (n.clock) {
        const top = main.appendChild(el("div", "now-top"));
        top.appendChild(el("div", "now-temp", n.temp));
        if (n.hi || n.lo) this._highLow(top.appendChild(el("div", "hilo")), n);
      } else {
        main.appendChild(el("div", "now-temp", n.temp));
      }
      main.appendChild(el("div", "now-cond", n.cond));
      if (n.meta) main.appendChild(el("div", "now-meta", n.meta));
      if (n.clock) {
        const side = now.appendChild(el("div", "now-side with-clock"));
        this._clock = side.appendChild(el("div", "clock"));
        if (n.sun) {
          const sun = side.appendChild(el("div", "sun-times"));
          for (const s of [["mdi:weather-sunset-up", n.sun.up], ["mdi:weather-sunset-down", n.sun.down]]) {
            const st = sun.appendChild(el("div", "sun-time"));
            st.appendChild(icon(s[0]));
            st.appendChild(el("span", "", s[1]));
          }
        }
      } else if (n.loc || n.hi || n.lo) {
        const side = now.appendChild(el("div", "now-side"));
        if (n.loc) side.appendChild(el("div", "loc", n.loc));
        this._highLow(side, n);
      }
      now.addEventListener("click", () => this._moreInfo(n.entity));
    }

    if (data.strip.length) {
      const hours = card.appendChild(el("div", "hours"));
      for (const s of data.strip) {
        const h = hours.appendChild(el("div", s.in ? "h in" : "h"));
        h.appendChild(el("div", "t", s.label));
        h.appendChild(icon(s.icon));
        h.appendChild(el("div", "tmp", s.temp));
        const bar = h.appendChild(el("div", "bar"));
        const fill = bar.appendChild(el("span"));
        fill.style.setProperty("width", `${s.bar}%`);
        h.appendChild(el("div", "p", s.rain));
      }
    }

    if (data.days && data.days.length) {
      const ds = card.appendChild(el("div", "days"));
      for (const d of data.days) {
        const c = ds.appendChild(el("div", "d"));
        c.appendChild(el("div", "t", d.label));
        const mid = c.appendChild(el("div", "mid"));
        mid.appendChild(icon(d.icon));
        const mm = mid.appendChild(el("div", "mm"));
        mm.appendChild(el("span", "hi", d.hi));
        mm.appendChild(el("span", "lo", d.lo));
        c.appendChild(el("div", d.dry ? "p dry" : "p", d.rain));
      }
    }

    if (data.section) {
      card.appendChild(el("div", "sep"));
      const sec = card.appendChild(el("div", "sec"));
      sec.appendChild(el("span", "", data.section));
      if (data.badge) sec.appendChild(el("span", "badge", data.badge));
    }

    for (const b of data.blocks) {
      const kid = card.appendChild(el("div", "kid"));
      const head = kid.appendChild(el("div", "kid-head"));
      head.appendChild(el("span", "kid-name", b.name));
      head.appendChild(el("span", "kid-where", b.where));
      if (b.note) {
        kid.appendChild(el("div", "kid-note", b.note));
      } else {
        if (b.say) kid.appendChild(el("div", "kid-say", b.say));
        const tiles = kid.appendChild(el("div", "tiles"));
        for (const tile of b.tiles) {
          const tl = tiles.appendChild(el("div", `tile ${tile.cls}`));
          tl.appendChild(icon(tile.icon));
          tl.appendChild(el("span", "", tile.label));
        }
        const why = kid.appendChild(el("div", "kid-why"));
        for (const part of b.why) why.appendChild(el(part.bold ? "b" : "span", "", part.text));
      }
      kid.addEventListener("click", () => this._moreInfo(b.entity));
    }
  }
}

// -------------------------------------------------------------------- editor

const TIME_KEYS = ["school_from", "school_to", "family_from", "family_to"];

class HouseWeatherCardEditor extends HTMLElement {
  constructor() {
    super();
    this._config = {};
  }

  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    this._ensureForm();
  }

  async _ensureForm() {
    if (customElements.get("ha-form")) return;
    // ha-form is loaded lazily by HA; loading the editor of a built-in card pulls it in.
    try {
      const helpers = await window.loadCardHelpers();
      const card = await helpers.createCardElement({ type: "button", entity: "sun.sun" });
      if (card && card.constructor && card.constructor.getConfigElement) {
        await card.constructor.getConfigElement();
      }
    } catch (e) {
      /* ignore – the form will appear once ha-form is defined */
    }
    await customElements.whenDefined("ha-form");
    this._render();
  }

  _schema() {
    const t = strings(this._hass).editor;
    const weather = { entity: { filter: [{ domain: "weather" }] } };
    const time = { time: {} };
    const kids = list(this._config.kids);
    const n = Math.min(MAX_KIDS, kids.length + 1);
    const schema = [
      { name: "weather_entity", selector: weather },
      { type: "grid", name: "", schema: [{ name: "location", selector: { text: {} } }, { name: "title", selector: { text: {} } }] },
      {
        name: "forecast",
        selector: { select: { mode: "dropdown", options: FORECAST_MODES.map((m) => ({ value: m, label: t[`forecast_${m}`] })) } },
      },
      { name: "show_clock", selector: { boolean: {} } },
      { name: "show_advice", selector: { boolean: {} } },
      { type: "grid", name: "", schema: [{ name: "school_from", selector: time }, { name: "school_to", selector: time }] },
    ];
    for (let i = 0; i < n; i++) {
      const k = kids[i];
      schema.push({
        type: "expandable",
        name: `kid${i}`,
        title: k ? (k.name || fmt(t.kid, { n: i + 1 })) : t.kid_new,
        schema: [
          { type: "grid", name: "", schema: [{ name: "name", selector: { text: {} } }, { name: "kid_location", selector: { text: {} } }] },
          { name: "kid_weather", selector: weather },
          { type: "grid", name: "", schema: [{ name: "from", selector: time }, { name: "to", selector: time }] },
        ],
      });
    }
    schema.push(
      { name: "free_day_entity", selector: { entity: {} } },
      { name: "free_day_state", selector: { text: {} } },
      { type: "grid", name: "", schema: [{ name: "family_from", selector: time }, { name: "family_to", selector: time }] },
      {
        type: "expandable",
        name: "thresholds",
        title: t.thresholds,
        schema: Object.keys(THRESHOLDS).map((k) => ({ name: k, selector: { number: { mode: "box", step: k === "rain_amount" ? 0.1 : 1 } } })),
      }
    );
    return schema;
  }

  _render() {
    if (!this._hass || !customElements.get("ha-form")) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => strings(this._hass).editor[s.name] || s.title || s.name;
      this._form.addEventListener("value-changed", (ev) => this._onFormValue(ev.detail.value));
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    const data = { ...this._config };
    delete data.kids;
    data.thresholds = { ...THRESHOLDS, ...(this._config.thresholds || {}) };
    TIME_KEYS.forEach((k) => {
      if (data[k] === undefined) data[k] = DEFAULTS[k];
    });
    if (data.free_day_state === undefined) data.free_day_state = DEFAULTS.free_day_state;
    if (data.show_advice === undefined) data.show_advice = true;
    if (data.show_clock === undefined) data.show_clock = false;
    if (data.forecast === undefined) data.forecast = "hourly";
    list(this._config.kids).forEach((k, i) => {
      data[`kid${i}`] = { name: k.name, kid_location: k.location, kid_weather: k.weather_entity, from: k.from, to: k.to };
    });
    this._form.data = data;
  }

  _onFormValue(value) {
    const config = {};
    const kids = [];
    Object.keys(value).forEach((k) => {
      const m = /^kid(\d+)$/.exec(k);
      if (m) {
        const v = value[k] || {};
        const kid = { name: v.name, weather_entity: v.kid_weather, location: v.kid_location, from: v.from, to: v.to };
        Object.keys(kid).forEach((x) => {
          if (kid[x] === undefined || kid[x] === null || kid[x] === "") delete kid[x];
        });
        if (Object.keys(kid).length) kids[parseInt(m[1], 10)] = kid;
      } else {
        config[k] = value[k];
      }
    });
    const ordered = kids.filter(Boolean);
    if (ordered.length) config.kids = ordered;
    else delete config.kids;
    // Drop defaults so the YAML stays short
    TIME_KEYS.forEach((k) => {
      if (config[k] !== undefined && parseTime(config[k]) === parseTime(DEFAULTS[k])) delete config[k];
    });
    if (config.free_day_state === DEFAULTS.free_day_state) delete config.free_day_state;
    if (config.show_advice !== false) delete config.show_advice;
    if (config.show_clock !== true) delete config.show_clock;
    if (FORECAST_MODES.indexOf(config.forecast) <= 0) delete config.forecast;
    if (config.thresholds) {
      const th = {};
      Object.keys(THRESHOLDS).forEach((k) => {
        const v = num(config.thresholds[k]);
        if (v !== undefined && v !== THRESHOLDS[k]) th[k] = v;
      });
      if (Object.keys(th).length) config.thresholds = th;
      else delete config.thresholds;
    }
    for (const k of Object.keys(config)) {
      const v = config[k];
      if (v === "" || v === undefined || v === null || (Array.isArray(v) && !v.length)) delete config[k];
    }
    if (this._config.type) config.type = this._config.type;
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }
}

if (!customElements.get("house-weather-card")) customElements.define("house-weather-card", HouseWeatherCard);
if (!customElements.get("house-weather-card-editor")) {
  customElements.define("house-weather-card-editor", HouseWeatherCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "house-weather-card")) {
  window.customCards.push({
    type: "house-weather-card",
    name: "House Weather Card",
    description: "Today's weather and what the kids should wear at school: hat, scarf, gloves, umbrella",
    preview: true,
    documentationURL: "https://github.com/yannick80/ha-house-weather-card",
  });
}

console.info(`%c house-weather-card %c ${VERSION} `, "color:#fff;background:#555;font-weight:700", "color:#555;background:#eee");

// Test hook: only active when evaluated with a CommonJS-style `module` (node tests)
if (typeof module !== "undefined" && module && module.exports) {
  module.exports = {
    HouseWeatherCard: HouseWeatherCard,
    HouseWeatherCardEditor: HouseWeatherCardEditor,
    advise: advise,
    hourOf: hourOf,
    isFreeDay: isFreeDay,
    days: days,
    model: model,
    parseTime: parseTime,
    sentence: sentence,
    thresholdsOf: thresholdsOf,
    timeText: timeText,
    wantedForecasts: wantedForecasts,
    windChill: windChill,
    STRINGS: STRINGS,
  };
}
})();
