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
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "5",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh"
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
import { jsx, jsxs } from "react/jsx-runtime";
var CARD_WIDTH = 760;
var CARD_HEIGHT = 826;
var palette = {
  bg: "#121b30",
  panel: "#202f49",
  white: "#f6f8ff",
  muted: "#afc2dc",
  blue: "#93c5fd",
  sun: "#fbbf24",
  line: "#344760",
  warm: "#fbbf24"
};
var flex = { display: "flex" };
var column = { ...flex, flexDirection: "column" };
var row = { ...flex, flexDirection: "row" };
function WeatherIcon({ kind, size = 100 }) {
  const sun = /* @__PURE__ */ jsxs("g", { children: [
    /* @__PURE__ */ jsx("circle", { cx: "62", cy: "31", r: "17", fill: palette.sun }),
    [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => /* @__PURE__ */ jsx("line", { x1: "62", y1: "6", x2: "62", y2: "0", stroke: palette.sun, strokeWidth: "4", strokeLinecap: "round", transform: `rotate(${angle} 62 31)` }, angle))
  ] });
  const moon = /* @__PURE__ */ jsx("path", { d: "M71 10 C55 12 49 35 63 47 C74 56 87 48 91 38 C73 43 61 25 71 10Z", fill: "#e8f0ff" });
  const cloud = /* @__PURE__ */ jsx("path", { d: "M19 65 C4 65 4 46 18 41 C20 24 42 20 54 38 C68 31 85 42 85 53 C85 62 77 65 70 65Z", fill: "#d5e4f6" });
  return /* @__PURE__ */ jsxs("svg", { width: size, height: size, viewBox: "0 0 100 100", xmlns: "http://www.w3.org/2000/svg", children: [
    kind === "sun" ? /* @__PURE__ */ jsx("g", { transform: "translate(-12 17)", children: sun }) : null,
    kind === "moon" ? /* @__PURE__ */ jsx("g", { transform: "translate(-18 15)", children: moon }) : null,
    kind === "partly" ? sun : null,
    kind === "partly-night" ? moon : null,
    ["partly", "partly-night", "cloud", "fog", "rain", "snow", "storm"].includes(kind) ? cloud : null,
    kind === "fog" ? /* @__PURE__ */ jsxs("g", { stroke: "#a9c0dd", strokeWidth: "5", strokeLinecap: "round", children: [
      /* @__PURE__ */ jsx("line", { x1: "18", y1: "76", x2: "82", y2: "76" }),
      /* @__PURE__ */ jsx("line", { x1: "26", y1: "87", x2: "74", y2: "87" })
    ] }) : null,
    kind === "rain" || kind === "storm" ? /* @__PURE__ */ jsxs("g", { stroke: "#78bbff", strokeWidth: "5", strokeLinecap: "round", children: [
      /* @__PURE__ */ jsx("line", { x1: "28", y1: "73", x2: "24", y2: "84" }),
      /* @__PURE__ */ jsx("line", { x1: "74", y1: "73", x2: "70", y2: "84" }),
      kind === "rain" ? /* @__PURE__ */ jsx("line", { x1: "51", y1: "73", x2: "47", y2: "88" }) : null
    ] }) : null,
    kind === "storm" ? /* @__PURE__ */ jsx("path", { d: "M50 66 L38 82 L49 82 L44 98 L64 76 L53 76 L61 66Z", fill: palette.sun }) : null,
    kind === "snow" ? /* @__PURE__ */ jsxs("g", { fill: "#e7f1ff", children: [
      /* @__PURE__ */ jsx("circle", { cx: "26", cy: "82", r: "5" }),
      /* @__PURE__ */ jsx("circle", { cx: "49", cy: "90", r: "5" }),
      /* @__PURE__ */ jsx("circle", { cx: "73", cy: "82", r: "5" })
    ] }) : null,
    kind === "unknown" ? /* @__PURE__ */ jsxs("g", { stroke: palette.muted, strokeWidth: "5", strokeLinecap: "round", children: [
      /* @__PURE__ */ jsx("path", { d: "M31 32 A20 20 0 1 1 54 53 L50 66", fill: "none" }),
      /* @__PURE__ */ jsx("circle", { cx: "50", cy: "80", r: "2" })
    ] }) : null
  ] });
}
function MetricIcon({ type }) {
  return /* @__PURE__ */ jsxs("svg", { width: "36", height: "36", viewBox: "0 0 32 32", fill: "none", stroke: palette.blue, strokeWidth: "2.5", strokeLinecap: "round", strokeLinejoin: "round", children: [
    type === "humidity" ? /* @__PURE__ */ jsx("path", { d: "M16 3 C11 10 6 15 6 21 A10 10 0 0 0 26 21 C26 15 21 10 16 3Z" }) : null,
    type === "wind" ? /* @__PURE__ */ jsxs("g", { children: [
      /* @__PURE__ */ jsx("path", { d: "M3 11 H22 A4 4 0 1 0 18 7" }),
      /* @__PURE__ */ jsx("path", { d: "M3 17 H27 A4 4 0 1 0 23 21" }),
      /* @__PURE__ */ jsx("path", { d: "M6 23 H17" })
    ] }) : null,
    type === "rain" ? /* @__PURE__ */ jsxs("g", { children: [
      /* @__PURE__ */ jsx("path", { d: "M7 17 A5 5 0 0 1 6 7 A8 8 0 0 1 21 7 A5 5 0 1 1 24 17 H7Z" }),
      /* @__PURE__ */ jsx("path", { d: "M10 21 L7 27 M17 21 L14 27 M24 21 L21 27" })
    ] }) : null
  ] });
}
function fit(text, limit) {
  return text.length > limit ? text.slice(0, limit - 1) + "\u2026" : text;
}
function renderWeather({ location, weather }, isDemo = false) {
  const c = weather.current;
  const d = weather.daily;
  const condition = describeWeather(c.weather_code, c.is_day ?? 1);
  const metrics = [
    { type: "humidity", label: "Umidade", value: rounded(c.relative_humidity_2m, "%") },
    { type: "wind", label: "Vento", value: rounded(c.wind_speed_10m, " km/h") },
    { type: "rain", label: "Chuva hoje", value: rounded(d.precipitation_probability_max[0], "%") }
  ];
  const region = [location.admin1, location.country].filter(Boolean).join(" \xB7 ");
  const currentTime = c.time?.split("T")[1]?.slice(0, 5);
  const date = c.time?.slice(0, 10).split("-");
  const label = currentTime && date?.length === 3 ? `Modelo: ${date[2]}/${date[1]} \xE0s ${currentTime} (hora local)` : "Condi\xE7\xF5es atuais";
  return new ImageResponse(
    /* @__PURE__ */ jsx("div", { style: { ...column, width: "100%", height: "100%", backgroundColor: palette.bg, color: palette.white, alignItems: "center", justifyContent: "center", fontFamily: "sans-serif", fontSize: 22 }, children: /* @__PURE__ */ jsxs("div", { style: { ...column, width: 696, height: 762 }, children: [
      /* @__PURE__ */ jsxs("div", { style: { ...column, height: 120 }, children: [
        /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", justifyContent: "space-between" }, children: [
          /* @__PURE__ */ jsx("div", { style: { fontSize: 27, color: palette.blue, fontWeight: 700 }, children: "PREVIS\xC3O DO TEMPO" }),
          isDemo ? /* @__PURE__ */ jsx("div", { style: { fontSize: 19, color: palette.muted }, children: "DEMONSTRA\xC7\xC3O" }) : null
        ] }),
        /* @__PURE__ */ jsx("div", { style: { fontSize: location.name.length > 24 ? 34 : 44, fontWeight: 700, marginTop: 8 }, children: fit(location.name, 38) }),
        /* @__PURE__ */ jsx("div", { style: { fontSize: 21, color: palette.muted }, children: fit(region, 68) })
      ] }),
      /* @__PURE__ */ jsxs("div", { style: { ...row, height: 164, alignItems: "center", justifyContent: "space-between", marginTop: 12 }, children: [
        /* @__PURE__ */ jsxs("div", { style: { ...column }, children: [
          /* @__PURE__ */ jsx("div", { style: { fontSize: 92, lineHeight: 1, fontWeight: 700 }, children: rounded(c.temperature_2m, "\xB0") }),
          /* @__PURE__ */ jsx("div", { style: { fontSize: 29, fontWeight: 600, marginTop: 6 }, children: condition.description }),
          /* @__PURE__ */ jsxs("div", { style: { fontSize: 23, color: palette.muted, marginTop: 3 }, children: [
            "Sensa\xE7\xE3o de ",
            rounded(c.apparent_temperature, "\xB0C")
          ] })
        ] }),
        /* @__PURE__ */ jsx(WeatherIcon, { kind: condition.kind, size: 156 })
      ] }),
      /* @__PURE__ */ jsx("div", { style: { ...row, marginTop: 20, gap: 12 }, children: metrics.map((metric) => /* @__PURE__ */ jsxs("div", { style: { ...column, flex: 1, backgroundColor: palette.panel, borderRadius: 17, padding: 13, height: 106, gap: 5 }, children: [
        /* @__PURE__ */ jsx(MetricIcon, { type: metric.type }),
        /* @__PURE__ */ jsx("div", { style: { fontSize: 23, color: palette.muted }, children: metric.label }),
        /* @__PURE__ */ jsx("div", { style: { fontSize: 30, fontWeight: 700 }, children: metric.value })
      ] }, metric.type)) }),
      /* @__PURE__ */ jsxs("div", { style: { ...column, borderTop: `1px solid ${palette.line}`, marginTop: 24, paddingTop: 17 }, children: [
        /* @__PURE__ */ jsxs("div", { style: { ...row, justifyContent: "space-between", alignItems: "center" }, children: [
          /* @__PURE__ */ jsx("div", { style: { fontSize: 27, fontWeight: 700 }, children: "Pr\xF3ximos dias" }),
          /* @__PURE__ */ jsx("div", { style: { fontSize: 18, color: palette.muted }, children: "M\xE1x. / M\xEDn. (\xB0C)" })
        ] }),
        /* @__PURE__ */ jsx("div", { style: { ...row, marginTop: 14, justifyContent: "space-between" }, children: d.time.slice(0, 5).map((date2, i) => /* @__PURE__ */ jsxs("div", { style: { ...column, alignItems: "center", width: 128, gap: 3 }, children: [
          /* @__PURE__ */ jsx("div", { style: { fontSize: 23, color: palette.muted, fontWeight: 600 }, children: weekday(date2, i) }),
          /* @__PURE__ */ jsx(WeatherIcon, { kind: describeWeather(d.weather_code[i] ?? null).kind, size: 75 }),
          /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", gap: 10 }, children: [
            /* @__PURE__ */ jsx("div", { style: { fontSize: 29, fontWeight: 700 }, children: rounded(d.temperature_2m_max[i], "\xB0") }),
            /* @__PURE__ */ jsx("div", { style: { fontSize: 24, color: palette.muted }, children: rounded(d.temperature_2m_min[i], "\xB0") })
          ] }),
          /* @__PURE__ */ jsxs("div", { style: { ...row, alignItems: "center", fontSize: 18, color: palette.blue }, children: [
            rounded(d.precipitation_probability_max[i], "%"),
            " chuva"
          ] })
        ] }, date2)) })
      ] }),
      /* @__PURE__ */ jsxs("div", { style: { ...row, borderTop: `1px solid ${palette.line}`, paddingTop: 12, marginTop: "auto", justifyContent: "space-between", fontSize: 16, color: palette.muted }, children: [
        /* @__PURE__ */ jsx("div", { children: isDemo ? "DADOS FICT\xCDCIOS \u2022 apenas demonstra\xE7\xE3o" : label }),
        /* @__PURE__ */ jsx("div", { children: "Open-Meteo.com" })
      ] })
    ] }) }),
    { width: CARD_WIDTH, height: CARD_HEIGHT, headers: { "Cache-Control": isDemo ? "no-store" : "public, max-age=60, s-maxage=600, stale-while-revalidate=60" } }
  );
}
function renderError(message) {
  return new ImageResponse(
    /* @__PURE__ */ jsx("div", { style: { ...column, width: "100%", height: "100%", backgroundColor: palette.bg, color: palette.white, alignItems: "center", justifyContent: "center", fontFamily: "sans-serif" }, children: /* @__PURE__ */ jsxs("div", { style: { ...column, width: 668, borderLeft: "6px solid #e9b55b", paddingLeft: 20 }, children: [
      /* @__PURE__ */ jsx("div", { style: { fontSize: 26, color: palette.warm, fontWeight: 700 }, children: "CLIMA \u2022 AVISO" }),
      /* @__PURE__ */ jsx("div", { style: { fontSize: 32, fontWeight: 700, marginTop: 16 }, children: message }),
      /* @__PURE__ */ jsx("div", { style: { fontSize: 21, color: palette.muted, marginTop: 18 }, children: "Exemplo: !clima Florian\xF3polis, SC" })
    ] }) }),
    { width: CARD_WIDTH, height: CARD_HEIGHT, headers: { "Cache-Control": "no-store" } }
  );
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
async function completePNG(image, cache) {
  const bytes = await image.arrayBuffer();
  const data = Buffer.from(bytes);
  if (data.length < 45 || data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || data.toString("ascii", 12, 16) !== "IHDR" || data.readUInt32BE(16) !== CARD_WIDTH || data.readUInt32BE(20) !== CARD_HEIGHT || data.subarray(-12).toString("hex") !== "0000000049454e44ae426082") {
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
  try {
    const report = await getReport(url.searchParams.get("cidade"));
    const reportTime = performance.now() - start;
    if (wantsJSON) return withCache(Response.json(report), true);
    const response = await completePNG(renderWeather(report), true);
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
    const response = await completePNG(renderError(message), false);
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
