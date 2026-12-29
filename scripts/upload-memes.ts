/** Execute apenas no PC do administrador, com credenciais do projeto em .env.local. */
import {list,put} from "@vercel/blob";
import {readdir,readFile,stat} from "node:fs/promises";
import {join} from "node:path";
import {imageInfo,MAX_BYTES,MAX_FILES} from "../src/memes.js";

async function main(){
  if(!process.env.BLOB_STORE_ID&&!process.env.BLOB_READ_WRITE_TOKEN){
    throw new Error("Armazenamento não vinculado. Conecte o Blob privado ao projeto e execute vercel env pull .env.local.");
  }
  const overwrite=process.argv.includes("--overwrite");
  const existing=new Set<string>();
  const initial=await list({prefix:"memes/",limit:1000,abortSignal:AbortSignal.timeout(15000)});
  if(initial.hasMore)throw new Error("Há mais de 1000 arquivos em memes/. Organize o catálogo antes de usar a importação.");
  for(const file of initial.blobs)existing.add(file.pathname);
  let uploaded=0,skipped=0,failed=0;
  for(const category of ["calor","frio","chuva"]){
    const root=join(process.cwd(),"assets","memes",category);
    const files=await readdir(root,{withFileTypes:true}).catch(()=>[]);
    const names=files.filter(entry=>entry.isFile()&&/\.(png|jpe?g)$/i.test(entry.name)).map(e=>e.name).sort();
    if(names.length>MAX_FILES)console.log(`${category}: considerando os primeiros ${MAX_FILES} arquivos.`);
    for(const name of names.slice(0,MAX_FILES)){
      const path=join(root,name),pathname=`memes/${category}/${name}`;
      try{
        if(existing.has(pathname)&&!overwrite){console.log("Já existe, ignorado:",pathname);skipped++;continue}
        if((await stat(path)).size>MAX_BYTES){console.log("Arquivo grande demais, ignorado:",pathname);skipped++;continue}
        const bytes=await readFile(path),info=imageInfo(bytes);
        if(!info){console.log("Imagem inválida ou muito grande, ignorada:",pathname);skipped++;continue}
        await put(pathname,bytes,{access:"private",addRandomSuffix:false,allowOverwrite:overwrite,
          contentType:info.mime,abortSignal:AbortSignal.timeout(30000)});
        console.log("Enviado:",pathname);uploaded++;
      }catch{console.error("Falha ao enviar:",pathname);failed++}
    }
  }
  console.log(`Finalizado: ${uploaded} enviados, ${skipped} ignorados, ${failed} falhas. Nenhum arquivo foi excluído.`);
  if(failed)process.exitCode=1;
}
main().catch(()=>{console.error("Não foi possível acessar o Blob. Confira a conexão privada e renove o ambiente com vercel env pull .env.local.");process.exitCode=1});
