import React from "react";
import { ImageResponse } from "@vercel/og";
import { describeWeather, rounded, weekday, type WeatherReport } from "./weather.js";
import { CARD_WIDTH, CARD_HEIGHT, defaultOptions, layouts, palettes, selectTheme, type CardOptions, type ThemeName } from "./appearance.js";
import { fitMeme, type MemeAsset } from "./memes.js";
export {CARD_WIDTH,CARD_HEIGHT};

const flex = {display:"flex",boxSizing:"border-box"} as const;
const col = {...flex,flexDirection:"column"} as const;
const row = {...flex,flexDirection:"row"} as const;
type Palette = typeof palettes[ThemeName];
type Kind = ReturnType<typeof describeWeather>["kind"];
type Density = "regular" | "compact" | "meme";

function WeatherIcon({kind,p,size=100}: {kind:Kind;p:Palette;size?:number}) {
  const sunny = kind==="sun", night = kind==="moon";
  const sun = <g>
    <circle cx="62" cy="31" r="17" fill={p.sun}/>
    <circle cx="62" cy="31" r="11" fill="#FFF0B6" opacity="0.55"/>
    {[0,45,90,135,180,225,270,315].map(a=><line key={a} x1="62" y1="6" x2="62" y2="0" stroke={p.sun} strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${a} 62 31)`}/>)}
  </g>;
  const moon = <g>
    <path d="M67 7C48 12 43 35 57 48C70 60 88 52 93 37C75 43 61 23 67 7Z" fill="#E1E7FF"/>
    <path d="M78 13L80 19L86 21L80 23L78 29L76 23L70 21L76 19Z" fill="#FAE6AD"/>
    <circle cx="92" cy="10" r="2.5" fill="#FAE6AD"/>
  </g>;
  const cloud = <g>
    <path d="M17 65C1 65 3 44 18 40C20 21 43 17 55 36C70 28 88 42 88 53C88 62 80 69 71 69H18Z" fill={p.iconShade}/>
    <path d="M18 59C9 59 6 46 20 42C22 23 43 21 54 40C66 33 82 41 83 52C83 59 77 63 69 63H20Z" fill={p.iconCloud}/>
    <path d="M19 49C22 35 37 30 46 41" fill="none" stroke="#FFFFFF" opacity=".36" strokeWidth="3.5" strokeLinecap="round"/>
  </g>;
  return <svg width={size} height={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    {sunny ? <g transform="translate(-12 19)">{sun}</g> : null}
    {night ? <g transform="translate(-15 14)">{moon}</g> : null}
    {kind==="partly" ? sun : null}
    {kind==="partly-night" ? moon : null}
    {["partly","partly-night","cloud","fog","rain","snow","storm"].includes(kind) ? cloud : null}
    {kind==="fog" ? <g stroke={p.iconShade} strokeWidth="4.5" strokeLinecap="round"><path d="M16 78H84"/><path d="M25 90H72"/></g> : null}
    {kind==="rain" || kind==="storm" ? <g stroke={p.rain} strokeWidth="5" strokeLinecap="round"><path d="M25 76L20 87M76 76L71 87"/>{kind==="rain" ? <path d="M51 77L45 92"/>:null}</g> : null}
    {kind==="storm" ? <path d="M51 65L39 82H49L44 98L65 76H54L60 65Z" fill={p.sun}/> : null}
    {kind==="snow" ? <g fill={p.iconCloud}>{[25,50,75].map((x,i)=><g key={x} transform={`translate(${x} ${i===1?89:80})`} stroke={p.iconCloud} strokeWidth="2.8" strokeLinecap="round"><path d="M-5 0H5M0 -5V5M-3.5 -3.5L3.5 3.5M-3.5 3.5L3.5 -3.5"/></g>)}</g>:null}
    {kind==="unknown" ? <g stroke={p.muted} strokeWidth="5" strokeLinecap="round"><path d="M31 32A20 20 0 1 1 54 53L50 66" fill="none"/><circle cx="50" cy="80" r="2"/></g>:null}
  </svg>;
}

function MetricIcon({type,p,size}: {type:"humidity"|"wind"|"rain";p:Palette;size:number}) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={p.accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    {type==="humidity" ? <><path d="M16 3C11 10 6 15 6 21A10 10 0 0 0 26 21C26 15 21 10 16 3Z"/><path d="M11 21A5 5 0 0 0 16 26"/></>:null}
    {type==="wind" ? <><path d="M3 11H22A4 4 0 1 0 18 7"/><path d="M3 17H27A4 4 0 1 0 23 21"/><path d="M6 23H17"/></>:null}
    {type==="rain" ? <><path d="M7 17A5 5 0 0 1 6 7A8 8 0 0 1 21 7A5 5 0 1 1 24 17H7Z"/><path d="M10 21L7 27M17 21L14 27M24 21L21 27"/></>:null}
  </svg>;
}
function fit(text:string,n:number){return text.length>n?text.slice(0,n-1)+"…":text;}
function modelLabel(report:WeatherReport){
  const c=report.weather.current;
  const date=c.time?.slice(0,10).split("-");
  const time=c.time?.split("T")[1]?.slice(0,5);
  return date?.length===3&&time?`Modelo: ${date[2]}/${date[1]} às ${time} (hora local)`:"Condições atuais";
}
function Header({report,p,density,isDemo}: {report:WeatherReport;p:Palette;density:Density;isDemo:boolean}){
  const c=report.weather.current,location=report.location;
  const isCompact=density==="compact",isMeme=density==="meme";
  return <div style={{...col,flexShrink:0,height:isCompact?66:isMeme?88:108,justifyContent:"center"}}>
    <div style={{...row,justifyContent:"space-between",alignItems:"center",fontSize:isCompact?14:17,fontWeight:700,color:p.accent}}>
      <div>TEMPO AGORA</div>
      <div style={{fontSize:isCompact?13:15,color:p.muted}}>{isDemo?"DEMONSTRAÇÃO":c.is_day===0?"NOITE":"DIA"}</div>
    </div>
    <div style={{fontSize:location.name.length>25?(isCompact?27:32):(isCompact?32:isMeme?36:43),fontWeight:700,lineHeight:1.1,marginTop:isCompact?2:5}}>{fit(location.name,38)}</div>
    <div style={{fontSize:isCompact?16:20,color:p.muted,marginTop:2,lineHeight:1.1}}>{fit([location.admin1,location.country].filter(Boolean).join(" · "),65)}</div>
  </div>;
}
function Hero({report,p,density,meme}: {report:WeatherReport;p:Palette;density:Density;meme?:MemeAsset}){
  const c=report.weather.current;
  const cond=describeWeather(c.weather_code,c.is_day??1);
  const compact=density==="compact", large=density==="regular";
  const height=large?207:compact?120:118, imageHeight=large?166:94;
  const thumbnail=meme&&density!=="meme";
  const fitted=thumbnail?fitMeme(meme,large?239:182,imageHeight-8):undefined;
  return <div style={{...row,flexShrink:0,height,alignItems:"center",justifyContent:"space-between",padding:large?20:12,borderRadius:large?25:18,border:`1px solid ${p.edge}`,backgroundColor:p.hero}}>
    <div style={{...col,flex:1,minWidth:0,justifyContent:"center"}}>
      <div style={{...row,alignItems:"flex-start",color:p.text}}>
        <div style={{fontSize:large?86:compact?52:57,lineHeight:1,fontWeight:700}}>{rounded(c.temperature_2m,"°")}</div>
        {typeof c.temperature_2m==="number" && Number.isFinite(c.temperature_2m)?<div style={{fontSize:large?27:18,fontWeight:600,color:p.muted,marginTop:large?12:7,marginLeft:3}}>C</div>:null}
      </div>
      <div style={{...row,alignItems:"center",gap:4,marginTop:large?4:2}}>
        {thumbnail?<WeatherIcon kind={cond.kind} size={large?37:25} p={p}/>:null}
        <div style={{fontSize:large?25:19,fontWeight:700,lineHeight:1.08}}>{cond.description}</div>
      </div>
      <div style={{fontSize:large?20:16,color:p.muted,marginTop:large?5:3}}>Sensação de {rounded(c.apparent_temperature,"°C")}</div>
    </div>
    {thumbnail && fitted ? <div style={{...flex,flexShrink:0,width:fitted.width+8,height:fitted.height+8,alignItems:"center",justifyContent:"center",padding:4,backgroundColor:p.bg,borderRadius:15,overflow:"hidden"}}>
      <img width={fitted.width} height={fitted.height} src={meme.src} style={{objectFit:"contain",borderRadius:10}}/>
    </div>:<div style={{...flex,flexShrink:0,width:large?248:150,height:height-24,justifyContent:"center",alignItems:"center"}}>
      <WeatherIcon kind={cond.kind} size={large?164:97} p={p}/>
    </div>}
  </div>;
}
function MemePanel({meme,p}:{meme:MemeAsset;p:Palette}){
  const fitted=fitMeme(meme,682,228);
  return <div style={{...flex,flexShrink:0,height:246,padding:8,backgroundColor:p.hero,border:`1px solid ${p.edge}`,borderRadius:18,alignItems:"center",justifyContent:"center",overflow:"hidden"}}>
    <img src={meme.src} width={fitted.width} height={fitted.height} style={{objectFit:"contain",borderRadius:10}}/>
  </div>;
}
/** Imagens verticais/quadradas ganham altura compartilhando o bloco principal. */
function TallMemePanel({report,meme,p}:{report:WeatherReport;meme:MemeAsset;p:Palette}){
  const c=report.weather.current,cond=describeWeather(c.weather_code,c.is_day??1);
  const fitted=fitMeme(meme,362,347);
  return <div style={{...row,flexShrink:0,height:375,padding:13,gap:12,backgroundColor:p.hero,border:`1px solid ${p.edge}`,borderRadius:18,alignItems:"center"}}>
    <div style={{...col,flex:1,minWidth:0,height:347,justifyContent:"center",alignItems:"center",gap:4}}>
      <WeatherIcon kind={cond.kind} size={128} p={p}/>
      <div style={{...row,alignItems:"flex-start",color:p.text}}>
        <div style={{fontSize:72,lineHeight:1,fontWeight:700}}>{rounded(c.temperature_2m,"°")}</div>
        {typeof c.temperature_2m==="number"&&Number.isFinite(c.temperature_2m)?<div style={{fontSize:24,color:p.muted,marginTop:11,marginLeft:3}}>C</div>:null}
      </div>
      <div style={{fontSize:22,fontWeight:700,textAlign:"center"}}>{cond.description}</div>
      <div style={{fontSize:17,color:p.muted,textAlign:"center"}}>Sensação de {rounded(c.apparent_temperature,"°C")}</div>
    </div>
    <div style={{...flex,flexShrink:0,width:362,height:347,alignItems:"center",justifyContent:"center",borderRadius:10,overflow:"hidden"}}>
      <img src={meme.src} width={fitted.width} height={fitted.height} style={{objectFit:"contain",borderRadius:10}}/>
    </div>
  </div>;
}
function Metrics({report,p,density}:{report:WeatherReport;p:Palette;density:Density}){
  const c=report.weather.current,d=report.weather.daily,large=density==="regular";
  const data=[
    {type:"humidity" as const,label:"Umidade",value:rounded(c.relative_humidity_2m,"%")},
    {type:"wind" as const,label:"Vento",value:rounded(c.wind_speed_10m," km/h")},
    {type:"rain" as const,label:"Chuva hoje",value:rounded(d.precipitation_probability_max[0],"%")}
  ];
  return <div style={{...row,flexShrink:0,gap:large?10:8,height:large?104:density==="meme"?76:78}}>
    {data.map(metric=><div key={metric.type} style={{...col,flex:1,minWidth:0,justifyContent:"center",padding:large?14:10,border:`1px solid ${p.edge}`,borderRadius:large?17:13,backgroundColor:p.panel,gap:large?7:3}}>
      <div style={{...row,alignItems:"center",gap:6,color:p.muted,fontSize:large?19:16}}>
        <MetricIcon type={metric.type} p={p} size={large?27:22}/><div>{metric.label}</div>
      </div>
      <div style={{fontSize:large?29:24,fontWeight:700,lineHeight:1}}>{metric.value}</div>
    </div>)}
  </div>;
}
function Forecast({report,p,density}:{report:WeatherReport;p:Palette;density:Density}){
  const d=report.weather.daily,large=density==="regular",compact=density==="compact";
  return <div style={{...col,flexShrink:0,height:large?246:compact?150:155,backgroundColor:p.panel,border:`1px solid ${p.edge}`,padding:large?18:10,borderRadius:large?22:15,justifyContent:"space-between"}}>
    <div style={{...row,alignItems:"center",justifyContent:"space-between"}}>
      <div style={{fontSize:large?24:18,fontWeight:700}}>Próximos dias</div>
      <div style={{fontSize:large?17:14,color:p.muted}}>Máx. / Mín. (°C)</div>
    </div>
    <div style={{...row,justifyContent:"space-between",alignItems:"center",flex:1,marginTop:large?8:2}}>
      {d.time.slice(0,5).map((date,i)=><div key={date} style={{...col,width:large?126:122,alignItems:"center",justifyContent:"center",gap:large?7:2}}>
        <div style={{fontSize:large?20:16,color:p.muted,fontWeight:600}}>{weekday(date,i)}</div>
        <WeatherIcon kind={describeWeather(d.weather_code[i]??null).kind} p={p} size={large?68:compact?38:46}/>
        <div style={{...row,alignItems:"center",gap:6}}>
          <div style={{fontSize:large?26:20,fontWeight:700}}>{rounded(d.temperature_2m_max[i],"°")}</div>
          <div style={{fontSize:large?23:17,color:p.muted}}>{rounded(d.temperature_2m_min[i],"°")}</div>
        </div>
        <div style={{fontSize:large?16:13,color:p.accent}}>{rounded(d.precipitation_probability_max[i],"%")} chuva</div>
      </div>)}
    </div>
  </div>;
}
function Footer({report,p,isDemo,density}:{report:WeatherReport;p:Palette;isDemo:boolean;density:Density}){
  return <div style={{...row,flexShrink:0,marginTop:"auto",height:density==="regular"?26:24,alignItems:"center",justifyContent:"space-between",fontSize:density==="regular"?16:14,color:p.muted}}>
    <div>{isDemo?"Dados fictícios · demonstração":modelLabel(report)}</div><div>Open-Meteo.com</div>
  </div>;
}

export function renderWeather(report:WeatherReport,isDemo=false,options:CardOptions=defaultOptions,meme?:MemeAsset){
  const p=palettes[selectTheme(report,options)];
  const density:Density=options.layout==="compacto"?"compact":options.layout==="meme"&&meme?"meme":"regular";
  const size=layouts[options.layout];
  const padding=density==="compact"?22:30;
  return new ImageResponse(<div style={{...col,width:size.width,height:size.height,justifyContent:"center",alignItems:"center",backgroundColor:p.bg,backgroundImage:`linear-gradient(150deg, ${p.bg}, ${p.end})`,fontFamily:"sans-serif",color:p.text}}>
    <div style={{...col,width:size.width-2*padding,height:size.height-2*padding,gap:density==="compact"?8:density==="meme"?11:14}}>
    <Header report={report} p={p} density={density} isDemo={isDemo}/>
    {density==="meme"&&meme&&meme.width/meme.height<=1.15?
      <TallMemePanel report={report} meme={meme} p={p}/>:
      <><Hero report={report} p={p} density={density} meme={meme}/>
      {density==="meme"&&meme?<MemePanel meme={meme} p={p}/>:null}</>}
    <Metrics report={report} p={p} density={density}/>
    <Forecast report={report} p={p} density={density}/>
    <Footer report={report} p={p} density={density} isDemo={isDemo}/>
    </div>
  </div>,{...size,headers:{"Cache-Control":isDemo?"no-store":"public, max-age=60"}});
}

export function renderError(message:string,options:CardOptions=defaultOptions){
  const size=layouts[options.layout], p=palettes.escuro;
  return new ImageResponse(<div style={{...col,width:"100%",height:"100%",backgroundColor:p.bg,backgroundImage:`linear-gradient(150deg, ${p.bg}, ${p.end})`,justifyContent:"center",alignItems:"center",fontFamily:"sans-serif",color:p.text}}>
    <div style={{...col,width:668,borderLeft:"6px solid #FFBB77",paddingLeft:22,gap:14}}>
      <div style={{fontSize:24,fontWeight:700,color:"#FFBB77"}}>CLIMA · AVISO</div>
      <div style={{fontSize:31,fontWeight:700}}>{message}</div>
      <div style={{fontSize:20,color:p.muted}}>Exemplo: !clima Florianópolis, SC</div>
    </div>
  </div>,{...size,headers:{"Cache-Control":"no-store"}});
}
