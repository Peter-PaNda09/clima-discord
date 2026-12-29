// Servidor de desenvolvimento local, sem exigir conta da Vercel.
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {GET, HEAD} from "./src/clima.js";
import {demoReport} from "./src/demo.js";
import {parseOptions} from "./src/appearance.js";
import {loadConfiguredMeme,memeSource} from "./src/blob-memes.js";
import {renderWeather} from "./src/card.js";
const port = Number(process.env.PORT || 3000);
createServer(async(req,res)=>{
  try {
    const url = new URL(req.url || "/", "http://localhost:"+port);
    let response:Response;
    if(url.pathname === "/api/clima") response = await (req.method === "HEAD" ? HEAD : GET)(new Request(url, { method: req.method === "HEAD" ? "HEAD" : "GET" }));
    else if(url.pathname === "/demo.png") {
      const report=demoReport(url.searchParams.get("cenario")),options=parseOptions(url.searchParams);
      const meme=await loadConfiguredMeme(report,options);
      try {
        const image=renderWeather(report,true,options,meme);
        response=new Response(await image.arrayBuffer(),{headers:image.headers});
        response.headers.set("X-Clima-Meme",meme?memeSource():"none");
      } catch {
        response=renderWeather(report,true,options);
        response.headers.set("X-Clima-Meme","none");
      }
      response.headers.set("Cache-Control", "no-store");
    }
    else if(url.pathname === "/") response = new Response(await readFile(new URL("./public/index.html", import.meta.url)),{headers:{"content-type":"text/html; charset=utf-8"}});
    else response = new Response("Não encontrado",{status:404});
    res.writeHead(response.status,Object.fromEntries(response.headers.entries()));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch(e) {console.error(e);res.writeHead(500);res.end("Erro interno");}
}).listen(port,"127.0.0.1",()=>console.log(`API local: http://localhost:${port} | Demo: http://localhost:${port}/demo.png`));
