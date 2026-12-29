import {get,list} from "@vercel/blob";
import {memeCategories,type MemeCategory,type CardOptions} from "./appearance.js";
import {loadMeme,MAX_BYTES,MAX_FILES,orderedMemes,toMemeAsset,type MemeAsset} from "./memes.js";
import type {WeatherReport} from "./weather.js";

const PREFIX="memes/";
const CATALOG_TTL=30*60*1000;
const IMAGE_TTL=10*60*1000;
const FAIL_TTL=60*1000;
const MAX_CACHE_BYTES=8*1024*1024;
const MAX_CACHE_FILES=8;
const MAX_DOWNLOADS=3;
const categories=["calor","frio","chuva"] as const;
type BlobEntry={pathname:string;size:number;etag:string};
export type BlobMemeClient={
  list:(signal:AbortSignal)=>Promise<BlobEntry[]>;
  read:(pathname:string,signal:AbortSignal)=>Promise<Buffer|undefined>;
};

/** Buffer limitado, mesmo se o arquivo mudou após a listagem. */
export async function readBounded(stream:ReadableStream<Uint8Array>, maxBytes=MAX_BYTES):Promise<Buffer|undefined>{
  const reader=stream.getReader();
  const chunks:Uint8Array[]=[];
  let length=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>maxBytes){await reader.cancel();return;}
      chunks.push(value);
    }
    return Buffer.concat(chunks,length);
  }finally{reader.releaseLock()}
}

const sdkClient:BlobMemeClient={
  async list(signal){
    // Uma única listagem para as três categorias. O catálogo pequeno não precisa
    // de paginação; o painel/script recomendado limita a 24 imagens por categoria.
    const result=await list({prefix:PREFIX,limit:1000,abortSignal:signal});
    return result.blobs;
  },
  async read(pathname,signal){
    const result=await get(pathname,{access:"private",abortSignal:signal});
    if(result?.statusCode!==200)return;
    if(result.blob.size<4||result.blob.size>MAX_BYTES){await result.stream.cancel();return;}
    return readBounded(result.stream);
  }
};

/** Só aceita imagens diretamente nas três pastas fixas; o usuário da API
 * não pode selecionar paths, URLs, nem outros arquivos do Blob. */
function allowed(entry:BlobEntry,category:MemeCategory){
  const prefix=PREFIX+category+"/";
  if(!entry.pathname.startsWith(prefix)||entry.size<4||entry.size>MAX_BYTES||!Number.isFinite(entry.size))return false;
  const filename=entry.pathname.slice(prefix.length);
  return /^[^/\\]+\.(png|jpe?g)$/i.test(filename);
}

/** Cache do catálogo compartilhado dentro de cada instância; sem estado durável. */
export function createBlobMemeLoader(client:BlobMemeClient=sdkClient, now=Date.now){
  let catalog:BlobEntry[]=[];
  let expires=0;
  let pending:Promise<BlobEntry[]>|undefined;
  const images=new Map<string,{asset:MemeAsset;expires:number;bytes:number}>();
  const downloads=new Map<string,Promise<MemeAsset|undefined>>();
  let cacheBytes=0;
  function remove(key:string){
    const item=images.get(key);if(item)cacheBytes-=item.bytes;images.delete(key);
  }
  async function entries(signal:AbortSignal):Promise<BlobEntry[]>{
    if(now()<expires)return catalog;
    if(pending)return pending;
    pending=(async()=>{
      try{
        const rows=await client.list(signal);
        catalog=categories.flatMap(category=>rows.filter(row=>allowed(row,category))
          .sort((a,b)=>a.pathname<b.pathname?-1:a.pathname>b.pathname?1:0).slice(0,MAX_FILES));
        expires=now()+CATALOG_TTL;
        const keys=new Set(catalog.map(x=>x.pathname+"\0"+x.etag));
        for(const key of images.keys())if(!keys.has(key))remove(key);
        return catalog;
      }catch{
        // Evita repetir a operação em todas as chamadas durante falha de acesso.
        // Não registra secrets, URLs privadas nem respostas completas do SDK.
        catalog=[];expires=now()+FAIL_TTL;
        images.clear();cacheBytes=0;
        console.warn("Clima: catálogo de memes indisponível; usando cartão sem meme.");
        return catalog;
      }finally{pending=undefined}
    })();
    return pending;
  }
  async function image(entry:BlobEntry,signal:AbortSignal):Promise<MemeAsset|undefined>{
    const key=entry.pathname+"\0"+entry.etag;
    const item=images.get(key);
    if(item&&now()<item.expires){
      images.delete(key);images.set(key,item);return item.asset;
    }
    remove(key);
    const inFlight=downloads.get(key);
    if(inFlight)return inFlight;
    const task=(async()=>{
      const data=await client.read(entry.pathname,signal);
      if(!data)return;
      const asset=toMemeAsset(data,entry.pathname.split("/").at(-1)!);
      if(!asset)return;
      const bytes=Buffer.byteLength(asset.src);
      // LRU pequeno; limita uso de memória mesmo com imagens de 2 MiB.
      while(images.size>=MAX_CACHE_FILES||cacheBytes+bytes>MAX_CACHE_BYTES){
        const oldest=images.keys().next().value;if(oldest===undefined)break;remove(oldest);
      }
      if(bytes<=MAX_CACHE_BYTES){images.set(key,{asset,expires:now()+IMAGE_TTL,bytes});cacheBytes+=bytes}
      return asset;
    })();
    downloads.set(key,task);
    try{return await task}finally{downloads.delete(key)}
  }
  return async(report:WeatherReport,options:CardOptions):Promise<MemeAsset|undefined>=>{
    if(!options.memes)return;
    const wanted=memeCategories(report);
    if(!wanted.length)return;
    // Prazo compartilhado por listagem e eventuais tentativas de leitura.
    const signal=AbortSignal.timeout(5000);
    const files=await entries(signal);
    for(const category of wanted){
      let attempts=0;
      for(const entry of orderedMemes(files.filter(row=>allowed(row,category)),report,category,options)){
        if(signal.aborted)return;
        if(attempts>=MAX_DOWNLOADS)break;
        attempts++;
        try{
          const asset=await image(entry,signal);
          if(asset)return asset;
        }catch{/* imagem excluída, corrompida ou indisponível: tente a próxima */}
      }
    }
  };
}

const loadBlobMeme=createBlobMemeLoader();

/** No servidor local, a pasta continua funcionando sem credenciais.
 * Em Vercel, jamais precisa copiar os memes para o Git. */
export function memeSource(env:NodeJS.ProcessEnv=process.env):"local"|"blob"{
  if(env.CLIMA_MEMES_SOURCE==="local")return "local";
  if(env.CLIMA_MEMES_SOURCE==="blob"||env.VERCEL==="1"||env.BLOB_STORE_ID||env.BLOB_READ_WRITE_TOKEN)return "blob";
  return "local";
}
export async function loadConfiguredMeme(report:WeatherReport,options:CardOptions){
  return memeSource()==="blob"?loadBlobMeme(report,options):loadMeme(report,options);
}
