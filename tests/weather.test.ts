import {test} from "node:test";
import assert from "node:assert/strict";
import {describeWeather, normalize, rounded, selectLocation, parseCity, weekday} from "../src/weather.js";
import {renderWeather, renderError} from "../src/card.js";
import {demo} from "../src/demo.js";
import {GET} from "../src/clima.js";
import {writeFile} from "node:fs/promises";

test("Busca aceita acentos, cidades compostas e UF",()=>{
  assert.equal(normalize("Florianópolis"),"florianopolis");
  assert.deepEqual(parseCity("  São   Paulo, SP "),{name:"São Paulo",qualifiers:["SP"]});
  const locations=[{id:2,name:"Florianópolis",admin1:"São Paulo",country_code:"BR",latitude:0,longitude:0}, demo.location];
  assert.equal(selectLocation(locations,"Florianopolis",["SC"])?.id,1);
});
test("Validação e descrição / valores ausentes",()=>{
  assert.throws(()=>parseCity(""));
  assert.throws(()=>parseCity("u"));
  assert.equal(describeWeather(95).kind,"storm");
  assert.equal(describeWeather(0,0).kind,"moon");
  assert.equal(rounded(null,"°"),"—");
  assert.equal(weekday("2026-12-25",2),"sex");
});
test("Render do card e aviso: PNG de verdade", async()=>{
  for(const [response,file,width,height] of [[renderWeather(demo,true),"preview.png",760,826],[renderError("Cidade não encontrada. Confira o nome ou informe também o estado."),"error-preview.png",760,260]] as const){
    assert.equal(response.headers.get("content-type"),"image/png");
    const buffer=Buffer.from(await response.arrayBuffer());
    assert.equal(buffer.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(buffer.readUInt32BE(16),width);
    assert.equal(buffer.readUInt32BE(20),height);
    await writeFile(file,buffer);
  }
});
test("Rota valida parâmetros sem requisitar API",async()=>{
  const response=await GET(new Request("http://localhost/api/clima?format=json"));
  assert.equal(response.status,400);
  assert.match((await response.json()).error,/Informe uma cidade/);
});
