// Card tests: `node --test tests/*.mjs` – no npm dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../dist/house-weather-card.js", import.meta.url), "utf8");

// ------------------------------------------------------------ minimal DOM stub

class FakeEl {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.className = "";
    this._text = "";
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    const props = {};
    this.style = { setProperty: (k, v) => (props[k] = v), getPropertyValue: (k) => props[k] || "", _props: props };
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  set innerHTML(v) { this.children = []; this._text = ""; }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === "class") this.className = String(v); }
  getAttribute(k) { return this.attributes[k]; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  click() { (this.listeners.click || []).forEach((fn) => fn({})); }
  appendChild(c) { this.children.push(c); return c; }
  matches(sel) {
    if (sel.startsWith(".")) return sel.slice(1).split(".").every((c) => this.className.split(" ").includes(c));
    return this.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => n.children.forEach((c) => { if (c.matches(sel)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

// Local times on 2026-11-27 (a Friday) and 2026-11-28 (a Saturday)
const FRI = (h, m = 0) => new Date(2026, 10, 27, h, m).getTime();
const SAT = (h, m = 0) => new Date(2026, 10, 28, h, m).getTime();
const NOW = FRI(6, 50);

function makeContext(extra = {}) {
  const registry = new Map();
  class HTMLElement {
    constructor() { this.dispatched = []; this.children = []; }
    attachShadow() { this.shadowRoot = new FakeEl("#shadow"); return this.shadowRoot; }
    dispatchEvent(ev) { this.dispatched.push(ev); return true; }
    appendChild(c) { this.children.push(c); return c; }
  }
  const D = class extends Date {};
  D.now = () => ctx.__now;
  const ctx = {
    __now: NOW,
    console: { info() {}, error(...a) { ctx.__errors.push(a); }, warn() {} },
    __errors: [],
    HTMLElement,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    customElements: {
      get: (t) => registry.get(t),
      define: (t, c) => { if (registry.has(t)) throw new Error(`already defined: ${t}`); registry.set(t, c); },
      whenDefined: () => new Promise(() => {}),
    },
    document: {
      createElement: (t) => { const C = registry.get(t); return C ? new C() : new FakeEl(t); },
      createElementNS: (ns, t) => new FakeEl(t),
    },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    Intl, Date: D, Math, JSON, Number, String, Object, Array, Promise, Error, RegExp, Set, parseFloat, parseInt, isFinite,
    ...extra,
  };
  ctx.window = ctx;
  return vm.createContext(ctx);
}

function loadCard(extra = {}) {
  const ctx = makeContext({ module: { exports: {} }, ...extra });
  vm.runInContext(SOURCE, ctx, { filename: "house-weather-card.js" });
  return ctx;
}

const plain = (v) => JSON.parse(JSON.stringify(v));
const flush = () => new Promise((r) => setImmediate(r));

// ------------------------------------------------------------ mock hass

function mkHass(opts = {}) {
  const lang = opts.lang || "de";
  const w = (state, attrs = {}) => ({
    state,
    attributes: { temperature_unit: "°C", wind_speed_unit: "km/h", precipitation_unit: "mm", supported_features: 3, ...attrs },
  });
  const hass = {
    locale: { language: lang }, language: lang,
    themes: { darkMode: false },
    states: {
      "weather.home": w("rainy", { friendly_name: "Forecast Home", temperature: 3, apparent_temperature: 0, wind_speed: 18 }),
      "weather.school_a": w("rainy", { friendly_name: "Bensheim", temperature: 2 }),
      "weather.school_b": w("cloudy", { friendly_name: "Darmstadt", temperature: 4, supported_features: 1 }),
      "binary_sensor.schulfrei": { state: "off", attributes: {} },
      ...(opts.states || {}),
    },
  };
  return hass;
}

// hourly entries from `start` (ms): [temp, pop, condition, extra]
function hourly(start, rows) {
  return rows.map(([temperature, pop, condition, extra = {}], i) => ({
    datetime: new Date(start + i * 3600000).toISOString(),
    temperature,
    precipitation_probability: pop,
    condition: condition || "cloudy",
    ...extra,
  }));
}

const COLD_WET = () => hourly(FRI(6), [
  [2, 60, "rainy"], [1, 80, "rainy"], [1, 70, "rainy"], [3, 60], [4, 90, "pouring"], [5, 70], [5, 50], [6, 30],
  [6, 30], [6, 20], [5, 10], [4, 10], [3, 10], [3, 10], [2, 0],
]);
const MILD_DRY = () => hourly(FRI(6), [
  [11, 0, "sunny"], [11, 0, "sunny"], [13, 0, "sunny"], [15, 0, "sunny"], [17, 0, "sunny"], [18, 0, "sunny"],
  [19, 0, "partlycloudy"], [20, 0, "partlycloudy"], [21, 5, "partlycloudy"], [21, 10], [20, 10], [19, 80, "rainy"], [17, 90, "rainy"],
]);

const CONFIG = {
  weather_entity: "weather.home",
  free_day_entity: "binary_sensor.schulfrei",
  kids: [
    { name: "Lena", weather_entity: "weather.school_a", location: "Bensheim" },
    { name: "Jonas", weather_entity: "weather.school_b" },
  ],
};

// ------------------------------------------------------------ old WebViews

test("card evaluates as a classic script in one shared context, twice", () => {
  const ctx = makeContext();
  vm.runInContext(SOURCE, ctx);
  vm.runInContext(SOURCE, ctx);
  assert.ok(ctx.customElements.get("house-weather-card"));
  assert.ok(ctx.customElements.get("house-weather-card-editor"));
  assert.equal(ctx.window.customCards.filter((c) => c.type === "house-weather-card").length, 1);
});

test("source uses no syntax newer than ES2019", () => {
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const forbidden = [
    [/\?\.(?!\d)/, "optional chaining ?."],
    [/\?\?/, "nullish coalescing ??"],
    [/(\|\||&&)=/, "logical assignment"],
    [/\.at\(/, ".at()"],
    [/\.replaceAll\(/, "replaceAll"],
    [/\.replaceChildren\(/, "replaceChildren"],
    [/this\.#\w|^\s*(static\s+)?#\w+\s*[=(;]/m, "#private class members"],
    [/\(\?<[=!]/, "regex lookbehind"],
  ];
  for (const [re, name] of forbidden) assert.doesNotMatch(code, re, `forbidden syntax: ${name}`);
});

test("whole file is wrapped in its own function scope", () => {
  const code = SOURCE.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "").trim();
  assert.match(code, /^\(function \(\) \{/);
  assert.match(code, /\}\)\(\);$/);
});

test("every color-mix() has a plain fallback right before it, no gap/inset", () => {
  const lines = SOURCE.split(";").map((s) => s.trim());
  lines.forEach((l, i) => {
    if (!/background:\s*color-mix/.test(l)) return;
    assert.match(lines[i - 1], /background:\s*rgba?\(/, `missing fallback before: ${l}`);
  });
  assert.doesNotMatch(SOURCE, /[\s{;]gap\s*:/);
  assert.doesNotMatch(SOURCE, /[\s{;]inset\s*:/);
});

// ------------------------------------------------------------ helpers

test("times, wind chill and units", () => {
  const { parseTime, windChill, hourOf } = loadCard().module.exports;
  assert.deepEqual(["07:00", "7:30", "16:00:00", "x", undefined].map((v) => parseTime(v)), [420, 450, 960, undefined, undefined]);
  assert.equal(parseTime("bad", "07:00"), 420);
  assert.equal(windChill(15, 30), 15, "no wind chill above 10 °C");
  assert.equal(windChill(5, 3), 5, "no wind chill in calm air");
  assert.ok(Math.abs(windChill(0, 20) - -5.2) < 0.1);
  const h = hourOf(
    { datetime: "2026-11-27T07:00:00Z", temperature: 41, wind_speed: 10, precipitation: 0.1, condition: "rainy" },
    { temp: "°F", wind: "m/s", precip: "in" }
  );
  assert.equal(h.temp, 41);
  assert.equal(h.tempC, 5);
  assert.equal(h.windK, 36);
  assert.ok(Math.abs(h.precipMm - 2.54) < 1e-9);
  assert.ok(h.feelsC < 2, "wind chill applies when there is no apparent temperature");
  assert.ok(Math.abs(h.feels - (h.feelsC * 9) / 5 - 32) < 1e-9, "feels like shown in °F");
  assert.equal(hourOf({ datetime: "x" }, {}), undefined);
});

test("advice: cold and wet, mild, spring, wind, sun, thresholds", () => {
  const { advise, thresholdsOf } = loadCard().module.exports;
  const th = thresholdsOf({});
  const H = (tempC, extra = {}) => ({ t: 0, tempC, temp: tempC, feelsC: tempC, cond: "cloudy", ...extra });
  assert.deepEqual(plain(advise([H(1, { pop: 80 }), H(5)], th).tiles), ["beanie", "scarf", "gloves", "winter_jacket", "umbrella"]);
  assert.deepEqual(plain(advise([H(4), H(7)], th).tiles), ["beanie", "scarf", "winter_jacket"]);
  assert.deepEqual(plain(advise([H(11), H(13)], th).tiles), ["jacket"]);
  assert.deepEqual(plain(advise([H(11), H(22)], th).tiles), ["jacket", "tshirt"]);
  assert.deepEqual(plain(advise([H(18), H(23)], th).tiles), ["tshirt"]);
  assert.deepEqual(plain(advise([H(12, { pop: 60, windK: 45 })], th).tiles), ["jacket", "raincoat"]);
  assert.deepEqual(plain(advise([H(20, { cond: "sunny" }), H(27, { cond: "sunny" })], th).tiles), ["tshirt", "sun"]);
  assert.equal(advise([H(20, { cond: "sunny", night: true }), H(27, { cond: "sunny", night: true })], th).tiles.indexOf("sun"), -1);
  // Feels like counts, not the air temperature
  assert.deepEqual(plain(advise([H(9, { feelsC: 4 })], th).tiles), ["beanie", "scarf", "winter_jacket"]);
  // Probability below the threshold: dry, even with a rainy symbol
  assert.equal(advise([H(12, { pop: 30, cond: "rainy" })], th).wet, false);
  // No probability: precipitation amount, then the condition
  assert.equal(advise([H(12, { precipMm: 0.3 })], th).wet, true);
  assert.equal(advise([H(12, { precipMm: 0.1 }), H(12, { precipMm: 0.1 })], th).wet, false);
  assert.equal(advise([H(12, { cond: "pouring" })], th).wet, true);
  assert.equal(advise([H(0, { cond: "snowy" })], th).snow, true);
  assert.equal(advise([], th), undefined);
  // Own thresholds
  const own = thresholdsOf({ thresholds: { beanie: 12, rain_probability: "20" } });
  assert.equal(own.beanie, 12);
  assert.equal(own.rain_probability, 20);
  assert.deepEqual(plain(advise([H(11, { pop: 25 })], own).tiles), ["beanie", "jacket", "umbrella"]);
});

test("sunscreen follows the UV index when the forecast has one", () => {
  const { advise, thresholdsOf, hourOf } = loadCard().module.exports;
  const th = thresholdsOf({});
  assert.equal(th.uv, 3);
  const H = (tempC, extra = {}) => ({ t: 0, tempC, temp: tempC, feelsC: tempC, cond: "cloudy", ...extra });
  const sun = (hs, t) => advise(hs, t || th).tiles.indexOf("sun") >= 0;
  assert.equal(hourOf({ datetime: "2026-06-01T10:00:00Z", temperature: 20, uv_index: 6 }, {}).uv, 6);
  // UV 3 or more asks for sunscreen, also when it is cool, cloudy or showery
  assert.equal(sun([H(14, { uv: 2 }), H(16, { uv: 4 })]), true);
  assert.equal(sun([H(18, { uv: 5, pop: 60, cond: "rainy" })]), true);
  // Below 3: no sunscreen, even when sunny and hot
  assert.equal(sun([H(27, { cond: "sunny", uv: 2 }), H(29, { cond: "sunny", uv: 2 })]), false);
  // Night hours do not count
  assert.equal(sun([H(20, { uv: 5, night: true }), H(20, { uv: 1 })]), false);
  // The strongest hour is kept for the reason
  assert.equal(advise([H(14, { uv: 4 }), H(16, { uv: 7 })], th).uv.uv, 7);
  // Without any UV value: sunny, dry and 25 °C as before
  assert.equal(sun([H(20, { cond: "sunny" }), H(27, { cond: "sunny" })]), true);
  assert.equal(advise([H(20, { cond: "sunny" })], th).uv, undefined);
  // Own threshold
  assert.equal(sun([H(16, { uv: 4 })], thresholdsOf({ thresholds: { uv: 5 } })), false);
});

test("reason names the UV index when sunscreen is shown", () => {
  const { model } = loadCard().module.exports;
  const hass = mkHass({ states: { "weather.home": { state: "sunny", attributes: { temperature_unit: "°C", wind_speed_unit: "km/h", precipitation_unit: "mm", supported_features: 3, temperature: 15 } } } });
  const uvDay = hourly(SAT(6), [
    [12, 0, "sunny", { uv_index: 0 }], [13, 0, "sunny", { uv_index: 1 }], [14, 0, "sunny", { uv_index: 2 }], [16, 0, "sunny", { uv_index: 3 }],
    [17, 0, "sunny", { uv_index: 4 }], [18, 0, "sunny", { uv_index: 5 }], [18, 0, "sunny", { uv_index: 5 }], [18, 0, "sunny", { uv_index: 4 }],
    [17, 0, "sunny", { uv_index: 3 }], [16, 0, "sunny", { uv_index: 2 }], [15, 0, "sunny", { uv_index: 1 }], [14, 0, "sunny", { uv_index: 0 }],
    [13, 0, "sunny", { uv_index: 0 }], [12, 0, "sunny", { uv_index: 0 }],
  ]);
  const d = plain(model(hass, { weather_entity: "weather.home" }, { "weather.home|hourly": uvDay }, SAT(8)));
  const fam = d.blocks[0];
  assert.ok(fam.tiles.some((t) => t.key === "sun"));
  assert.equal(fam.why.map((p) => p.text).join(""), "Morgens 16° · max. 18° · trocken · UV 5 um 11 Uhr");
  assert.ok(fam.why.some((p) => p.bold && p.text === "5"));
});

test("kid-friendly sentences in German and English", () => {
  const { advise, sentence, thresholdsOf, STRINGS } = loadCard().module.exports;
  const th = thresholdsOf({});
  const H = (tempC, extra = {}) => ({ t: 0, tempC, feelsC: tempC, cond: "cloudy", ...extra });
  const de = (hs) => sentence(advise(hs, th), STRINGS.de);
  assert.equal(de([H(1, { pop: 80 })]), "Sehr kalt und nass – Mütze, Schal und Handschuhe an, Schirm mit!");
  assert.equal(de([H(4, { pop: 60 })]), "Kalt und nass – Mütze und Schal an, Schirm mit!");
  assert.equal(de([H(9)]), "Frisch – Winterjacke an!");
  assert.equal(de([H(9), H(21)]), "Frisch – morgens Winterjacke, später T-Shirt!");
  assert.equal(de([H(12)]), "Frisch – eine Jacke reicht!");
  assert.equal(de([H(11), H(22)]), "Frisch – morgens Jacke, später T-Shirt!");
  assert.equal(de([H(20, { cond: "sunny" }), H(27, { cond: "sunny" })]), "Sonnig und warm – T-Shirt-Wetter, Sonnencreme nicht vergessen!");
  assert.equal(de([H(0, { pop: 60, cond: "snowy" })]), "Sehr kalt mit Schnee – Mütze, Schal und Handschuhe an, Schirm mit!");
  assert.equal(sentence(advise([H(4, { pop: 60 })], th), STRINGS.en), "Cold and wet – hat and scarf on, take an umbrella!");
});

test("free days: own sensor, its state, weekend fallback", () => {
  const { isFreeDay } = loadCard().module.exports;
  const hass = mkHass();
  const cfg = { free_day_entity: "binary_sensor.schulfrei" };
  assert.equal(isFreeDay(hass, cfg, FRI(7)), false);
  hass.states["binary_sensor.schulfrei"].state = "on";
  assert.equal(isFreeDay(hass, cfg, FRI(7)), true);
  // A workday sensor: "off" means no school
  hass.states["binary_sensor.workday"] = { state: "off", attributes: {} };
  assert.equal(isFreeDay(hass, { free_day_entity: "binary_sensor.workday", free_day_state: "off" }, FRI(7)), true);
  // Without a sensor (or while it is unavailable): Saturday and Sunday
  assert.equal(isFreeDay(hass, {}, FRI(7)), false);
  assert.equal(isFreeDay(hass, {}, SAT(7)), true);
  hass.states["binary_sensor.schulfrei"].state = "unavailable";
  assert.equal(isFreeDay(hass, cfg, SAT(7)), true);
});

test("forecast subscriptions follow the supported features", () => {
  const { wantedForecasts } = loadCard().module.exports;
  const hass = mkHass();
  hass.states["weather.hourly_only"] = { state: "sunny", attributes: { supported_features: 2 } };
  assert.deepEqual(plain(wantedForecasts(hass, CONFIG)), ["weather.home|hourly", "weather.home|daily", "weather.school_a|hourly", "weather.school_b|daily"]);
  assert.deepEqual(plain(wantedForecasts(hass, { weather_entity: "weather.hourly_only", kids: [{ name: "x" }] })), ["weather.hourly_only|hourly"]);
  assert.deepEqual(plain(wantedForecasts(hass, {})), []);
});

// ------------------------------------------------------------ model

function fc(overrides = {}) {
  return {
    "weather.home|hourly": COLD_WET(),
    "weather.home|daily": [{ datetime: new Date(FRI(0)).toISOString(), temperature: 6, templow: 1, condition: "rainy" }],
    "weather.school_a|hourly": COLD_WET(),
    "weather.school_b|daily": [{ datetime: new Date(FRI(0)).toISOString(), temperature: 7, templow: 3, precipitation_probability: 60, condition: "rainy" }],
    ...overrides,
  };
}

test("school day: weather now, strip, one block per kid with the 7–16 window", () => {
  const { model } = loadCard().module.exports;
  const d = plain(model(mkHass(), CONFIG, fc(), NOW));
  assert.equal(d.now.temp, "3°");
  assert.equal(d.now.cond, "Regen");
  assert.equal(d.now.meta, "gefühlt 0° · Regen 60 % · Wind 18 km/h");
  assert.equal(d.now.loc, "Zuhause");
  assert.equal(d.now.hi, "6°");
  assert.equal(d.now.lo, "1°");
  assert.equal(d.now.cls, "rain");
  assert.equal(d.section, "Was ziehe ich heute an?");
  assert.equal(d.badge, "");
  // strip: 6, 8, … in 2-hour steps, max probability of each slot, school hours marked
  assert.deepEqual(d.strip.map((s) => s.label), ["6", "8", "10", "12", "14", "16", "18"]);
  assert.deepEqual(d.strip.map((s) => s.rain), ["80 %", "70 %", "90 %", "50 %", "30 %", "", ""]);
  assert.deepEqual(d.strip.map((s) => s.in), [false, true, true, true, true, false, false]);
  assert.equal(d.blocks.length, 2);
  const [lena, jonas] = d.blocks;
  assert.equal(lena.name, "Lena");
  assert.equal(lena.where, "Bensheim · 7–16 Uhr");
  assert.deepEqual(lena.tiles.map((t) => t.key), ["beanie", "scarf", "gloves", "winter_jacket", "umbrella"]);
  assert.deepEqual(lena.tiles.map((t) => t.label), ["Mütze", "Schal", "Handschuhe", "Winterjacke", "Schirm"]);
  assert.equal(lena.say, "Sehr kalt und nass – Mütze, Schal und Handschuhe an, Schirm mit!");
  assert.equal(lena.why.map((p) => p.text).join(""), "Schulweg 1° · max. 6° · Regen 90 % um 10 Uhr");
  assert.deepEqual(lena.why.filter((p) => p.bold).map((p) => p.text), ["1°", "6°", "90 %"]);
  // Jonas' place only has a daily forecast: low in the morning, high later
  assert.equal(jonas.where, "Darmstadt · 7–16 Uhr");
  assert.deepEqual(jonas.tiles.map((t) => t.key), ["beanie", "scarf", "winter_jacket", "umbrella"]);
});

test("rain after school does not ask for an umbrella", () => {
  const { model } = loadCard().module.exports;
  const d = plain(model(mkHass(), { weather_entity: "weather.home", kids: [{ name: "Lena" }] }, fc({ "weather.home|hourly": MILD_DRY() }), NOW));
  const lena = d.blocks[0];
  assert.equal(lena.where, "Zuhause · 7–16 Uhr");
  assert.deepEqual(lena.tiles.map((t) => t.key), ["jacket", "tshirt"]);
  assert.match(lena.why.map((p) => p.text).join(""), /trocken$/);
  // with school until 18:00 the rain at 17:00 counts
  const late = plain(model(mkHass(), { weather_entity: "weather.home", school_to: "18:00", kids: [{ name: "Lena" }] }, fc({ "weather.home|hourly": MILD_DRY() }), NOW));
  assert.ok(late.blocks[0].tiles.some((t) => t.key === "umbrella"));
  // and so does a per-kid time
  const kid = plain(model(mkHass(), { weather_entity: "weather.home", kids: [{ name: "Lena", to: "18:00" }] }, fc({ "weather.home|hourly": MILD_DRY() }), NOW));
  assert.match(kid.blocks[0].where, /7–18 Uhr/);
  assert.ok(kid.blocks[0].tiles.some((t) => t.key === "umbrella"));
});

test("free day: one family block from the weather at home, 9–19", () => {
  const { model } = loadCard().module.exports;
  const hass = mkHass();
  hass.states["binary_sensor.schulfrei"].state = "on";
  const d = plain(model(hass, CONFIG, fc(), NOW));
  assert.equal(d.section, "Was ziehen wir heute an?");
  assert.equal(d.badge, "Schulfrei");
  assert.equal(d.blocks.length, 1);
  assert.equal(d.blocks[0].name, "Familie");
  assert.equal(d.blocks[0].where, "Zuhause · 9–19 Uhr");
  assert.equal(d.blocks[0].entity, "weather.home");
  assert.match(d.blocks[0].why.map((p) => p.text).join(""), /^Morgens /);
  assert.deepEqual(d.strip.map((s) => s.in), [false, false, true, true, true, true, true]);
  // Saturday without a sensor is free too
  const sat = plain(model(mkHass(), { weather_entity: "weather.home", kids: CONFIG.kids }, fc(), SAT(8)));
  assert.equal(sat.badge, "Schulfrei");
  // No kids configured: the family block every day, without the badge
  const none = plain(model(mkHass(), { weather_entity: "weather.home" }, fc(), NOW));
  assert.equal(none.blocks[0].name, "Familie");
  assert.equal(none.badge, "");
});

test("during school: remaining hours; after school: the next three hours from now", () => {
  const { model } = loadCard().module.exports;
  const cfg = { weather_entity: "weather.home", kids: [{ name: "Lena" }] };
  const text = (blk) => blk.why.map((p) => p.text).join("");
  // just after 7 it is still the way to school
  assert.match(text(plain(model(mkHass(), cfg, fc(), FRI(7, 40))).blocks[0]), /^Schulweg /);
  // at noon the forecast starts at 12:00 – only the rest of the school day counts
  const noonFc = fc({ "weather.home|hourly": COLD_WET().slice(6) });
  const noon = plain(model(mkHass(), cfg, noonFc, FRI(12, 10)));
  assert.match(text(noon.blocks[0]), /^Jetzt /);
  assert.equal(noon.blocks[0].where, "Zuhause · 7–16 Uhr");
  // after school: advice for now (this hour and the next two), never "over"
  const eveFc = fc({ "weather.home|hourly": COLD_WET().slice(12) });
  const eve = plain(model(mkHass(), cfg, eveFc, FRI(18, 30)));
  assert.equal(eve.blocks[0].note, "");
  assert.equal(eve.blocks[0].where, "Zuhause · jetzt");
  assert.deepEqual(eve.blocks[0].tiles.map((t) => t.key), ["beanie", "scarf", "gloves", "winter_jacket"]);
  assert.equal(eve.blocks[0].say, "Sehr kalt – Mütze, Schal und Handschuhe an!");
  assert.equal(text(eve.blocks[0]), "Jetzt 3° · trocken");
  assert.deepEqual(eve.strip.map((s) => [s.label, s.in]), [["18", true], ["20", true]]);
  // rain at 17:00 does not count for school, but right after school it does
  const dry = fc({ "weather.home|hourly": MILD_DRY() });
  assert.ok(!plain(model(mkHass(), cfg, dry, FRI(15, 10))).blocks[0].tiles.some((t) => t.key === "umbrella"));
  const after = plain(model(mkHass(), cfg, dry, FRI(16, 30))).blocks[0];
  assert.ok(after.tiles.some((t) => t.key === "umbrella"));
  assert.equal(text(after), "Jetzt 20° · Regen 90 % um 18 Uhr");
  // the family block does the same after 19:00
  const hass = mkHass();
  hass.states["binary_sensor.schulfrei"].state = "on";
  const fam = plain(model(hass, CONFIG, eveFc, FRI(19, 30))).blocks[0];
  assert.equal(fam.where, "Zuhause · jetzt");
  assert.ok(fam.tiles.length);
  // no forecast hours left at all: a note, not an empty block
  const none = plain(model(mkHass(), cfg, fc({ "weather.home|hourly": COLD_WET().slice(0, 3) }), FRI(18, 30))).blocks[0];
  assert.equal(none.note, "Keine Vorhersage für diese Zeit.");
});

test("loading, missing entities, no weather entity", () => {
  const { model } = loadCard().module.exports;
  const loading = plain(model(mkHass(), CONFIG, {}, NOW));
  assert.equal(loading.blocks[0].note, "Vorhersage wird geladen …");
  assert.deepEqual(loading.strip, []);
  assert.equal(loading.now.temp, "3°");
  const missing = plain(model(mkHass(), { weather_entity: "weather.home", kids: [{ name: "X", weather_entity: "weather.nope" }] }, fc(), NOW));
  assert.equal(missing.blocks[0].note, "Wetter-Entität nicht gefunden: weather.nope");
  const noHome = plain(model(mkHass(), { weather_entity: "weather.gone" }, {}, NOW));
  assert.equal(noHome.now.missing, "Wetter-Entität nicht gefunden: weather.gone");
  assert.match(plain(model(mkHass(), {}, {}, NOW)).hint, /Wetter-Entität/);
});

test("precipitation amount when there is no probability, °F and English", () => {
  const { model } = loadCard().module.exports;
  const hass = mkHass({ lang: "en" });
  Object.assign(hass.states["weather.home"].attributes, { temperature_unit: "°F", temperature: 37, apparent_temperature: undefined, wind_speed: 11, wind_speed_unit: "mph" });
  const rows = hourly(FRI(6), Array.from({ length: 12 }, (_, i) => [37 + i, undefined, i === 3 ? "rainy" : "cloudy", { precipitation: i === 3 ? 0.04 : 0 }]));
  rows.forEach((r) => delete r.precipitation_probability);
  hass.states["weather.home"].attributes.precipitation_unit = "in";
  const d = plain(model(hass, { weather_entity: "weather.home", kids: [{ name: "Lena", location: "School" }] }, { "weather.home|hourly": rows }, NOW));
  assert.equal(d.section, "What should I wear today?");
  assert.equal(d.blocks[0].where, "School · 7 am–4 pm");
  assert.ok(d.blocks[0].tiles.some((t) => t.key === "umbrella"), "1 mm counts as rain");
  assert.match(d.blocks[0].why.map((p) => p.text).join(""), /^Way to school 38° · max\. 46° · rain 0\.04 in from 9 AM$/);
  assert.match(d.now.meta, /^feels like 29° · wind 11 mph$/);
});

// ------------------------------------------------------------ card

function mockConnection() {
  const conn = { subs: [], unsubscribed: [] };
  conn.subscribeMessage = (cb, msg) => {
    conn.subs.push({ cb, msg });
    return Promise.resolve(() => conn.unsubscribed.push(msg.entity_id + "|" + msg.forecast_type));
  };
  return conn;
}

function snapshot(card) {
  const r = card.shadowRoot;
  const all = (s) => r.querySelectorAll(s);
  return {
    text: r.textContent,
    kids: all(".kid").map((k) => ({
      name: k.querySelector(".kid-name").textContent,
      say: k.querySelector(".kid-say") ? k.querySelector(".kid-say").textContent : "",
      note: k.querySelector(".kid-note") ? k.querySelector(".kid-note").textContent : "",
      tiles: k.querySelectorAll(".tile").map((t) => t.textContent),
      el: k,
    })),
    hours: all(".h").length,
    now: r.querySelector(".now"),
    warning: r.querySelector(".warning") && r.querySelector(".warning").textContent,
  };
}

test("card subscribes to forecasts, renders them and unsubscribes", async () => {
  const ctx = loadCard();
  const Card = ctx.customElements.get("house-weather-card");
  const card = new Card();
  const conn = mockConnection();
  const hass = { ...mkHass(), connection: conn };
  card.setConfig(CONFIG);
  card.connectedCallback();
  card.hass = hass;
  assert.deepEqual(conn.subs.map((s) => plain(s.msg)), [
    { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: "weather.home" },
    { type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: "weather.home" },
    { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: "weather.school_a" },
    { type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: "weather.school_b" },
  ]);
  let s = snapshot(card);
  assert.deepEqual(s.kids.map((k) => k.note), ["Vorhersage wird geladen …", "Vorhersage wird geladen …"]);
  const data = fc();
  conn.subs.forEach((sub) => sub.cb({ type: sub.msg.forecast_type, forecast: data[`${sub.msg.entity_id}|${sub.msg.forecast_type}`] }));
  s = snapshot(card);
  assert.equal(s.hours, 7);
  assert.deepEqual(s.kids[0].tiles, ["Mütze", "Schal", "Handschuhe", "Winterjacke", "Schirm"]);
  assert.equal(s.kids[0].say, "Sehr kalt und nass – Mütze, Schal und Handschuhe an, Schirm mit!");
  // a new hass object with the same entities does not subscribe again
  card.hass = { ...hass };
  assert.equal(conn.subs.length, 4);
  card.disconnectedCallback();
  await flush();
  assert.equal(conn.unsubscribed.length, 4);
});

test("tap on the weather or a kid opens more-info", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig(CONFIG);
  card.hass = mkHass();
  const s = snapshot(card);
  s.now.click();
  s.kids[1].el.click();
  assert.deepEqual(card.dispatched.map((e) => e.detail.entityId), ["weather.home", "weather.school_b"]);
});

test("names are set as text, never parsed as HTML", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig({ weather_entity: "weather.home", kids: [{ name: "<img src=x onerror=alert(1)>" }] });
  card.hass = mkHass();
  assert.equal(snapshot(card).kids[0].name, "<img src=x onerror=alert(1)>");
});

test("render errors are shown inside the card", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig(CONFIG);
  const hass = mkHass();
  Object.defineProperty(hass, "states", { get() { throw new Error("boom"); } });
  card.hass = hass;
  assert.match(snapshot(card).warning, /boom/);
});

test("invalid config is rejected, empty config is fine", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  assert.throws(() => card.setConfig("x"), /Invalid/);
  assert.throws(() => card.setConfig({ weather_entity: "sensor.x" }), /weather entity/);
  assert.throws(() => card.setConfig({ kids: "Lena" }), /list/);
  assert.throws(() => card.setConfig({ kids: [{ weather_entity: "sensor.x" }] }), /entry 1/);
  card.setConfig({});
  card.hass = mkHass();
  assert.match(card.shadowRoot.textContent, /Wetter-Entität/);
  const stub = ctx.customElements.get("house-weather-card").getStubConfig(mkHass());
  assert.equal(stub.weather_entity, "weather.home");
});

test("show_advice: false shows only the weather now and the hour strip", () => {
  const { model, wantedForecasts } = loadCard().module.exports;
  const cfg = { ...CONFIG, show_advice: false };
  const d = plain(model(mkHass(), cfg, fc(), NOW));
  assert.equal(d.now.temp, "3°");
  assert.equal(d.strip.length, 7);
  assert.deepEqual(d.strip.map((s) => s.in), [false, false, false, false, false, false, false], "no window in bold");
  assert.deepEqual(d.blocks, []);
  assert.equal(d.section, "");
  assert.equal(d.badge, "");
  // also on a free day: no badge
  assert.equal(plain(model(mkHass(), cfg, fc(), SAT(8))).badge, "");
  // only the home forecasts are subscribed
  assert.deepEqual(plain(wantedForecasts(mkHass(), cfg)), ["weather.home|hourly", "weather.home|daily"]);
  // rendered card: no separator, no section, no blocks
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig(cfg);
  card._forecasts = fc();
  card.hass = mkHass();
  const r = card.shadowRoot;
  assert.ok(r.querySelector(".now"));
  assert.equal(r.querySelectorAll(".h").length, 7);
  assert.equal(r.querySelectorAll(".kid").length, 0);
  assert.equal(r.querySelector(".sec"), null);
  assert.equal(r.querySelector(".sep"), null);
  assert.equal(card.getCardSize(), 4);
});

test("grid and layout options", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  assert.deepEqual(plain(card.getGridOptions()), { columns: 12, min_columns: 6, rows: "auto" });
  card.setConfig(CONFIG);
  assert.equal(card.getCardSize(), 8);
});

// ------------------------------------------------------------ editor

test("editor maps kids to expandable groups and drops defaults", () => {
  const ctx = loadCard();
  const Editor = ctx.customElements.get("house-weather-card-editor");
  const ed = new Editor();
  ed.setConfig({ type: "custom:house-weather-card", ...CONFIG });
  ed._hass = mkHass();
  const titles = plain(ed._schema()).filter((s) => s.type === "expandable").map((s) => s.title);
  assert.deepEqual(titles, ["Lena", "Jonas", "Kind hinzufügen", "Schwellen"]);
  ed._onFormValue({
    weather_entity: "weather.home",
    school_from: "07:00:00",
    school_to: "15:30:00",
    free_day_entity: "binary_sensor.schulfrei",
    free_day_state: "on",
    kid0: { name: "Lena", kid_weather: "weather.school_a", kid_location: "Bensheim" },
    kid1: { name: "", kid_weather: "" },
    kid2: { name: "Mia", from: "08:00:00" },
    show_advice: true,
    thresholds: { beanie: 8, scarf: 6, rain_probability: 40 },
  });
  const cfg = plain(ed.dispatched[0].detail.config);
  assert.deepEqual(cfg, {
    weather_entity: "weather.home",
    school_to: "15:30:00",
    free_day_entity: "binary_sensor.schulfrei",
    kids: [
      { name: "Lena", weather_entity: "weather.school_a", location: "Bensheim" },
      { name: "Mia", from: "08:00:00" },
    ],
    thresholds: { scarf: 6 },
    type: "custom:house-weather-card",
  });
  assert.ok(plain(ed._schema()).some((x) => x.name === "show_advice" && x.selector.boolean));
  ed._onFormValue({ weather_entity: "weather.home", show_advice: false });
  assert.equal(plain(ed.dispatched[1].detail.config).show_advice, false);
});

// ------------------------------------------------------------ forecast option

const DAILY5 = () => [
  [FRI(0), 6, 1, 80, "rainy"], [SAT(0), 4, 0, 30, "cloudy"], [SAT(24), 2, -2, 65, "snowy-rainy"],
  [SAT(48), 5, -1, 10, "partlycloudy"], [SAT(72), 6, -3, 0, "sunny"], [SAT(96), 7, 0, 5, "sunny"],
].map(([t, temperature, templow, pop, condition]) => ({
  datetime: new Date(t).toISOString(), temperature, templow, precipitation_probability: pop, condition,
}));

test("forecast: daily shows five days instead of the hour strip", () => {
  const { model } = loadCard().module.exports;
  const cfg = { weather_entity: "weather.home", show_advice: false, forecast: "daily" };
  const d = plain(model(mkHass(), cfg, fc({ "weather.home|daily": DAILY5() }), NOW));
  assert.deepEqual(d.strip, []);
  assert.equal(d.days.length, 5);
  assert.deepEqual(d.days[0], { label: "Heute", icon: "mdi:weather-rainy", hi: "6°", lo: "1°", rain: "80 %", dry: false });
  assert.equal(d.days[1].label, "Sa");
  assert.equal(d.days[2].icon, "mdi:weather-snowy-rainy");
  assert.equal(d.days[2].lo, "−2°");
  assert.equal(d.days[4].rain, "0 %");
  assert.equal(d.days[4].dry, true);
  // high and low stand in the today column, not beside the weather now
  assert.equal(d.now.hi, "");
  assert.equal(d.now.lo, "");
  assert.equal(d.now.loc, "");
  assert.equal(d.now.daily, undefined);
  // English weekday
  const en = plain(model(mkHass({ lang: "en" }), cfg, fc({ "weather.home|daily": DAILY5() }), NOW));
  assert.deepEqual(en.days.map((x) => x.label), ["Today", "Sat", "Sun", "Mon", "Tue"]);
});

test("forecast: daily skips past days and works with advice", () => {
  const { model } = loadCard().module.exports;
  const past = [{ datetime: new Date(FRI(0) - 24 * 3600000).toISOString(), temperature: 9, templow: 5, condition: "sunny" }];
  const d = plain(model(mkHass(), { ...CONFIG, forecast: "daily" }, fc({ "weather.home|daily": past.concat(DAILY5()) }), NOW));
  assert.equal(d.days[0].label, "Heute");
  assert.equal(d.days[0].hi, "6°");
  assert.equal(d.blocks.length, 2, "advice blocks stay");
  assert.equal(d.now.loc, "Zuhause", "location stays with advice");
});

test("forecast: daily without a daily forecast is made from the hours", () => {
  const { model } = loadCard().module.exports;
  const cfg = { weather_entity: "weather.home", show_advice: false, forecast: "daily" };
  const d = plain(model(mkHass(), cfg, { "weather.home|hourly": COLD_WET() }, NOW));
  assert.equal(d.days.length, 1);
  assert.deepEqual(d.days[0], { label: "Heute", icon: "mdi:weather-cloudy", hi: "6°", lo: "1°", rain: "90 %", dry: false });
});

test("forecast: none shows only the weather now", () => {
  const { model } = loadCard().module.exports;
  const cfg = { weather_entity: "weather.home", show_advice: false, forecast: "none" };
  const d = plain(model(mkHass(), cfg, fc(), NOW));
  assert.deepEqual(d.strip, []);
  assert.deepEqual(d.days, []);
  assert.equal(d.now.hi, "6°", "high and low stay beside the weather now");
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig(cfg);
  card._forecasts = fc();
  card.hass = mkHass();
  assert.equal(card.shadowRoot.querySelectorAll(".h").length, 0);
  assert.equal(card.shadowRoot.querySelectorAll(".d").length, 0);
  assert.equal(card.getCardSize(), 2);
});

test("forecast: daily renders day columns and the default stays hourly", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig({ weather_entity: "weather.home", show_advice: false, forecast: "daily" });
  card._forecasts = fc({ "weather.home|daily": DAILY5() });
  card.hass = mkHass();
  const r = card.shadowRoot;
  assert.equal(r.querySelectorAll(".d").length, 5);
  assert.equal(r.querySelectorAll(".h").length, 0);
  assert.equal(r.querySelector(".now-side"), null);
  assert.equal(r.querySelectorAll(".p.dry").length, 1);
  assert.equal(card.getCardSize(), 3);
  const { model } = ctx.module.exports;
  assert.equal(plain(model(mkHass(), CONFIG, fc(), NOW)).strip.length, 7);
  assert.throws(() => card.setConfig({ forecast: "weekly" }), /hourly, daily or none/);
});

test("editor offers the forecast choice and drops the default", () => {
  const ctx = loadCard();
  const ed = new (ctx.customElements.get("house-weather-card-editor"))();
  ed.setConfig({ type: "custom:house-weather-card", weather_entity: "weather.home" });
  ed._hass = mkHass();
  const f = plain(ed._schema()).filter((x) => x.name === "forecast")[0];
  assert.deepEqual(f.selector.select.options.map((o) => o.label), ["Stunden", "5 Tage", "Keine"]);
  ed._onFormValue({ weather_entity: "weather.home", forecast: "hourly" });
  assert.equal(plain(ed.dispatched[0].detail.config).forecast, undefined);
  ed._onFormValue({ weather_entity: "weather.home", forecast: "daily" });
  assert.equal(plain(ed.dispatched[1].detail.config).forecast, "daily");
});

// ------------------------------------------------------------ clock

const SUN = () => ({ "sun.sun": { state: "below_horizon", attributes: {
  next_rising: new Date(FRI(7, 56)).toISOString(), next_setting: new Date(FRI(16, 27)).toISOString(),
} } });
const CLOCK_CFG = { ...CONFIG, show_clock: true };

function clockCard(cfg = CLOCK_CFG, hass = mkHass({ states: SUN() }), extra = {}) {
  const ctx = loadCard(extra);
  const card = new (ctx.customElements.get("house-weather-card"))();
  card.setConfig(cfg);
  card._forecasts = fc();
  card.hass = hass;
  return { ctx, card, r: card.shadowRoot };
}

test("time format follows the Home Assistant profile, then the language", () => {
  const { timeText } = loadCard().module.exports;
  const hass = (language, time_format) => ({ language, locale: { language, time_format } });
  assert.equal(timeText(FRI(7, 5), hass("de", "language")), "7:05");
  assert.equal(timeText(FRI(16, 27), hass("de")), "16:27");
  assert.equal(timeText(FRI(0, 3), hass("de", "24")), "0:03");
  assert.equal(timeText(FRI(16, 27), hass("en", "language")), "4:27 PM");
  assert.equal(timeText(FRI(16, 27), hass("en", "24")), "16:27");
  assert.equal(timeText(FRI(0, 3), hass("de", "12")), "12:03 AM");
  assert.equal(timeText(FRI(12, 0), hass("de", "12")), "12:00 PM");
});

test("show_clock: clock and sun times top right, high and low beside the temperature", () => {
  const { r } = clockCard();
  assert.equal(r.querySelector(".clock").textContent, "6:50");
  assert.deepEqual(r.querySelectorAll(".sun-time").map((e) => e.textContent), ["7:56", "16:27"]);
  assert.deepEqual(r.querySelector(".sun-times").querySelectorAll("ha-icon").map((e) => e.getAttribute("icon")),
    ["mdi:weather-sunset-up", "mdi:weather-sunset-down"]);
  assert.equal(r.querySelector(".now-main").querySelector(".hi").textContent, "↑ 6°");
  assert.equal(r.querySelector(".now-main").querySelector(".lo").textContent, "↓ 1°");
  assert.equal(r.querySelector(".now-side").querySelector(".hi"), null);
  assert.equal(r.querySelector(".loc"), null, "no place name while the clock is on");
});

test("the clock is off by default and the old corner stays", () => {
  const { r } = clockCard(CONFIG);
  assert.equal(r.querySelector(".clock"), null);
  assert.equal(r.querySelector(".sun-times"), null);
  assert.equal(r.querySelector(".loc").textContent, "Zuhause");
  assert.equal(r.querySelector(".now-side").querySelector(".hi").textContent, "↑ 6°");
});

test("without sun.sun or with broken times only the clock shows", () => {
  assert.equal(clockCard(CLOCK_CFG, mkHass()).r.querySelector(".clock").textContent, "6:50");
  assert.equal(clockCard(CLOCK_CFG, mkHass()).r.querySelector(".sun-times"), null);
  const bad = mkHass({ states: { "sun.sun": { state: "unavailable", attributes: { next_rising: "x" } } } });
  assert.equal(clockCard(CLOCK_CFG, bad).r.querySelector(".sun-times"), null);
});

test("the clock also shows with forecast: daily and without advice", () => {
  const { r } = clockCard({ weather_entity: "weather.home", show_advice: false, forecast: "daily", show_clock: true });
  assert.equal(r.querySelector(".clock").textContent, "6:50");
  assert.equal(r.querySelector(".now").querySelector(".hi"), null, "the today column has high and low");
});

test("the clock ticks on the minute and only its text changes", () => {
  const timers = [];
  const { ctx, card, r } = clockCard(CLOCK_CFG, undefined, {
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
  });
  ctx.__now = FRI(6, 50) + 42000;
  card.connectedCallback();
  assert.ok(timers[0].ms >= 18000 && timers[0].ms < 19000, `next minute, not ${timers[0].ms} ms`);
  const el = r.querySelector(".clock");
  ctx.__now = FRI(6, 51) + 50;
  timers[0].fn();
  assert.equal(r.querySelector(".clock"), el, "the card was not rebuilt");
  assert.equal(el.textContent, "6:51");
  assert.equal(timers.length, 2, "the next tick is scheduled");
});

test("a card that comes back on screen shows the right time at once", () => {
  const { ctx, card, r } = clockCard();
  ctx.__now = FRI(7, 30);
  card.connectedCallback();
  assert.equal(r.querySelector(".clock").textContent, "7:30");
});

test("editor offers the clock switch and drops the default", () => {
  const ctx = loadCard();
  const ed = new (ctx.customElements.get("house-weather-card-editor"))();
  ed.setConfig({ weather_entity: "weather.home" });
  ed._hass = mkHass();
  assert.ok(plain(ed._schema()).some((x) => x.name === "show_clock" && x.selector.boolean));
  ed._onFormValue({ weather_entity: "weather.home", show_clock: true });
  assert.equal(plain(ed.dispatched[0].detail.config).show_clock, true);
  ed._onFormValue({ weather_entity: "weather.home", show_clock: false });
  assert.equal("show_clock" in plain(ed.dispatched[1].detail.config), false);
});
