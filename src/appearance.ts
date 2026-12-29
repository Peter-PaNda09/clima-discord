import { describeWeather, type WeatherReport } from "./weather.js";

export const HOT_THRESHOLD = 32;
export const COLD_THRESHOLD = 10;
// Critério configurável para memes, não um alerta meteorológico oficial.
export const HEAVY_RAIN_THRESHOLD_MM_H = 10;
export const CARD_WIDTH = 760;
export const CARD_HEIGHT = 826;

export const layouts = {
  padrao: { width: CARD_WIDTH, height: CARD_HEIGHT },
  compacto: { width: CARD_WIDTH, height: 520 },
  meme: { width: CARD_WIDTH, height: CARD_HEIGHT },
} as const;
export type Layout = keyof typeof layouts;

type Palette = {
  bg: string; end: string; panel: string; hero: string; edge: string;
  text: string; muted: string; accent: string; iconCloud: string; iconShade: string;
  sun: string; rain: string;
};
export const palettes = {
  dia:        { bg:"#102B49",end:"#195879",panel:"#234967",hero:"#1D4160",edge:"#426984",text:"#F7FCFF",muted:"#C9DEEA",accent:"#FFD46E",iconCloud:"#F1F8FF",iconShade:"#B4CEE6",sun:"#FFD15B",rain:"#7FD1FF" },
  calor:      { bg:"#381A26",end:"#853D28",panel:"#613A35",hero:"#552C2E",edge:"#A9614C",text:"#FFF8F1",muted:"#F4D2BD",accent:"#FFBA77",iconCloud:"#FFF0DC",iconShade:"#EDB89F",sun:"#FFD15A",rain:"#B9DEFF" },
  frio:       { bg:"#122C45",end:"#265C80",panel:"#284D69",hero:"#1E405E",edge:"#527FA0",text:"#F5FAFF",muted:"#C8E1F1",accent:"#9DE5FF",iconCloud:"#F3FAFF",iconShade:"#B3D6EF",sun:"#FFDE82",rain:"#86D6FF" },
  chuva:      { bg:"#132834",end:"#2D545D",panel:"#294955",hero:"#203D49",edge:"#507580",text:"#F5FCFC",muted:"#BFD8D9",accent:"#91E1D8",iconCloud:"#E9F7F7",iconShade:"#9FC6CB",sun:"#FFCC6D",rain:"#7BE0E8" },
  nublado:    { bg:"#252C3E",end:"#47596E",panel:"#35445A",hero:"#303D51",edge:"#657687",text:"#F7FAFF",muted:"#C4D0DE",accent:"#B6D9FF",iconCloud:"#E7F0F8",iconShade:"#B2C6D8",sun:"#FFD581",rain:"#91C8F3" },
  noite:      { bg:"#11162C",end:"#2D365B",panel:"#253354",hero:"#202B4A",edge:"#4A5A7D",text:"#F4F6FF",muted:"#C5CEE8",accent:"#C5C5FF",iconCloud:"#DCE6FF",iconShade:"#95AAD5",sun:"#FFDB7A",rain:"#8EC7FF" },
  tempestade: { bg:"#241B3A",end:"#4C3D66",panel:"#3A3052",hero:"#322747",edge:"#75618D",text:"#FCF7FF",muted:"#D7CDE9",accent:"#E1B7FF",iconCloud:"#E4DDF6",iconShade:"#AA9EC5",sun:"#FFD376",rain:"#B7BCFF" },
  escuro:     { bg:"#111B2B",end:"#1B2D45",panel:"#26394F",hero:"#1D2E43",edge:"#47617A",text:"#F6F8FF",muted:"#C1D1E4",accent:"#9CCBFF",iconCloud:"#E1EDF9",iconShade:"#A8C1DB",sun:"#FFCE65",rain:"#80BFFF" },
  claro:      { bg:"#E9F0F8",end:"#D4E4F3",panel:"#F9FCFF",hero:"#F4FAFF",edge:"#A4BCD1",text:"#142E49",muted:"#415D75",accent:"#1C608C",iconCloud:"#C6D9E9",iconShade:"#829EB8",sun:"#C27612",rain:"#287EAF" },
} as const satisfies Record<string, Palette>;

export type ThemeName = keyof typeof palettes;
export type ThemePreference = ThemeName | "auto";
export type CardOptions = { layout: Layout; theme: ThemePreference; memes: boolean; bucket: string };
export const defaultOptions: CardOptions = { layout:"padrao",theme:"auto",memes:true,bucket:"" };

export function parseOptions(params: URLSearchParams): CardOptions {
  const requestedLayout = params.get("layout") ?? "padrao";
  const requestedTheme = params.get("tema") ?? "auto";
  const layout: Layout = Object.hasOwn(layouts, requestedLayout) ? requestedLayout as Layout : "padrao";
  const theme: ThemePreference = Object.hasOwn(palettes, requestedTheme) ? requestedTheme as ThemeName : "auto";
  return {layout,theme,memes:params.get("memes") !== "off",bucket:(params.get("v") ?? "").slice(0,80)};
}

export function temperatureCategory(temp: number | null | undefined): "calor" | "frio" | undefined {
  if (typeof temp !== "number" || !Number.isFinite(temp)) return;
  if (temp >= HOT_THRESHOLD) return "calor";
  if (temp <= COLD_THRESHOLD) return "frio";
}

export type MemeCategory = "calor" | "frio" | "chuva";

function validAmount(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** Intensidade equivalente (mm/h) do acumulado líquido no intervalo atual.
 * Open-Meteo current usa dados de 15 min; interval é informado em segundos.
 * Quando rain/showers não estão completos, a precipitação total é usada
 * apenas com código meteorológico de chuva/trovoada, não de neve. */
export function rainIntensity(report: WeatherReport): number | undefined {
  const c = report.weather.current;
  const {kind} = describeWeather(c.weather_code, c.is_day ?? 1);
  if (kind === "snow") return;
  const interval = c.interval ?? 900;
  if (!Number.isFinite(interval) || interval <= 0 || interval > 3600) return;
  let amount: number | undefined;
  if (validAmount(c.rain) && validAmount(c.showers)) amount = c.rain + c.showers;
  else if ((kind === "rain" || kind === "storm") && validAmount(c.precipitation)) amount = c.precipitation;
  else if (validAmount(c.rain) || validAmount(c.showers)) amount = (validAmount(c.rain) ? c.rain : 0) + (validAmount(c.showers) ? c.showers : 0);
  if (amount !== undefined) return amount * 3600 / interval;
}

/** A primeira categoria disponível vence; chuva forte é alternativa de menor prioridade. */
export function memeCategories(report: WeatherReport): MemeCategory[] {
  const categories: MemeCategory[] = [];
  const temperature = temperatureCategory(report.weather.current.temperature_2m);
  if (temperature) categories.push(temperature);
  if ((rainIntensity(report) ?? 0) >= HEAVY_RAIN_THRESHOLD_MM_H) categories.push("chuva");
  return categories;
}

export function automaticTheme(report: WeatherReport): ThemeName {
  const c = report.weather.current;
  const {kind} = describeWeather(c.weather_code, c.is_day ?? 1);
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

export function selectTheme(report: WeatherReport, options: CardOptions): ThemeName {
  return options.theme === "auto" ? automaticTheme(report) : options.theme;
}
