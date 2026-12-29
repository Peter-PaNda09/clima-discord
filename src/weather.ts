/** Busca de cidades e previsão: ambas as APIs são públicas, sem chave. */
export type Location = {
  id: number; name: string; latitude: number; longitude: number;
  admin1?: string; country?: string; country_code?: string;
};
type NullableNumber = number | null;
export type WeatherData = {
  timezone: string;
  current: {
    time: string; temperature_2m: NullableNumber;
    apparent_temperature: NullableNumber; relative_humidity_2m: NullableNumber;
    wind_speed_10m: NullableNumber; weather_code: NullableNumber;
    is_day: NullableNumber;
    // Acumulados no intervalo atual, em mm; interval em segundos.
    interval?: number; precipitation?: NullableNumber; rain?: NullableNumber; showers?: NullableNumber;
  };
  daily: {
    time: string[]; weather_code: NullableNumber[];
    temperature_2m_max: NullableNumber[]; temperature_2m_min: NullableNumber[];
    precipitation_probability_max: NullableNumber[];
  };
};
export type WeatherReport = { location: Location; weather: WeatherData };
export class WeatherError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Acentos e maiúsculas não devem alterar a comparação de cidades/estados. */
export function normalize(s: string = "") {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
}

const uf: Record<string, string> = {
  ac:"Acre", al:"Alagoas", ap:"Amapá", am:"Amazonas", ba:"Bahia",
  ce:"Ceará", df:"Distrito Federal", es:"Espírito Santo", go:"Goiás",
  ma:"Maranhão", mt:"Mato Grosso", ms:"Mato Grosso do Sul", mg:"Minas Gerais",
  pa:"Pará", pb:"Paraíba", pr:"Paraná", pe:"Pernambuco", pi:"Piauí",
  rj:"Rio de Janeiro", rn:"Rio Grande do Norte", rs:"Rio Grande do Sul",
  ro:"Rondônia", rr:"Roraima", sc:"Santa Catarina", sp:"São Paulo",
  se:"Sergipe", to:"Tocantins"
};

async function getJSON<T>(url: URL): Promise<T> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(7500), 
      headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return await response.json() as T;
  } catch (error) {
    console.error("Falha Open-Meteo:", url.hostname, error instanceof Error ? error.message : "erro");
    throw new WeatherError(502, "O serviço meteorológico está indisponível. Tente novamente em instantes.");
  }
}

export function parseCity(raw: string | null) {
  const city = (raw ?? "").trim().replace(/\s+/g, " ");
  if (city.length < 2) throw new WeatherError(400, "Informe uma cidade. Exemplo: Florianópolis, SC.");
  if (city.length > 100) throw new WeatherError(400, "O nome da cidade deve ter até 100 caracteres.");
  const parts = city.split(",").map(s => s.trim());
  if (parts.length > 3 || parts.some(s => !s)) throw new WeatherError(400, "Use Cidade ou Cidade, Estado.");
  return { name: parts[0], qualifiers: parts.slice(1) };
}

/** Prioriza coincidência exata e municípios brasileiros, sem impedir busca internacional. */
export function selectLocation(results: Location[], name: string, qualifiers: string[]): Location | undefined {
  return results
    .filter(l => qualifiers.every(q => {
      const query = normalize(q);
      const region = normalize(uf[query] || q);
      return [normalize(l.admin1), normalize(l.country), normalize(l.country_code)]
        .some(value => value === query || value === region);
    }))
    .map((location, index) => ({
      location,
      score: (normalize(location.name) === normalize(name) ? 1000 : 0)
        + (location.country_code === "BR" ? 100 : 0) - index
    }))
    .sort((a,b) => b.score - a.score)[0]?.location;
}

export async function lookupCity(raw: string | null): Promise<Location> {
  const { name, qualifiers } = parseCity(raw);
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name, count:"100", language:"pt", format:"json" }).toString();
  // Se informado um estado brasileiro, reduz a ambiguidade na pesquisa.
  if (qualifiers.some(q => Object.hasOwn(uf, normalize(q)) || normalize(q) === "brasil" || normalize(q) === "br"))
    url.searchParams.set("countryCode", "BR");
  const data = await getJSON<{results?: Location[]}>(url);
  const location = selectLocation(data.results ?? [], name, qualifiers);
  if (!location) throw new WeatherError(404, "Cidade não encontrada. Confira o nome ou informe também o estado.");
  return location;
}

export async function fetchWeather(location: Location): Promise<WeatherData> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(location.latitude), longitude: String(location.longitude),
    current:"temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,precipitation,rain,showers",
    daily:"weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone:"auto", forecast_days:"5", temperature_unit:"celsius", wind_speed_unit:"kmh", precipitation_unit:"mm",
  }).toString();
  const weather = await getJSON<WeatherData>(url);
  if (!weather.current || !weather.daily || !Array.isArray(weather.daily.time) || weather.daily.time.length < 5)
    throw new WeatherError(502, "A previsão retornou dados incompletos. Tente novamente.");
  return weather;
}

export async function getReport(city: string | null): Promise<WeatherReport> {
  const location = await lookupCity(city);
  return { location, weather: await fetchWeather(location) };
}

type WeatherKind = "sun" | "moon" | "partly" | "partly-night" | "cloud" | "fog" | "rain" | "snow" | "storm" | "unknown";
export function describeWeather(code: NullableNumber, isDay = 1): { description: string, kind: WeatherKind } {
  if (code === 0) return { description: "Céu limpo", kind: isDay ? "sun" : "moon" };
  if (code === 1 || code === 2) return { description: "Parcialmente nublado", kind: isDay ? "partly" : "partly-night" };
  if (code === 3) return { description: "Encoberto", kind: "cloud" };
  if (code === 45 || code === 48) return { description: "Neblina", kind: "fog" };
  if (code !== null && [51,53,55,56,57].includes(code)) return { description: "Garoa", kind: "rain" };
  if (code !== null && [61,63,65,66,67,80,81,82].includes(code)) return { description: "Chuva", kind: "rain" };
  if (code !== null && [71,73,75,77,85,86].includes(code)) return { description: "Neve", kind: "snow" };
  if (code !== null && [95,96,99].includes(code)) return { description: "Trovoadas", kind: "storm" };
  return { description: "Sem informação", kind: "unknown" };
}
export const rounded = (n: NullableNumber | undefined, unit: string = "") => 
  typeof n === "number" && Number.isFinite(n) ? Math.round(n) + unit : "—";
export const weekday = (date: string, index: number) => index === 0 ? "Hoje" : index === 1 ? "Amanhã" :
  new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z")).replace(".", "");
