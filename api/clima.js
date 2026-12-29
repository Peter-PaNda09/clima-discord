// src/weather.ts
var WeatherError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
  status;
};
function normalize(s = "") {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
}
var uf = {
  ac: "Acre",
  al: "Alagoas",
  ap: "Amap\xE1",
  am: "Amazonas",
  ba: "Bahia",
  ce: "Cear\xE1",
  df: "Distrito Federal",
  es: "Esp\xEDrito Santo",
  go: "Goi\xE1s",
  ma: "Maranh\xE3o",
  mt: "Mato Grosso",
  ms: "Mato Grosso do Sul",
  mg: "Minas Gerais",
  pa: "Par\xE1",
  pb: "Para\xEDba",
  pr: "Paran\xE1",
  pe: "Pernambuco",
  pi: "Piau\xED",
  rj: "Rio de Janeiro",
  rn: "Rio Grande do Norte",
  rs: "Rio Grande do Sul",
  ro: "Rond\xF4nia",
  rr: "Roraima",
  sc: "Santa Catarina",
  sp: "S\xE3o Paulo",
  se: "Sergipe",
  to: "Tocantins"
};
async function getJSON(url) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(7500),
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return await response.json();
  } catch (error) {
    console.error("Falha Open-Meteo:", url.hostname, error instanceof Error ? error.message : "erro");
    throw new WeatherError(502, "O servi\xE7o meteorol\xF3gico est\xE1 indispon\xEDvel. Tente novamente em instantes.");
  }
}
function parseCity(raw) {
  const city = (raw ?? "").trim().replace(/\s+/g, " ");
  if (city.length < 2) throw new WeatherError(400, "Informe uma cidade. Exemplo: Florian\xF3polis, SC.");
  if (city.length > 100) throw new WeatherError(400, "O nome da cidade deve ter at\xE9 100 caracteres.");
  const parts = city.split(",").map((s) => s.trim());
  if (parts.length > 3 || parts.some((s) => !s)) throw new WeatherError(400, "Use Cidade ou Cidade, Estado.");
  return { name: parts[0], qualifiers: parts.slice(1) };
}
function selectLocation(results, name, qualifiers) {
  return results.filter((l) => qualifiers.every((q) => {
    const query = normalize(q);
    const region = normalize(uf[query] || q);
    return [normalize(l.admin1), normalize(l.country), normalize(l.country_code)].some((value) => value === query || value === region);
  })).map((location, index) => ({
    location,
    score: (normalize(location.name) === normalize(name) ? 1e3 : 0) + (location.country_code === "BR" ? 100 : 0) - index
  })).sort((a, b) => b.score - a.score)[0]?.location;
}
async function lookupCity(raw) {
  const { name, qualifiers } = parseCity(raw);
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name, count: "100", language: "pt", format: "json" }).toString();
  if (qualifiers.some((q) => Object.hasOwn(uf, normalize(q)) || normalize(q) === "brasil" || normalize(q) === "br"))
    url.searchParams.set("countryCode", "BR");
  const data = await getJSON(url);
  const location = selectLocation(data.results ?? [], name, qualifiers);
  if (!location) throw new WeatherError(404, "Cidade n\xE3o encontrada. Confira o nome ou informe tamb\xE9m o estado.");
  return location;
}
async function fetchWeather(location) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,precipitation,rain,showers",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "5",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm"
  }).toString();
  const weather = await getJSON(url);
  if (!weather.current || !weather.daily || !Array.isArray(weather.daily.time) || weather.daily.time.length < 5)
    throw new WeatherError(502, "A previs\xE3o retornou dados incompletos. Tente novamente.");
  return weather;
}
async function getReport(city) {
  const location = await lookupCity(city);
  return { location, weather: await fetchWeather(location) };
}
function describeWeather(code, isDay = 1) {
  if (code === 0) return { description: "C\xE9u limpo", kind: isDay ? "sun" : "moon" };
  if (code === 1 || code === 2) return { description: "Parcialmente nublado", kind: isDay ? "partly" : "partly-night" };
  if (code === 3) return { description: "Encoberto", kind: "cloud" };
  if (code === 45 || code === 48) return { description: "Neblina", kind: "fog" };
  if (code !== null && [51, 53, 55, 56, 57].includes(code)) return { description: "Garoa", kind: "rain" };
  if (code !== null && [61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { description: "Chuva", kind: "rain" };
  if (code !== null && [71, 73, 75, 77, 85, 86].includes(code)) return { description: "Neve", kind: "snow" };
  if (code !== null && [95, 96, 99].includes(code)) return { description: "Trovoadas", kind: "storm" };
  return { description: "Sem informa\xE7\xE3o", kind: "unknown" };
}
var rounded = (n, unit = "") => typeof n === "number" && Number.isFinite(n) ? Math.round(n) + unit : "\u2014";
var weekday = (date, index) => index === 0 ? "Hoje" : index === 1 ? "Amanh\xE3" : new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(/* @__PURE__ */ new Date(date + "T12:00:00Z")).replace(".", "");

// src/card.tsx
import { ImageResponse } from "@vercel/og";

// src/appearance.ts
var HOT_THRESHOLD = 32;
var COLD_THRESHOLD = 10;
var HEAVY_RAIN_THRESHOLD_MM_H = 10;
var CARD_WIDTH = 760;
var CARD_HEIGHT = 826;
var layouts = {
  padrao: { width: CARD_WIDTH, height: CARD_HEIGHT },
  compacto: { width: CARD_WIDTH, height: 520 },
  meme: { width: CARD_WIDTH, height: CARD_HEIGHT }
};
var palettes = {
  dia: { bg: "#102B49", end: "#195879", panel: "#234967", hero: "#1D4160", edge: "#426984", text: "#F7FCFF", muted: "#C9DEEA", accent: "#FFD46E", iconCloud: "#F1F8FF", iconShade: "#B4CEE6", sun: "#FFD15B", rain: "#7FD1FF" },
  calor: { bg: "#381A26", end: "#853D28", panel: "#613A35", hero: "#552C2E", edge: "#A9614C", text: "#FFF8F1", muted: "#F4D2BD", accent: "#FFBA77", iconCloud: "#FFF0DC", iconShade: "#EDB89F", sun: "#FFD15A", rain: "#B9DEFF" },
  frio: { bg: "#122C45", end: "#265C80", panel: "#284D69", hero: "#1E405E", edge: "#527FA0", text: "#F5FAFF", muted: "#C8E1F1", accent: "#9DE5FF", iconCloud: "#F3FAFF", iconShade: "#B3D6EF", sun: "#FFDE82", rain: "#86D6FF" },
  chuva: { bg: "#132834", end: "#2D545D", panel: "#294955", hero: "#203D49", edge: "#507580", text: "#F5FCFC", muted: "#BFD8D9", accent: "#91E1D8", iconCloud: "#E9F7F7", iconShade: "#9FC6CB", sun: "#FFCC6D", rain: "#7BE0E8" },
  nublado: { bg: "#252C3E", end: "#47596E", panel: "#35445A", hero: "#303D51", edge: "#657687", text: "#F7FAFF", muted: "#C4D0DE", accent: "#B6D9FF", iconCloud: "#E7F0F8", iconShade: "#B2C6D8", sun: "#FFD581", rain: "#91C8F3" },
  noite: { bg: "#11162C", end: "#2D365B", panel: "#253354", hero: "#202B4A", edge: "#4A5A7D", text: "#F4F6FF", muted: "#C5CEE8", accent: "#C5C5FF", iconCloud: "#DCE6FF", iconShade: "#95AAD5", sun: "#FFDB7A", rain: "#8EC7FF" },
  tempestade: { bg: "#241B3A", end: "#4C3D66", panel: "#3A3052", hero: "#322747", edge: "#75618D", text: "#FCF7FF", muted: "#D7CDE9", accent: "#E1B7FF", iconCloud: "#E4DDF6", iconShade: "#AA9EC5", sun: "#FFD376", rain: "#B7BCFF" },
  escuro: { bg: "#111B2B", end: "#1B2D45", panel: "#26394F", hero: "#1D2E43", edge: "#47617A", text: "#F6F8FF", muted: "#C1D1E4", accent: "#9CCBFF", iconCloud: "#E1EDF9", iconShade: "#A8C1DB", sun: "#FFCE65", rain: "#80BFFF" },
  claro: { bg: "#E9F0F8", end: "#D4E4F3", panel: "#F9FCFF", hero: "#F4FAFF", edge: "#A4BCD1", text: "#142E49", muted: "#415D75", accent: "#1C608C", iconCloud: "#C6D9E9", iconShade: "#829EB8", sun: "#C27612", rain: "#287EAF" }
};
var defaultOptions = { layout: "padrao", theme: "auto", memes: true, bucket: "" };
function parseOptions(params) {
  const requestedLayout = params.get("layout") ?? "padrao";
  const requestedTheme = params.get("tema") ?? "auto";
  const layout = Object.hasOwn(layouts, requestedLayout) ? requestedLayout : "padrao";
  const theme = Object.hasOwn(palettes, requestedTheme) ? requestedTheme : "auto";
  return { layout, theme, memes: params.get("memes") !== "off", bucket: (params.get("v") ?? "").slice(0, 80) };
}
function temperatureCategory(temp) {
  if (typeof temp !== "number" || !Number.isFinite(temp)) return;
  if (temp >= HOT_THRESHOLD) return "calor";
  if (temp <= COLD_THRESHOLD) return "frio";
}
function validAmount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function rainIntensity(report) {
  const c = report.weather.current;
  const { kind } = describeWeather(c.weather_code, c.is_day ?? 1);
  if (kind === "snow") return;
  const interval = c.interval ?? 900;
  if (!Number.isFinite(interval) || interval <= 0 || interval > 3600) return;
  let amount;
  if (validAmount(c.rain) && validAmount(c.showers)) amount = c.rain + c.showers;
  else if ((kind === "rain" || kind === "storm") && validAmount(c.precipitation)) amount = c.precipitation;
  else if (validAmount(c.rain) || validAmount(c.showers)) amount = (validAmount(c.rain) ? c.rain : 0) + (validAmount(c.showers) ? c.showers : 0);
  if (amount !== void 0) return amount * 3600 / interval;
}
function memeCategories(report) {
  const categories2 = [];
  const temperature = temperatureCategory(report.weather.current.temperature_2m);
  if (temperature) categories2.push(temperature);
  if ((rainIntensity(report) ?? 0) >= HEAVY_RAIN_THRESHOLD_MM_H) categories2.push("chuva");
  return categories2;
}
function automaticTheme(report) {
  const c = report.weather.current;
  const { kind } = describeWeather(c.weather_code, c.is_day ?? 1);
  if (kind === "storm") return "tempestade";
  const category = temperatureCategory(c.temperature_2m);
  if (category) return category;
  if (kind === "snow") return "frio";
  if (kind === "rain") return "chuva";
  if (c.is_day === 0) return "noite";
  if (kind === "cloud" || kind === "fog") return "nublado";
  if (kind === "unknown") return "escuro";
  return "dia";
}
function selectTheme(report, options) {
  return options.theme === "auto" ? automaticTheme(report) : options.theme;
}

// src/memes.ts
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
var MAX_BYTES = 2 * 1024 * 1024;
var MAX_SIDE = 4096;
var MAX_PIXELS = 12e6;
var MAX_FILES = 24;
function jpegSize(data) {
  if (data.length < 4 || data[0] !== 255 || data[1] !== 216 || data[2] !== 255 || data[data.length - 2] !== 255 || data[data.length - 1] !== 217) return;
  let offset = 2;
  const sof = /* @__PURE__ */ new Set([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207]);
  while (offset < data.length) {
    if (data[offset++] !== 255) return;
    while (offset < data.length && data[offset] === 255) offset++;
    const marker = data[offset++];
    if (marker === 218 || marker === 217 || marker === 0) return;
    if (marker === 1 || marker >= 208 && marker <= 216) continue;
    if (offset + 2 > data.length) return;
    const length = data.readUInt16BE(offset);
    if (length < 2 || offset + length > data.length) return;
    if (sof.has(marker)) {
      if (length < 8) return;
      return { width: data.readUInt16BE(offset + 5), height: data.readUInt16BE(offset + 3) };
    }
    offset += length;
  }
}
function imageInfo(data) {
  if (data.length > MAX_BYTES) return;
  let info;
  if (data.length >= 45 && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" && data.toString("ascii", 12, 16) === "IHDR" && data.subarray(-12).toString("hex") === "0000000049454e44ae426082") {
    info = { mime: "image/png", width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  } else {
    const size = jpegSize(data);
    if (size) info = { mime: "image/jpeg", ...size };
  }
  if (info && info.width > 0 && info.height > 0 && info.width <= MAX_SIDE && info.height <= MAX_SIDE && info.width * info.height <= MAX_PIXELS) return info;
}
function toMemeAsset(data, filename) {
  const info = imageInfo(data);
  if (info) return { src: `data:${info.mime};base64,${data.toString("base64")}`, filename, width: info.width, height: info.height };
}
function orderedMemes(files, report, category, options) {
  if (!files.length) return [];
  const bucket = options.bucket || String(Math.floor(Date.now() / 6e5));
  const seed = createHash("sha256").update(`${report.location.id}:${category}:${bucket}`).digest().readUInt32BE(0) % files.length;
  return [...files.slice(seed), ...files.slice(0, seed)];
}
function fitMeme(image, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
  return { width: Math.max(1, Math.round(image.width * scale)), height: Math.max(1, Math.round(image.height * scale)) };
}
async function loadMeme(report, options, root = join(process.cwd(), "assets", "memes")) {
  if (!options.memes) return;
  for (const category of memeCategories(report)) {
    try {
      const dir = join(root, category);
      const files = (await readdir(dir, { withFileTypes: true })).filter((entry) => entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name)).map((entry) => entry.name).sort().slice(0, MAX_FILES);
      if (!files.length) continue;
      for (const filename of orderedMemes(files, report, category, options)) {
        const path = join(dir, filename);
        try {
          const file = await stat(path);
          if (file.size < 4 || file.size > MAX_BYTES) continue;
          const data = await readFile(path);
          const asset = toMemeAsset(data, filename);
          if (asset) return asset;
        } catch {
        }
      }
    } catch {
    }
  }
}

// src/card.tsx
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
var flex = { display: "flex", boxSizing: "border-box" };
var col = { ...flex, flexDirection: "column" };
var row = { ...flex, flexDirection: "row" };
function WeatherIcon({ kind, p, size = 100 }) {
  const sunny = kind === "sun", night = kind === "moon";
  const sun = /* @__PURE__ */ jsxs("g", { children: [
    /* @__PURE__ */ jsx("circle", { cx: "62", cy: "31", r: "17", fill: p.sun }),
    /* @__PURE__ */ jsx("circle", { cx: "62", cy: "31", r: "11", fill: "#FFF0B6", opacity: "0.55" }),
    [0, 45, 90, 135, 180, 225, 270, 315].map((a) => /* @__PURE__ */ jsx("line", { x1: "62", y1: "6", x2: "62", y2: "0", stroke: p.sun, strokeWidth: "3.5", strokeLinecap: "round", transform: `rotate(${a} 62 31)` }, a))
  ] });
  const moon = /* @__PURE__ */ jsxs("g", { children: [
    /* @__PURE__ */ jsx("path", { d: "M67 7C48 12 43 35 57 48C70 60 88 52 93 37C75 43 61 23 67 7Z", fill: "#E1E7FF" }),
    /* @__PURE__ */ jsx("path", { d: "M78 13L80 19L86 21L80 23L78 29L76 23L70 21L76 19Z", fill: "#FAE6AD" }),
    /* @__PURE__ */ jsx("circle", { cx: "92", cy: "10", r: "2.5", fill: "#FAE6AD" })
  ] });
  const cloud = /* @__PURE__ */ jsxs("g", { children: [
    /* @__PURE__ */ jsx("path", { d: "M17 65C1 65 3 44 18 40C20 21 43 17 55 36C70 28 88 42 88 53C88 62 80 69 71 69H18Z", fill: p.iconShade }),
    /* @__PURE__ */ jsx("path", { d: "M18 59C9 59 6 46 20 42C22 23 43 21 54 40C66 33 82 41 83 52C83 59 77 63 69 63H20Z", fill: p.iconCloud }),
    /* @__PURE__ */ jsx("path", { d: "M19 49C22 35 37 30 46 41", fill: "none", stroke: "#FFFFFF", opacity: ".36", strokeWidth: "3.5", strokeLinecap: "round" })
  ] });
  return /* @__PURE__ */ jsxs("svg", { width: size, height: size, viewBox: "0 0 100 100", xmlns: "http://www.w3.org/2000/svg", children: [
    sunny ? /* @__PURE__ */ jsx("g", { transform: "translate(-12 19)", children: sun }) : null,
    night ? /* @__PURE__ */ jsx("g", { transform: "translate(-15 14)", children: moon }) : null,
    kind === "partly" ? sun : null,
    kind === "partly-night" ? moon : null,
    ["partly", "partly-night", "cloud", "fog", "rain", "snow", "storm"].includes(kind) ? cloud : null,
    kind === "fog" ? /* @__PURE__ */ jsxs("g", { stroke: p.iconShade, strokeWidth: "4.5", strokeLinecap: "round", children: [
      /* @__PURE__ */ jsx("path", { d: "M16 78H84" }),
      /* @__PURE__ */ jsx("path", { d: "M25 90H72" })
    ] }) : null,
    kind === "rain" || kind === "storm" ? /* @__PURE__ */ jsxs("g", { stroke: p.rain, strokeWidth: "5", strokeLinecap: "round", children: [
      /* @__PURE__ */ jsx("path", { d: "M25 76L20 87M76 76L71 87" }),
      kind === "rain" ? /* @__PURE__ */ jsx("path", { d: "M51 77L45 92" }) : null
    ] }) : null,
    kind === "storm" ? /* @__PURE__ */ jsx("path", { d: "M51 65L39 82H49L44 98L65 76H54L60 65Z", fill: p.sun }) : null,
    kind === "snow" ? /* @__PURE__ */ jsx("g", { fill: p.iconCloud, children: [25, 50, 75].map((x, i) => /* @__PURE__ */ jsx("g", { transform: `translate(${x} ${i === 1 ? 89 : 80})`, stroke: p.iconCloud, strokeWidth: "2.8", strokeLinecap: "round", children: /* @__PURE__ */ jsx("path", { d: "M-5 0H5M0 -5V5M-3.5 -3.5L3.5 3.5M-3.5 3.5L3.5 -3.5" }) }, x)) }) : null,
    kind === "unknown" ? /* @__PURE__ */ jsxs("g", { stroke: p.muted, strokeWidth: "5", strokeLinecap: "round", children: [
      /* @__PURE__ */ jsx("path", { d: "M31 32A20 20 0 1 1 54 53L50 66", fill: "none" }),
      /* @__PURE__ */ jsx("circle", { cx: "50", cy: "80", r: "2" })
    ] }) : null
  ] });
}
function MetricIcon({ type, p, size }) {
  return /* @__PURE__ */ jsxs("svg", { width: size, height: size, viewBox: "0 0 32 32", fill: "none", stroke: p.accent, strokeWidth: "2.4", strokeLinecap: "round", strokeLinejoin: "round", children: [
    type === "humidity" ? /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M16 3C11 10 6 15 6 21A10 10 0 0 0 26 21C26 15 21 10 16 3Z" }),
      /* @__PURE__ */ jsx("path", { d: "M11 21A5 5 0 0 0 16 26" })
    ] }) : null,
    type === "wind" ? /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M3 11H22A4 4 0 1 0 18 7" }),
      /* @__PURE__ */ jsx("path", { d: "M3 17H27A4 4 0 1 0 23 21" }),
      /* @__PURE__ */ jsx("path", { d: "M6 23H17" })
    ] }) : null,
    type === "rain" ? /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx("path", { d: "M7 17A5 5 0 0 1 6 7A8 8 0 0 1 21 7A5 5 0 1 1 24 17H7Z" }),
      /* @__PURE__ */ jsx("path", { d: "M10 21L7 27M17 21L14 27M24 21L21 27" })
    ] }) : null
  ] });
}
function fit(text, n) {
  return text.length > n ? text.slice(0, n - 1) + "\u2026" : text;
}
function modelLabel(report) {
  const c = report.weather.current;
  const date = c.time?.slice(0, 10).split("-");
  const time = c.time?.split("T")[1]?.slice(0, 5);
  return date?.length === 3 && time ? `Modelo: ${date[2]}/${date[1]} \xE0s ${time} (hora local)` : "Condi\xE7\xF5es atuais";
}
function Header({ report, p, density, isDemo }) {
  const c = report.weather.current, location = report.location;
  const isCompact = density === "compact", isMeme = density === "meme";
  return /* @__PURE__ */ jsxs("div", { style: { ...col, flexShrink: 0, height: isCompact ? 66 : isMeme ? 88 : 108, justifyContent: "center" }, children: [
    /* @__PURE__ */ jsxs("div", { style: { ...row, justifyContent: "space-between", alignItems: "center", fontSize: isCompact ? 14 : 17, fontWeight: 700, color: p.accent }, children: [
      /* @__PURE__ */ jsx("div", { children: "TEMPO AGORA" }),
      /* @__PURE__ */ jsx("div", { style: { fontSize: isCompact ? 13 : 15, color: p.muted }, children: isDemo ? "DEMONSTRA\xC7\xC3O" : c.is_day === 0 ? "NOITE" : "DIA" })
    ] }),
    /* @__PURE__ */ jsx("div", { style: { fontSize: location.name.length > 25 ? isCompact ? 27 : 32 : isCompact ? 32 : isMeme ? 36 : 43, fontWeight: 700, lineHeight: 1.1, marginTop: isCompact ? 2 : 5 }, children: fit(location.name, 38) }),
    /* @__PURE__ */ jsx("div", { style: { fontSize: isCompact ? 16 : 20, color: p.muted, marginTop: 2, lineHeight: 1.1 }, children: fit([location.admin1, location.country].filter(Boolean).join(" \xB7 "), 65) })
  ] });
}
function Hero({ report, p, density, meme }) {
  const c = report.weather.current;
  const cond = describeWeather(c.weather_code, c.is_day ?? 1);
  const compact = density === "compact", large = density === "regular";
  const height = large ? 207 : compact ? 120 : 118, imageHeight = large ? 166 : 94;
  const thumbnail = meme && density !== "meme";
  const fitted = thumbnail ? fitMeme(meme, large ? 239 : 182, imageHeight - 8) : void 0;
  return /* @__PURE__ */ jsxs("div", { style: { ...row, flexShrink: 0, height, alignItems: "center", justifyContent: "space-between", padding: large ? 20 : 12, borderRadius: large ? 25 : 18, border: `1px solid ${p.edge}`, backgroundColor: p.hero }, children: [
    /* @__PURE__ */ jsxs("div", { style: { ...col, flex: 1, minWidth: 0, justifyContent: "center" }, children: [
      /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "flex-start", color: p.text }, children: [
        /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 86 : compact ? 52 : 57, lineHeight: 1, fontWeight: 700 }, children: rounded(c.temperature_2m, "\xB0") }),
        typeof c.temperature_2m === "number" && Number.isFinite(c.temperature_2m) ? /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 27 : 18, fontWeight: 600, color: p.muted, marginTop: large ? 12 : 7, marginLeft: 3 }, children: "C" }) : null
      ] }),
      /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", gap: 4, marginTop: large ? 4 : 2 }, children: [
        thumbnail ? /* @__PURE__ */ jsx(WeatherIcon, { kind: cond.kind, size: large ? 37 : 25, p }) : null,
        /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 25 : 19, fontWeight: 700, lineHeight: 1.08 }, children: cond.description })
      ] }),
      /* @__PURE__ */ jsxs("div", { style: { fontSize: large ? 20 : 16, color: p.muted, marginTop: large ? 5 : 3 }, children: [
        "Sensa\xE7\xE3o de ",
        rounded(c.apparent_temperature, "\xB0C")
      ] })
    ] }),
    thumbnail && fitted ? /* @__PURE__ */ jsx("div", { style: { ...flex, flexShrink: 0, width: fitted.width + 8, height: fitted.height + 8, alignItems: "center", justifyContent: "center", padding: 4, backgroundColor: p.bg, borderRadius: 15, overflow: "hidden" }, children: /* @__PURE__ */ jsx("img", { width: fitted.width, height: fitted.height, src: meme.src, style: { objectFit: "contain", borderRadius: 10 } }) }) : /* @__PURE__ */ jsx("div", { style: { ...flex, flexShrink: 0, width: large ? 248 : 150, height: height - 24, justifyContent: "center", alignItems: "center" }, children: /* @__PURE__ */ jsx(WeatherIcon, { kind: cond.kind, size: large ? 164 : 97, p }) })
  ] });
}
function MemePanel({ meme, p }) {
  const fitted = fitMeme(meme, 682, 228);
  return /* @__PURE__ */ jsx("div", { style: { ...flex, flexShrink: 0, height: 246, padding: 8, backgroundColor: p.hero, border: `1px solid ${p.edge}`, borderRadius: 18, alignItems: "center", justifyContent: "center", overflow: "hidden" }, children: /* @__PURE__ */ jsx("img", { src: meme.src, width: fitted.width, height: fitted.height, style: { objectFit: "contain", borderRadius: 10 } }) });
}
function TallMemePanel({ report, meme, p }) {
  const c = report.weather.current, cond = describeWeather(c.weather_code, c.is_day ?? 1);
  const fitted = fitMeme(meme, 362, 347);
  return /* @__PURE__ */ jsxs("div", { style: { ...row, flexShrink: 0, height: 375, padding: 13, gap: 12, backgroundColor: p.hero, border: `1px solid ${p.edge}`, borderRadius: 18, alignItems: "center" }, children: [
    /* @__PURE__ */ jsxs("div", { style: { ...col, flex: 1, minWidth: 0, height: 347, justifyContent: "center", alignItems: "center", gap: 4 }, children: [
      /* @__PURE__ */ jsx(WeatherIcon, { kind: cond.kind, size: 128, p }),
      /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "flex-start", color: p.text }, children: [
        /* @__PURE__ */ jsx("div", { style: { fontSize: 72, lineHeight: 1, fontWeight: 700 }, children: rounded(c.temperature_2m, "\xB0") }),
        typeof c.temperature_2m === "number" && Number.isFinite(c.temperature_2m) ? /* @__PURE__ */ jsx("div", { style: { fontSize: 24, color: p.muted, marginTop: 11, marginLeft: 3 }, children: "C" }) : null
      ] }),
      /* @__PURE__ */ jsx("div", { style: { fontSize: 22, fontWeight: 700, textAlign: "center" }, children: cond.description }),
      /* @__PURE__ */ jsxs("div", { style: { fontSize: 17, color: p.muted, textAlign: "center" }, children: [
        "Sensa\xE7\xE3o de ",
        rounded(c.apparent_temperature, "\xB0C")
      ] })
    ] }),
    /* @__PURE__ */ jsx("div", { style: { ...flex, flexShrink: 0, width: 362, height: 347, alignItems: "center", justifyContent: "center", borderRadius: 10, overflow: "hidden" }, children: /* @__PURE__ */ jsx("img", { src: meme.src, width: fitted.width, height: fitted.height, style: { objectFit: "contain", borderRadius: 10 } }) })
  ] });
}
function Metrics({ report, p, density }) {
  const c = report.weather.current, d = report.weather.daily, large = density === "regular";
  const data = [
    { type: "humidity", label: "Umidade", value: rounded(c.relative_humidity_2m, "%") },
    { type: "wind", label: "Vento", value: rounded(c.wind_speed_10m, " km/h") },
    { type: "rain", label: "Chuva hoje", value: rounded(d.precipitation_probability_max[0], "%") }
  ];
  return /* @__PURE__ */ jsx("div", { style: { ...row, flexShrink: 0, gap: large ? 10 : 8, height: large ? 104 : density === "meme" ? 76 : 78 }, children: data.map((metric) => /* @__PURE__ */ jsxs("div", { style: { ...col, flex: 1, minWidth: 0, justifyContent: "center", padding: large ? 14 : 10, border: `1px solid ${p.edge}`, borderRadius: large ? 17 : 13, backgroundColor: p.panel, gap: large ? 7 : 3 }, children: [
    /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", gap: 6, color: p.muted, fontSize: large ? 19 : 16 }, children: [
      /* @__PURE__ */ jsx(MetricIcon, { type: metric.type, p, size: large ? 27 : 22 }),
      /* @__PURE__ */ jsx("div", { children: metric.label })
    ] }),
    /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 29 : 24, fontWeight: 700, lineHeight: 1 }, children: metric.value })
  ] }, metric.type)) });
}
function Forecast({ report, p, density }) {
  const d = report.weather.daily, large = density === "regular", compact = density === "compact";
  return /* @__PURE__ */ jsxs("div", { style: { ...col, flexShrink: 0, height: large ? 246 : compact ? 150 : 155, backgroundColor: p.panel, border: `1px solid ${p.edge}`, padding: large ? 18 : 10, borderRadius: large ? 22 : 15, justifyContent: "space-between" }, children: [
    /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", justifyContent: "space-between" }, children: [
      /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 24 : 18, fontWeight: 700 }, children: "Pr\xF3ximos dias" }),
      /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 17 : 14, color: p.muted }, children: "M\xE1x. / M\xEDn. (\xB0C)" })
    ] }),
    /* @__PURE__ */ jsx("div", { style: { ...row, justifyContent: "space-between", alignItems: "center", flex: 1, marginTop: large ? 8 : 2 }, children: d.time.slice(0, 5).map((date, i) => /* @__PURE__ */ jsxs("div", { style: { ...col, width: large ? 126 : 122, alignItems: "center", justifyContent: "center", gap: large ? 7 : 2 }, children: [
      /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 20 : 16, color: p.muted, fontWeight: 600 }, children: weekday(date, i) }),
      /* @__PURE__ */ jsx(WeatherIcon, { kind: describeWeather(d.weather_code[i] ?? null).kind, p, size: large ? 68 : compact ? 38 : 46 }),
      /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", gap: 6 }, children: [
        /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 26 : 20, fontWeight: 700 }, children: rounded(d.temperature_2m_max[i], "\xB0") }),
        /* @__PURE__ */ jsx("div", { style: { fontSize: large ? 23 : 17, color: p.muted }, children: rounded(d.temperature_2m_min[i], "\xB0") })
      ] }),
      /* @__PURE__ */ jsxs("div", { style: { fontSize: large ? 16 : 13, color: p.accent }, children: [
        rounded(d.precipitation_probability_max[i], "%"),
        " chuva"
      ] })
    ] }, date)) })
  ] });
}
function Footer({ report, p, isDemo, density }) {
  return /* @__PURE__ */ jsxs("div", { style: { ...row, flexShrink: 0, marginTop: "auto", height: density === "regular" ? 26 : 24, alignItems: "center", justifyContent: "space-between", fontSize: density === "regular" ? 16 : 14, color: p.muted }, children: [
    /* @__PURE__ */ jsx("div", { children: isDemo ? "Dados fict\xEDcios \xB7 demonstra\xE7\xE3o" : modelLabel(report) }),
    /* @__PURE__ */ jsx("div", { children: "Open-Meteo.com" })
  ] });
}
function renderWeather(report, isDemo = false, options = defaultOptions, meme) {
  const p = palettes[selectTheme(report, options)];
  const density = options.layout === "compacto" ? "compact" : options.layout === "meme" && meme ? "meme" : "regular";
  const size = layouts[options.layout];
  const padding = density === "compact" ? 22 : 30;
  return new ImageResponse(/* @__PURE__ */ jsx("div", { style: { ...col, width: size.width, height: size.height, justifyContent: "center", alignItems: "center", backgroundColor: p.bg, backgroundImage: `linear-gradient(150deg, ${p.bg}, ${p.end})`, fontFamily: "sans-serif", color: p.text }, children: /* @__PURE__ */ jsxs("div", { style: { ...col, width: size.width - 2 * padding, height: size.height - 2 * padding, gap: density === "compact" ? 8 : density === "meme" ? 11 : 14 }, children: [
    /* @__PURE__ */ jsx(Header, { report, p, density, isDemo }),
    density === "meme" && meme && meme.width / meme.height <= 1.15 ? /* @__PURE__ */ jsx(TallMemePanel, { report, meme, p }) : /* @__PURE__ */ jsxs(Fragment, { children: [
      /* @__PURE__ */ jsx(Hero, { report, p, density, meme }),
      density === "meme" && meme ? /* @__PURE__ */ jsx(MemePanel, { meme, p }) : null
    ] }),
    /* @__PURE__ */ jsx(Metrics, { report, p, density }),
    /* @__PURE__ */ jsx(Forecast, { report, p, density }),
    /* @__PURE__ */ jsx(Footer, { report, p, density, isDemo })
  ] }) }), { ...size, headers: { "Cache-Control": isDemo ? "no-store" : "public, max-age=60" } });
}
function renderError(message, options = defaultOptions) {
  const size = layouts[options.layout], p = palettes.escuro;
  return new ImageResponse(/* @__PURE__ */ jsx("div", { style: { ...col, width: "100%", height: "100%", backgroundColor: p.bg, backgroundImage: `linear-gradient(150deg, ${p.bg}, ${p.end})`, justifyContent: "center", alignItems: "center", fontFamily: "sans-serif", color: p.text }, children: /* @__PURE__ */ jsxs("div", { style: { ...col, width: 668, borderLeft: "6px solid #FFBB77", paddingLeft: 22, gap: 14 }, children: [
    /* @__PURE__ */ jsx("div", { style: { fontSize: 24, fontWeight: 700, color: "#FFBB77" }, children: "CLIMA \xB7 AVISO" }),
    /* @__PURE__ */ jsx("div", { style: { fontSize: 31, fontWeight: 700 }, children: message }),
    /* @__PURE__ */ jsx("div", { style: { fontSize: 20, color: p.muted }, children: "Exemplo: !clima Florian\xF3polis, SC" })
  ] }) }), { ...size, headers: { "Cache-Control": "no-store" } });
}

// src/blob-memes.ts
import { get, list } from "@vercel/blob";
var PREFIX = "memes/";
var CATALOG_TTL = 30 * 60 * 1e3;
var IMAGE_TTL = 10 * 60 * 1e3;
var FAIL_TTL = 60 * 1e3;
var MAX_CACHE_BYTES = 8 * 1024 * 1024;
var MAX_CACHE_FILES = 8;
var MAX_DOWNLOADS = 3;
var categories = ["calor", "frio", "chuva"];
async function readBounded(stream, maxBytes = MAX_BYTES) {
  const reader = stream.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        return;
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, length);
  } finally {
    reader.releaseLock();
  }
}
var sdkClient = {
  async list(signal) {
    const result = await list({ prefix: PREFIX, limit: 1e3, abortSignal: signal });
    return result.blobs;
  },
  async read(pathname, signal) {
    const result = await get(pathname, { access: "private", abortSignal: signal });
    if (result?.statusCode !== 200) return;
    if (result.blob.size < 4 || result.blob.size > MAX_BYTES) {
      await result.stream.cancel();
      return;
    }
    return readBounded(result.stream);
  }
};
function allowed(entry, category) {
  const prefix = PREFIX + category + "/";
  if (!entry.pathname.startsWith(prefix) || entry.size < 4 || entry.size > MAX_BYTES || !Number.isFinite(entry.size)) return false;
  const filename = entry.pathname.slice(prefix.length);
  return /^[^/\\]+\.(png|jpe?g)$/i.test(filename);
}
function createBlobMemeLoader(client = sdkClient, now = Date.now) {
  let catalog = [];
  let expires = 0;
  let pending;
  const images = /* @__PURE__ */ new Map();
  const downloads = /* @__PURE__ */ new Map();
  let cacheBytes = 0;
  function remove(key) {
    const item = images.get(key);
    if (item) cacheBytes -= item.bytes;
    images.delete(key);
  }
  async function entries(signal) {
    if (now() < expires) return catalog;
    if (pending) return pending;
    pending = (async () => {
      try {
        const rows = await client.list(signal);
        catalog = categories.flatMap((category) => rows.filter((row2) => allowed(row2, category)).sort((a, b) => a.pathname < b.pathname ? -1 : a.pathname > b.pathname ? 1 : 0).slice(0, MAX_FILES));
        expires = now() + CATALOG_TTL;
        const keys = new Set(catalog.map((x) => x.pathname + "\0" + x.etag));
        for (const key of images.keys()) if (!keys.has(key)) remove(key);
        return catalog;
      } catch {
        catalog = [];
        expires = now() + FAIL_TTL;
        images.clear();
        cacheBytes = 0;
        console.warn("Clima: cat\xE1logo de memes indispon\xEDvel; usando cart\xE3o sem meme.");
        return catalog;
      } finally {
        pending = void 0;
      }
    })();
    return pending;
  }
  async function image(entry, signal) {
    const key = entry.pathname + "\0" + entry.etag;
    const item = images.get(key);
    if (item && now() < item.expires) {
      images.delete(key);
      images.set(key, item);
      return item.asset;
    }
    remove(key);
    const inFlight = downloads.get(key);
    if (inFlight) return inFlight;
    const task = (async () => {
      const data = await client.read(entry.pathname, signal);
      if (!data) return;
      const asset = toMemeAsset(data, entry.pathname.split("/").at(-1));
      if (!asset) return;
      const bytes = Buffer.byteLength(asset.src);
      while (images.size >= MAX_CACHE_FILES || cacheBytes + bytes > MAX_CACHE_BYTES) {
        const oldest = images.keys().next().value;
        if (oldest === void 0) break;
        remove(oldest);
      }
      if (bytes <= MAX_CACHE_BYTES) {
        images.set(key, { asset, expires: now() + IMAGE_TTL, bytes });
        cacheBytes += bytes;
      }
      return asset;
    })();
    downloads.set(key, task);
    try {
      return await task;
    } finally {
      downloads.delete(key);
    }
  }
  return async (report, options) => {
    if (!options.memes) return;
    const wanted = memeCategories(report);
    if (!wanted.length) return;
    const signal = AbortSignal.timeout(5e3);
    const files = await entries(signal);
    for (const category of wanted) {
      let attempts = 0;
      for (const entry of orderedMemes(files.filter((row2) => allowed(row2, category)), report, category, options)) {
        if (signal.aborted) return;
        if (attempts >= MAX_DOWNLOADS) break;
        attempts++;
        try {
          const asset = await image(entry, signal);
          if (asset) return asset;
        } catch {
        }
      }
    }
  };
}
var loadBlobMeme = createBlobMemeLoader();
function memeSource(env = process.env) {
  if (env.CLIMA_MEMES_SOURCE === "local") return "local";
  if (env.CLIMA_MEMES_SOURCE === "blob" || env.VERCEL === "1" || env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN) return "blob";
  return "local";
}
async function loadConfiguredMeme(report, options) {
  return memeSource() === "blob" ? loadBlobMeme(report, options) : loadMeme(report, options);
}

// src/clima.ts
function withCache(response, cache) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", cache ? "public, max-age=60" : "no-store");
  headers.set(
    "Vercel-CDN-Cache-Control",
    cache ? "public, s-maxage=600, stale-while-revalidate=60" : "no-store"
  );
  headers.set("X-Clima-Result", cache ? "ok" : "warning");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
async function completePNG(image, cache, options) {
  const { width, height } = layouts[options.layout];
  const bytes = await image.arrayBuffer();
  const data = Buffer.from(bytes);
  if (data.length < 45 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || data.toString("ascii", 12, 16) !== "IHDR" || data.readUInt32BE(16) !== width || data.readUInt32BE(20) !== height || data.subarray(-12).toString("hex") !== "0000000049454e44ae426082") {
    throw new Error("PNG incompleto ou com dimens\xF5es inesperadas");
  }
  const headers = new Headers(image.headers);
  headers.set("Content-Type", "image/png");
  headers.set("Content-Length", String(bytes.byteLength));
  return withCache(new Response(bytes, { status: image.status, headers }), cache);
}
async function GET(request) {
  const start = performance.now();
  const url = new URL(request.url);
  const wantsJSON = url.searchParams.get("format") === "json";
  const options = parseOptions(url.searchParams);
  try {
    const report = await getReport(url.searchParams.get("cidade"));
    const reportTime = performance.now() - start;
    if (wantsJSON) return withCache(Response.json(report), true);
    const meme = await loadConfiguredMeme(report, options);
    let renderedMeme = Boolean(meme);
    let response;
    try {
      response = await completePNG(renderWeather(report, false, options, meme), true, options);
    } catch (error) {
      if (!meme) throw error;
      console.warn("Meme n\xE3o p\xF4de ser renderizado; usando cart\xE3o normal.");
      renderedMeme = false;
      response = await completePNG(renderWeather(report, false, options), true, options);
    }
    response.headers.set("X-Clima-Layout", options.layout);
    response.headers.set("X-Clima-Meme", renderedMeme ? memeSource() : "none");
    response.headers.set("Server-Timing", `report;dur=${Math.round(reportTime)}, render;dur=${Math.round(performance.now() - start - reportTime)}`);
    return response;
  } catch (error) {
    const known = error instanceof WeatherError;
    const message = known ? error.message : "N\xE3o foi poss\xEDvel gerar a previs\xE3o. Tente novamente.";
    if (!known) console.error("Erro na API:", error);
    if (wantsJSON) {
      return withCache(
        Response.json({ error: message }, { status: known ? error.status : 500 }),
        false
      );
    }
    const response = await completePNG(renderError(message, options), false, options);
    response.headers.set("Server-Timing", `warning;dur=${Math.round(performance.now() - start)}`);
    return response;
  }
}
async function HEAD(request) {
  const response = await GET(request);
  return new Response(null, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  });
}
export {
  GET,
  HEAD
};
