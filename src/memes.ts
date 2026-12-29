import {readdir, readFile, stat} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {memeCategories, type CardOptions, type MemeCategory} from "./appearance.js";
import type {WeatherReport} from "./weather.js";

type ImageSize = {width:number; height:number};
type ImageInfo = ImageSize & {mime:"image/jpeg"|"image/png"};
export type MemeAsset = ImageSize & {src:string; filename:string};
export const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 4096;
const MAX_PIXELS = 12_000_000;
export const MAX_FILES = 24;

/** Lê o cabeçalho SOF de JPEG (inclusive progressivo), sem decodificar a imagem. */
function jpegSize(data: Buffer): ImageSize | undefined {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8 ||
      data[2] !== 0xff || data[data.length-2] !== 0xff || data[data.length-1] !== 0xd9) return;
  let offset = 2;
  const sof = new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
  while (offset < data.length) {
    if (data[offset++] !== 0xff) return;
    while (offset < data.length && data[offset] === 0xff) offset++;
    const marker = data[offset++];
    if (marker === 0xda || marker === 0xd9 || marker === 0x00) return;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset+2 > data.length) return;
    const length = data.readUInt16BE(offset);
    if (length < 2 || offset+length > data.length) return;
    if (sof.has(marker)) {
      if (length < 8) return;
      return {width:data.readUInt16BE(offset+5), height:data.readUInt16BE(offset+3)};
    }
    offset += length;
  }
}

/** Verifica assinatura, dimensões e limites antes do render (não confia na extensão). */
export function imageInfo(data: Buffer): ImageInfo | undefined {
  if (data.length > MAX_BYTES) return;
  let info: ImageInfo | undefined;
  if (data.length >= 45 && data.subarray(0,8).toString("hex") === "89504e470d0a1a0a" &&
      data.toString("ascii",12,16) === "IHDR" && data.subarray(-12).toString("hex") === "0000000049454e44ae426082") {
    info = {mime:"image/png",width:data.readUInt32BE(16),height:data.readUInt32BE(20)};
  } else {
    const size = jpegSize(data);
    if (size) info = {mime:"image/jpeg",...size};
  }
  if (info && info.width > 0 && info.height > 0 && info.width <= MAX_SIDE &&
      info.height <= MAX_SIDE && info.width * info.height <= MAX_PIXELS) return info;
}

export function toMemeAsset(data:Buffer, filename:string): MemeAsset | undefined {
  const info=imageInfo(data);
  if (info) return {src:`data:${info.mime};base64,${data.toString("base64")}`,filename,width:info.width,height:info.height};
}

export function orderedMemes<T>(files:readonly T[], report:WeatherReport, category:MemeCategory, options:CardOptions): T[] {
  if (!files.length) return [];
  const bucket=options.bucket || String(Math.floor(Date.now()/600_000));
  const seed=createHash("sha256").update(`${report.location.id}:${category}:${bucket}`).digest().readUInt32BE(0)%files.length;
  return [...files.slice(seed),...files.slice(0,seed)];
}

/** Ajuste proporcional ao espaço disponível, sem recorte nem achatamento. */
export function fitMeme(image:ImageSize, maxWidth:number, maxHeight:number): ImageSize {
  const scale = Math.min(maxWidth/image.width, maxHeight/image.height);
  return {width:Math.max(1,Math.round(image.width*scale)),height:Math.max(1,Math.round(image.height*scale))};
}

/** Apenas arquivos locais escolhidos pelo administrador; nunca baixa links enviados por usuários. */
export async function loadMeme(report: WeatherReport, options: CardOptions, root = join(process.cwd(),"assets","memes")): Promise<MemeAsset | undefined> {
  if (!options.memes) return;
  for (const category of memeCategories(report)) {
    try {
      const dir = join(root,category);
      const files = (await readdir(dir,{withFileTypes:true}))
        .filter(entry=>entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name))
        .map(entry=>entry.name).sort().slice(0,MAX_FILES);
      if (!files.length) continue;
      // Mesmo local e mesma janela de cache => mesma escolha, inclusive para HEAD/GET.
      for (const filename of orderedMemes(files,report,category,options)) {
        const path=join(dir,filename);
        try {
          const file=await stat(path);
          if (file.size < 4 || file.size > MAX_BYTES) continue;
          const data=await readFile(path);
          const asset=toMemeAsset(data,filename);
          if (asset) return asset;
        } catch { /* arquivo removido/ilegível: continue */ }
      }
    } catch { /* diretório ausente ou inacessível: tente próxima categoria */ }
  }
}
