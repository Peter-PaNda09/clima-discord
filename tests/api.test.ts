import { test } from "node:test";
import assert from "node:assert/strict";
import { GET, HEAD } from "../src/clima.js";
import { CARD_WIDTH, CARD_HEIGHT } from "../src/card.js";
import { demo } from "../src/demo.js";

const cityURL = "http://localhost/api/clima?cidade=Florianopolis&v=1";
async function assertPNG(response: Response, expectedResult: "ok" | "warning") {
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("x-clima-result"), expectedResult);
  const expectedCache = expectedResult === "ok" ? "public, max-age=60" : "no-store";
  assert.equal(response.headers.get("cache-control"), expectedCache);
  assert.equal(
    response.headers.get("vercel-cdn-cache-control"),
    expectedResult === "ok" ? "public, s-maxage=600, stale-while-revalidate=60" : "no-store"
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(Number(response.headers.get("content-length")), bytes.length);
  assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(bytes.readUInt32BE(16), CARD_WIDTH);
  assert.equal(bytes.readUInt32BE(20), CARD_HEIGHT);
  assert.equal(bytes.subarray(-12).toString("hex"), "0000000049454e44ae426082");
  return bytes;
}

test("API: a mesma URL mantém dimensões após falha temporária e recuperação", async (t) => {
  let fail = true;
  t.mock.method(globalThis, "fetch", async (input: URL | string) => {
    const url = new URL(input);
    if (fail) return new Response(null, { status: 503 });
    return url.hostname === "geocoding-api.open-meteo.com"
      ? Response.json({ results: [demo.location] })
      : Response.json(demo.weather);
  });
  await assertPNG(await GET(new Request(cityURL)), "warning");
  fail = false;
  const image = await assertPNG(await GET(new Request(cityURL)), "ok");
  const head = await HEAD(new Request(cityURL, { method: "HEAD" }));
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "image/png");
  assert.equal(head.headers.get("x-clima-result"), "ok");
  assert.equal(head.headers.get("content-length"), String(image.length));
  assert.equal((await head.arrayBuffer()).byteLength, 0);
});

test("API: HEAD sem cidade retorna os metadados do aviso sem consultar Open-Meteo", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error("fetch inesperado"); });
  const url = "http://localhost/api/clima";
  const image = await assertPNG(await GET(new Request(url)), "warning");
  const head = await HEAD(new Request(url, { method: "HEAD" }));
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("cache-control"), "no-store");
  assert.equal(head.headers.get("content-length"), String(image.length));
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  assert.equal(fetch.mock.callCount(), 0);
});
