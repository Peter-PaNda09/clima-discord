import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createBlobMemeLoader,memeSource,readBounded,type BlobMemeClient} from "../src/blob-memes.js";
import {demoReport} from "../src/demo.js";
import {defaultOptions} from "../src/appearance.js";
import {renderWeather} from "../src/card.js";

const opts={...defaultOptions,bucket:"1234"};
const fixture=()=>readFile(new URL("./fixtures/meme-quadrado.jpg",import.meta.url));
const entry=(pathname:string,size:number,etag="v1")=>({pathname,size,etag});

test("Origem de memes: pasta local no dev e Blob autenticado no deployment",()=>{
  assert.equal(memeSource({}),"local");
  assert.equal(memeSource({VERCEL:"1"}),"blob");
  assert.equal(memeSource({BLOB_STORE_ID:"store_teste"}),"blob");
  assert.equal(memeSource({CLIMA_MEMES_SOURCE:"local",VERCEL:"1"}),"local");
  assert.equal(memeSource({CLIMA_MEMES_SOURCE:"blob"}),"blob");
});

test("Blob: clima normal e memes desativados não consomem operações",async()=>{
  const client:BlobMemeClient={list:async()=>{throw new Error("list inesperado")},read:async()=>{throw new Error("get inesperado")}};
  let calls=0;
  const load=createBlobMemeLoader({list:async(s)=>{calls++;return client.list(s)},read:async(p,s)=>{calls++;return client.read(p,s)}});
  assert.equal(await load(demoReport("dia"),opts),undefined);
  assert.equal(await load(demoReport("chuva-fraca"),opts),undefined);
  assert.equal(await load(demoReport("calor"),{...opts,memes:false}),undefined);
  assert.equal(calls,0);
});

test("Blob: prioridade, caminhos restritos, tamanho, cache e renderização",async()=>{
  const jpeg=await fixture(),paths:string[]=[];
  let clock=1000,lists=0;
  const rows=[
    entry("memes/calor/hot.jpg",jpeg.length),
    entry("memes/frio/cold.jpg",jpeg.length),
    entry("memes/chuva/rain.jpg",jpeg.length),
    entry("memes/chuva/large.jpg",3*1024*1024),
    entry("memes/chuva/nested/no.jpg",jpeg.length),
    entry("memes/chuva/not-image.txt",jpeg.length),
    entry("other/secret.jpg",jpeg.length),
  ];
  const load=createBlobMemeLoader({
    list:async()=>{lists++;return rows},
    read:async(path)=>{paths.push(path);return jpeg}
  },()=>clock);
  const heat=await load(demoReport("calor-chuva"),opts);
  assert.equal(heat?.filename,"hot.jpg");
  assert.equal((await load(demoReport("frio-chuva"),opts))?.filename,"cold.jpg");
  const rain=await load(demoReport("chuva-forte"),opts);
  assert.equal(rain?.filename,"rain.jpg");
  assert.equal((await load(demoReport("chuva-forte"),opts))?.filename,"rain.jpg");
  assert.equal(lists,1);
  assert.deepEqual(paths,["memes/calor/hot.jpg","memes/frio/cold.jpg","memes/chuva/rain.jpg"]);
  const png=Buffer.from(await renderWeather(demoReport("chuva-forte"),true,{...opts,layout:"meme"},rain).arrayBuffer());
  assert.equal(png.readUInt32BE(16),760);assert.equal(png.readUInt32BE(20),826);
  // Após 10 min, o conteúdo é renovado; após 30 min, renova o catálogo.
  clock+=11*60*1000;
  await load(demoReport("chuva-forte"),opts);
  assert.equal(lists,1);assert.equal(paths.length,4);
  clock+=20*60*1000;
  rows[2]=entry("memes/chuva/new.jpg",jpeg.length,"v2");
  assert.equal((await load(demoReport("chuva-forte"),opts))?.filename,"new.jpg");
  assert.equal(lists,2);assert.equal(paths.at(-1),"memes/chuva/new.jpg");
});

test("Blob: chamadas simultâneas compartilham listagem e leitura",async()=>{
  const jpeg=await fixture();
  let lists=0,reads=0;
  const wait=()=>new Promise<void>(resolve=>setTimeout(resolve,15));
  const load=createBlobMemeLoader({list:async()=>{lists++;await wait();return[entry("memes/calor/a.jpg",jpeg.length)]},
    read:async()=>{reads++;await wait();return jpeg}});
  const results=await Promise.all(Array.from({length:6},()=>load(demoReport("calor"),opts)));
  assert.ok(results.every(x=>x?.filename==="a.jpg"));assert.equal(lists,1);assert.equal(reads,1);
});

test("Blob: ausência, falha de rede, imagem inválida e alternativa de chuva",async()=>{
  const jpeg=await fixture();
  const load=createBlobMemeLoader({list:async()=>[entry("memes/calor/bad.jpg",10),entry("memes/chuva/rain.jpg",jpeg.length)],
    read:async(path)=>path.includes("calor")?Buffer.from("inválido"):jpeg});
  assert.equal((await load(demoReport("calor-chuva"),opts))?.filename,"rain.jpg");
  assert.equal(await load(demoReport("calor"),opts),undefined);
  let count=0;
  const unavailable=createBlobMemeLoader({list:async()=>{count++;throw new Error("simulação de falha Blob")},read:async()=>{throw new Error("get inesperado")}});
  assert.equal(await unavailable(demoReport("calor"),opts),undefined);
  assert.equal(await unavailable(demoReport("calor"),opts),undefined);
  assert.equal(count,1);
});

test("Blob: limite de stream protege imagens de tamanho inesperado",async()=>{
  const stream=new ReadableStream<Uint8Array>({start(c){c.enqueue(Uint8Array.of(1,2));c.enqueue(Uint8Array.of(3,4));c.close()}});
  assert.deepEqual(await readBounded(stream,4),Buffer.from([1,2,3,4]));
  let cancelled=false;
  const big=new ReadableStream<Uint8Array>({start(c){c.enqueue(new Uint8Array(5))},cancel(){cancelled=true}});
  assert.equal(await readBounded(big,4),undefined);assert.equal(cancelled,true);
});
