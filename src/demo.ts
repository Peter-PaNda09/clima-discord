import type { WeatherReport } from "./weather.js";
/** Dados fixos e fictícios para testes de layout, nunca usados como previsão real. */
export const demo: WeatherReport = {
  location: {  id: 1,  name: "Florianópolis",  latitude: -27.59,  longitude: -48.55,  admin1: "Santa Catarina", country: "Brasil",  country_code: "BR"
},
  weather: {
    timezone: "America/Sao_Paulo", 
    current: {time:"2026-12-23T17:00",temperature_2m:32,apparent_temperature:35,relative_humidity_2m:68,wind_speed_10m:12,weather_code:2,is_day:1,interval:900,precipitation:0,rain:0,showers:0},
    daily:{time:["2026-12-23","2026-12-24","2026-12-25","2026-12-26","2026-12-27"],
      weather_code:[2,95,61,2,0], temperature_2m_max:[32,29,28,31,33], temperature_2m_min:[22,21,20,21,22],
      precipitation_probability_max:[75,90,85,40,5]}
  }
};

/** Cenários de demonstração para /demo.png no servidor local, nunca usados como previsão real. */
export function demoReport(scenario: string | null): WeatherReport {
  const report=structuredClone(demo);
  const c=report.weather.current;
  switch(scenario){
    case "frio":
      Object.assign(c,{temperature_2m:6,apparent_temperature:3,weather_code:71,relative_humidity_2m:82,wind_speed_10m:15});
      report.weather.daily.temperature_2m_max=[9,8,10,12,13];
      report.weather.daily.temperature_2m_min=[2,0,3,4,5];
      break;
    case "noite": Object.assign(c,{temperature_2m:21,apparent_temperature:21,weather_code:0,is_day:0,time:"2026-12-23T22:00"}); break;
    case "chuva":
    case "chuva-forte": Object.assign(c,{temperature_2m:23,apparent_temperature:24,weather_code:65,relative_humidity_2m:95,precipitation:3,rain:1,showers:2,interval:900}); break;
    case "chuva-fraca": Object.assign(c,{temperature_2m:23,apparent_temperature:24,weather_code:61,relative_humidity_2m:89,precipitation:0.3,rain:0.3,showers:0,interval:900}); break;
    case "calor-chuva": Object.assign(c,{temperature_2m:34,apparent_temperature:39,weather_code:65,precipitation:3,rain:3,showers:0,interval:900}); break;
    case "frio-chuva": Object.assign(c,{temperature_2m:8,apparent_temperature:5,weather_code:65,precipitation:3,rain:3,showers:0,interval:900}); break;
    case "tempestade": Object.assign(c,{temperature_2m:25,apparent_temperature:26,weather_code:95,relative_humidity_2m:97,precipitation:4,rain:1,showers:3,interval:900}); break;
    case "nublado": Object.assign(c,{temperature_2m:24,apparent_temperature:24,weather_code:3}); break;
    case "dia": Object.assign(c,{temperature_2m:27,apparent_temperature:28,weather_code:0}); break;
    case "calor": default: break;
  }
  return report;
}
