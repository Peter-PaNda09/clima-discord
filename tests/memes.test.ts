import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, mkdir, writeFile, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {demoReport} from "../src/demo.js";
import {memeCategories,rainIntensity,defaultOptions,layouts,HEAVY_RAIN_THRESHOLD_MM_H} from "../src/appearance.js";
import {loadMeme,imageInfo,fitMeme} from "../src/memes.js";
import {renderWeather} from "../src/card.js";
import {fetchWeather} from "../src/weather.js";

test("Chuva forte por acumulado e intervalo, não por chance diária; calor/frio primeiro",()=>{
  const strong=demoReport("chuva-forte"), light=demoReport("chuva-fraca");
  assert.equal(rainIntensity(strong),12);
  assert.equal(rainIntensity(light),1.2);
  assert.deepEqual(memeCategories(strong),["chuva"]);
  assert.deepEqual(memeCategories(light),[]);
  assert.deepEqual(memeCategories(demoReport("calor-chuva")),["calor","chuva"]);
  assert.deepEqual(memeCategories(demoReport("frio-chuva")),["frio","chuva"]);
  assert.deepEqual(memeCategories(demoReport("tempestade")),["chuva"]);
  const boundary=demoReport("chuva-forte");
  Object.assign(boundary.weather.current,{rain:1,showers:1.5,precipitation:2.5,interval:900});
  assert.equal(rainIntensity(boundary),HEAVY_RAIN_THRESHOLD_MM_H);
  assert.deepEqual(memeCategories(boundary),["chuva"]);
  boundary.weather.current.interval=3600;
  assert.equal(rainIntensity(boundary),2.5);
  assert.deepEqual(memeCategories(boundary),[]);
  boundary.weather.current.interval=0;
  assert.equal(rainIntensity(boundary),undefined);
  // Modelo sem separação rain/showers: precipitação total só com condição de chuva.
  Object.assign(boundary.weather.current,{interval:900,rain:null,showers:null,precipitation:3,weather_code:65});
  assert.equal(rainIntensity(boundary),12);
  boundary.weather.current.weather_code=71;
  assert.equal(rainIntensity(boundary),undefined);
  const clear=demoReport("dia");
  clear.weather.daily.precipitation_probability_max[0]=100;
  assert.deepEqual(memeCategories(clear),[]);
  const missing=demoReport("chuva-forte");
  Object.assign(missing.weather.current,{rain:null,showers:null,precipitation:null});
  assert.equal(rainIntensity(missing),undefined);
  assert.deepEqual(memeCategories(missing),[]);
});

test("Consulta pede precipitação e acumulados líquidos em mm na mesma chamada",async(t)=>{
  const demo=demoReport("chuva-forte");
  const mock=t.mock.method(globalThis,"fetch",async(input:URL|string)=>{
    const url=new URL(input);
    const current=url.searchParams.get("current")?.split(",");
    for(const name of ["precipitation","rain","showers"])assert.ok(current?.includes(name));
    assert.equal(url.searchParams.get("precipitation_unit"),"mm");
    return Response.json(demo.weather);
  });
  assert.deepEqual(await fetchWeather(demo.location),demo.weather);
  assert.equal(mock.mock.callCount(),1);
});

const fixture=(name:string)=>readFile(new URL("./fixtures/"+name,import.meta.url));

test("JPEG horizontal, vertical progressivo e quadrado têm proporções ajustadas e renderizam em todos os layouts",async()=>{
  const root=await mkdtemp(join(tmpdir(),"clima-jpg-"));
  try{
    const dir=join(root,"chuva");await mkdir(dir);
    for(const [name,width,height] of [["meme-paisagem.jpg",320,100],["meme-retrato.jpg",100,320],["meme-quadrado.jpg",180,180]] as const){
      const data=await fixture(name);
      assert.deepEqual(imageInfo(data),{mime:"image/jpeg",width,height});
      const path=join(dir,name);
      await writeFile(path,data);
      const report=demoReport("chuva-forte");
      const asset=await loadMeme(report,defaultOptions,root);
      assert.ok(asset);assert.equal(asset.filename,name);
      assert.equal(asset.width,width);assert.equal(asset.height,height);
      const fitted=fitMeme(asset,682,228);
      assert.ok(fitted.width<=682&&fitted.height<=228);
      assert.ok(Math.abs(fitted.width/fitted.height-width/height)<0.02);
      for(const layout of ["padrao","compacto","meme"] as const){
        const png: Buffer=Buffer.from(await renderWeather(report,true,{...defaultOptions,layout},asset).arrayBuffer());
        assert.equal(png.readUInt32BE(16),layouts[layout].width);
        assert.equal(png.readUInt32BE(20),layouts[layout].height);
        assert.equal(png.subarray(-12).toString("hex"),"0000000049454e44ae426082");
      }
      await rm(path);
    }
    const broken=await fixture("meme-quadrado.jpg");
    assert.equal(imageInfo(broken.subarray(0,25)),undefined);
    assert.equal(imageInfo(Buffer.alloc(2*1024*1024+1)),undefined);
  }finally{await rm(root,{recursive:true,force:true})}
});

test("Rain memes: fallback, priority, no meme for drizzle, stable selection, disabled",async()=>{
  const root=await mkdtemp(join(tmpdir(),"clima-priority-"));
  try{
    for(const name of ["calor","frio","chuva"])await mkdir(join(root,name));
    const jpg=await fixture("meme-quadrado.jpg");
    for(const name of ["calor","frio","chuva"])await writeFile(join(root,name,name+".jpg"),jpg);
    const opts={...defaultOptions,bucket:"42"};
    const pick=async(scenario:string)=> (await loadMeme(demoReport(scenario),opts,root))?.filename;
    assert.equal(await pick("calor-chuva"),"calor.jpg");
    assert.equal(await pick("frio-chuva"),"frio.jpg");
    assert.equal(await pick("chuva-forte"),"chuva.jpg");
    assert.equal(await pick("chuva-fraca"),undefined);
    assert.equal(await pick("chuva-forte"),"chuva.jpg");
    assert.equal(await loadMeme(demoReport("chuva-forte"),{...opts,memes:false},root),undefined);
    await rm(join(root,"calor","calor.jpg"));
    assert.equal(await pick("calor-chuva"),"chuva.jpg");
    await rm(join(root,"chuva","chuva.jpg"));
    assert.equal(await pick("chuva-forte"),undefined);
  }finally{await rm(root,{recursive:true,force:true})}
});
