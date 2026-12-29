import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, mkdir, writeFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {demoReport} from "../src/demo.js";
import {automaticTheme,selectTheme,parseOptions,layouts,temperatureCategory,defaultOptions} from "../src/appearance.js";
import {loadMeme} from "../src/memes.js";
import {renderWeather,renderError} from "../src/card.js";
import {GET,HEAD} from "../src/clima.js";
const dimensions=(b:Buffer)=>[b.readUInt32BE(16),b.readUInt32BE(20)];
const buffer=async(r:Response)=>Buffer.from(await r.arrayBuffer());

test("Temas automáticos, manuais e parâmetros inválidos",()=>{
  for(const [scenario,expected] of [["calor","calor"],["frio","frio"],["dia","dia"],["noite","noite"],["chuva","chuva"],["nublado","nublado"],["tempestade","tempestade"]] as const)
    assert.equal(automaticTheme(demoReport(scenario)),expected);
  assert.equal(selectTheme(demoReport("calor"),parseOptions(new URLSearchParams("tema=claro"))),"claro");
  assert.equal(parseOptions(new URLSearchParams("layout=foo&tema=constructor")).layout,"padrao");
  assert.equal(parseOptions(new URLSearchParams("layout=foo&tema=constructor")).theme,"auto");
  assert.equal(temperatureCategory(32),"calor");
  assert.equal(temperatureCategory(10),"frio");
  assert.equal(temperatureCategory(20),undefined);
  assert.equal(temperatureCategory(null),undefined);
});

test("PNG de todos os layouts e avisos têm as dimensões prometidas",async()=>{
  for(const name of ["padrao","compacto","meme"] as const){
    const opts={...defaultOptions,layout:name};
    const expected=[layouts[name].width,layouts[name].height];
    assert.deepEqual(dimensions(await buffer(renderWeather(demoReport("noite"),true,opts))),expected);
    assert.deepEqual(dimensions(await buffer(renderError("Cidade não encontrada.",opts))),expected);
  }
});

test("Memes locais: escolha estável, temperatura, desativação e arquivos inválidos",async()=>{
  const root=await mkdtemp(join(tmpdir(),"clima-memes-"));
  try {
    await mkdir(join(root,"calor")); await mkdir(join(root,"frio"));
    const opts={...defaultOptions,bucket:"42"};
    assert.equal(await loadMeme(demoReport("calor"),opts,root),undefined);
    // Imagem fictícia pequena e válida; não adiciona material externo ao repositório.
    const png=await buffer(renderError("Exemplo de arquivo para teste.",{...opts,layout:"compacto"}));
    await writeFile(join(root,"calor","01.png"),png);
    await writeFile(join(root,"calor","02.png"),png);
    await writeFile(join(root,"calor","invalido.jpg"),"arquivo inválido");
    await writeFile(join(root,"calor","gigante.png"),Buffer.alloc(2*1024*1024+1));
    await writeFile(join(root,"frio","frio.png"),png);
    const selected=await loadMeme(demoReport("calor"),opts,root);
    assert.ok(selected);
    assert.match(selected.src,/^data:image\/png;base64,/);
    assert.equal((await loadMeme(demoReport("calor"),opts,root))?.filename,selected.filename);
    assert.equal(await loadMeme(demoReport("dia"),opts,root),undefined);
    assert.equal(await loadMeme(demoReport("calor"),{...opts,memes:false},root),undefined);
    assert.equal((await loadMeme(demoReport("frio"),opts,root))?.filename,"frio.png");
    for(const layout of ["padrao","compacto","meme"] as const){
      const png=await buffer(renderWeather(demoReport("calor"),true,{...opts,layout},selected));
      assert.deepEqual(dimensions(png),[layouts[layout].width,layouts[layout].height]);
    }
  }finally{await rm(root,{recursive:true,force:true})}
});

test("GET e HEAD no compacto, erro e sucesso têm dimensões iguais, JSON permanece compatível",async(t)=>{
  const demo=demoReport("dia");
  let fail=true;
  t.mock.method(globalThis,"fetch",async(input:URL|string)=>{
    const url=new URL(input);
    if(fail)return new Response(null,{status:503});
    return url.hostname==="geocoding-api.open-meteo.com"?Response.json({results:[demo.location]}):Response.json(demo.weather);
  });
  const url="http://localhost/api/clima?cidade=Florianopolis&layout=compacto&tema=claro&memes=off";
  const warning=await GET(new Request(url)); assert.equal(warning.headers.get("cache-control"),"no-store");
  assert.deepEqual(dimensions(await buffer(warning)),[760,520]);
  fail=false;
  const good=await GET(new Request(url)); assert.equal(good.status,200);
  const png=await buffer(good); assert.deepEqual(dimensions(png),[760,520]);
  assert.equal(Number(good.headers.get("content-length")),png.length);
  const head=await HEAD(new Request(url,{method:"HEAD"}));
  assert.equal(head.status,200); assert.equal(Number(head.headers.get("content-length")),png.length);
  assert.equal((await head.arrayBuffer()).byteLength,0);
  const json=await GET(new Request(url+"&format=json"));
  assert.deepEqual(await json.json(),demo);
});
