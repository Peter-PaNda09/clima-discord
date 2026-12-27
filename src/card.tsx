import React from "react";
import { ImageResponse } from "@vercel/og";
import { describeWeather, rounded, weekday, type WeatherReport } from "./weather.js";

export const CARD_WIDTH = 760;
export const CARD_HEIGHT = 826;

const palette = {
  bg:"#121b30", panel:"#202f49", white:"#f6f8ff", muted:"#afc2dc",
  blue:"#93c5fd", sun:"#fbbf24", line:"#344760", warm:"#fbbf24",
};
const flex = {display:"flex"} as const;
const column = {...flex, flexDirection:"column"} as const;
const row = {...flex, flexDirection:"row"} as const;
type Kind = ReturnType<typeof describeWeather>["kind"];

/** Ícones próprios, vetoriais, renderizados junto com o PNG (sem downloads externos). */
function WeatherIcon({kind, size=100}: {kind: Kind; size?: number}) {
  const sun = <g>
    <circle cx="62" cy="31" r="17" fill={palette.sun}/>
    {[0,45,90,135,180,225,270,315].map(angle => <line key={angle} x1="62" y1="6" x2="62" y2="0" stroke={palette.sun} strokeWidth="4" strokeLinecap="round" transform={`rotate(${angle} 62 31)`}/>)}
  </g>;
  const moon = <path d="M71 10 C55 12 49 35 63 47 C74 56 87 48 91 38 C73 43 61 25 71 10Z" fill="#e8f0ff"/>;
  const cloud = <path d="M19 65 C4 65 4 46 18 41 C20 24 42 20 54 38 C68 31 85 42 85 53 C85 62 77 65 70 65Z" fill="#d5e4f6"/>;
  return <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    {kind === "sun" ? <g transform="translate(-12 17)">{sun}</g> : null}
    {kind === "moon" ? <g transform="translate(-18 15)">{moon}</g> : null}
    {kind === "partly" ? sun : null}
    {kind === "partly-night" ? moon : null}
    {["partly","partly-night","cloud","fog","rain","snow","storm"].includes(kind) ? cloud : null}
    {kind === "fog" ? <g stroke="#a9c0dd" strokeWidth="5" strokeLinecap="round"><line x1="18" y1="76" x2="82" y2="76"/><line x1="26" y1="87" x2="74" y2="87"/></g> : null}
    {kind === "rain" || kind === "storm" ? <g stroke="#78bbff" strokeWidth="5" strokeLinecap="round">
      <line x1="28" y1="73" x2="24" y2="84"/><line x1="74" y1="73" x2="70" y2="84"/>
      {kind === "rain" ? <line x1="51" y1="73" x2="47" y2="88"/> : null}
    </g> : null}
    {kind === "storm" ? <path d="M50 66 L38 82 L49 82 L44 98 L64 76 L53 76 L61 66Z" fill={palette.sun}/> : null}
    {kind === "snow" ? <g fill="#e7f1ff"><circle cx="26" cy="82" r="5"/><circle cx="49" cy="90" r="5"/><circle cx="73" cy="82" r="5"/></g> : null}
    {kind === "unknown" ? <g stroke={palette.muted} strokeWidth="5" strokeLinecap="round"><path d="M31 32 A20 20 0 1 1 54 53 L50 66" fill="none"/><circle cx="50" cy="80" r="2"/></g> : null}
  </svg>;
}

function MetricIcon({type}: {type: "humidity" | "wind" | "rain"}) {
  return <svg width="36" height="36" viewBox="0 0 32 32" fill="none" stroke={palette.blue} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    {type==="humidity" ? <path d="M16 3 C11 10 6 15 6 21 A10 10 0 0 0 26 21 C26 15 21 10 16 3Z"/> : null}
    {type==="wind" ? <g><path d="M3 11 H22 A4 4 0 1 0 18 7"/><path d="M3 17 H27 A4 4 0 1 0 23 21"/><path d="M6 23 H17"/></g> : null}
    {type==="rain" ? <g><path d="M7 17 A5 5 0 0 1 6 7 A8 8 0 0 1 21 7 A5 5 0 1 1 24 17 H7Z"/><path d="M10 21 L7 27 M17 21 L14 27 M24 21 L21 27"/></g> : null}
  </svg>;
}

function fit(text: string, limit: number) {
  return text.length > limit ? text.slice(0,limit-1) + "…" : text;
}

export function renderWeather({location,weather}: WeatherReport, isDemo=false) {
  const c = weather.current;
  const d = weather.daily;
  const condition = describeWeather(c.weather_code, c.is_day ?? 1);
  const metrics = [
    { type:"humidity" as const, label:"Umidade", value:rounded(c.relative_humidity_2m,"%") },
    { type:"wind" as const, label:"Vento", value:rounded(c.wind_speed_10m," km/h") },
    { type:"rain" as const, label:"Chuva hoje", value:rounded(d.precipitation_probability_max[0],"%") },
  ];
  const region = [location.admin1,location.country].filter(Boolean).join(" · ");
  const currentTime = c.time?.split("T")[1]?.slice(0,5);
  const date = c.time?.slice(0,10).split("-");
  const label = currentTime && date?.length===3 ? `Modelo: ${date[2]}/${date[1]} às ${currentTime} (hora local)` : "Condições atuais";
  return new ImageResponse(
    <div style={{...column,width:"100%",height:"100%",backgroundColor:palette.bg,color:palette.white,alignItems:"center",justifyContent:"center",fontFamily:"sans-serif",fontSize:22}}>
      <div style={{...column,width:696,height:762}}>
      <div style={{...column, height:120}}>
        <div style={{...row,alignItems:"center",justifyContent:"space-between"}}>
          <div style={{fontSize:27,color:palette.blue,fontWeight:700}}>PREVISÃO DO TEMPO</div>
          {isDemo ? <div style={{fontSize:19,color:palette.muted}}>DEMONSTRAÇÃO</div> : null}
        </div>
        <div style={{fontSize:location.name.length>24?34:44,fontWeight:700,marginTop:8}}>{fit(location.name,38)}</div>
        <div style={{fontSize:21,color:palette.muted}}>{fit(region,68)}</div>
      </div>
      <div style={{...row,height:164,alignItems:"center",justifyContent:"space-between",marginTop:12}}>
        <div style={{...column}}>
          <div style={{fontSize:92,lineHeight:1,fontWeight:700}}>{rounded(c.temperature_2m,"°")}</div>
          <div style={{fontSize:29,fontWeight:600,marginTop:6}}>{condition.description}</div>
          <div style={{fontSize:23,color:palette.muted,marginTop:3}}>Sensação de {rounded(c.apparent_temperature,"°C")}</div>
        </div>
        <WeatherIcon kind={condition.kind} size={156}/>
      </div>
      <div style={{...row,marginTop:20,gap:12}}>
        {metrics.map(metric => <div key={metric.type} style={{...column,flex:1,backgroundColor:palette.panel,borderRadius:17,padding:13,height:106,gap:5}}>
          <MetricIcon type={metric.type}/>
          <div style={{fontSize:23,color:palette.muted}}>{metric.label}</div>
          <div style={{fontSize:30,fontWeight:700}}>{metric.value}</div>
        </div>)}
      </div>
      <div style={{...column,borderTop:`1px solid ${palette.line}`,marginTop:24,paddingTop:17}}>
        <div style={{...row,justifyContent:"space-between",alignItems:"center"}}><div style={{fontSize:27,fontWeight:700}}>Próximos dias</div><div style={{fontSize:18,color:palette.muted}}>Máx. / Mín. (°C)</div></div>
        <div style={{...row,marginTop:14,justifyContent:"space-between"}}>
          {d.time.slice(0,5).map((date,i) => <div key={date} style={{...column,alignItems:"center",width:128,gap:3}}>
            <div style={{fontSize:23,color:palette.muted,fontWeight:600}}>{weekday(date,i)}</div>
            <WeatherIcon kind={describeWeather(d.weather_code[i] ?? null).kind} size={75}/>
            <div style={{...row,alignItems:"center",gap:10}}>
              <div style={{fontSize:29,fontWeight:700}}>{rounded(d.temperature_2m_max[i],"°")}</div>
              <div style={{fontSize:24,color:palette.muted}}>{rounded(d.temperature_2m_min[i],"°")}</div>
            </div>
            <div style={{...row,alignItems:"center",fontSize:18,color:palette.blue}}>{rounded(d.precipitation_probability_max[i],"%")} chuva</div>
          </div>)}
        </div>
      </div>
      <div style={{...row,borderTop:`1px solid ${palette.line}`,paddingTop:12,marginTop:"auto",justifyContent:"space-between",fontSize:16,color:palette.muted}}>
        <div>{isDemo ? "DADOS FICTÍCIOS • apenas demonstração" : label}</div>
        <div>Open-Meteo.com</div>
      </div>
      </div>
    </div>,
    {width:CARD_WIDTH,height:CARD_HEIGHT,headers:{"Cache-Control":isDemo?"no-store":"public, max-age=60, s-maxage=600, stale-while-revalidate=60"}}
  );
}

export function renderError(message: string) {
  return new ImageResponse(
    <div style={{...column,width:"100%",height:"100%",backgroundColor:palette.bg,color:palette.white,alignItems:"center",justifyContent:"center",fontFamily:"sans-serif"}}>
      <div style={{...column,width:668,borderLeft:"6px solid #e9b55b",paddingLeft:20}}>
      <div style={{fontSize:26,color:palette.warm,fontWeight:700}}>CLIMA • AVISO</div>
      <div style={{fontSize:32,fontWeight:700,marginTop:16}}>{message}</div>
      <div style={{fontSize:21,color:palette.muted,marginTop:18}}>Exemplo: !clima Florianópolis, SC</div>
      </div>
    </div>,{width:CARD_WIDTH,height:CARD_HEIGHT,headers:{"Cache-Control":"no-store"}}
  );
}
