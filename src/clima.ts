import { getReport, WeatherError } from "./weather.js";
import { CARD_WIDTH, CARD_HEIGHT, renderError, renderWeather } from "./card.js";

/** Substitui o cache padrão do gerador de imagens; não acrescenta diretivas conflitantes. */
function withCache(response: Response, cache: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", cache ? "public, max-age=60" : "no-store");
  headers.set(
    "Vercel-CDN-Cache-Control",
    cache ? "public, s-maxage=600, stale-while-revalidate=60" : "no-store"
  );
  headers.set("X-Clima-Result", cache ? "ok" : "warning");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Espera a renderização inteira antes de enviar os cabeçalhos HTTP.
 * Assim, erros assíncronos do gerador ainda podem ser tratados pelo GET. */
async function completePNG(image: Response, cache: boolean): Promise<Response> {
  const bytes = await image.arrayBuffer();
  const data = Buffer.from(bytes);
  if (
    data.length < 45 ||
    data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    data.toString("ascii", 12, 16) !== "IHDR" ||
    data.readUInt32BE(16) !== CARD_WIDTH ||
    data.readUInt32BE(20) !== CARD_HEIGHT ||
    data.subarray(-12).toString("hex") !== "0000000049454e44ae426082"
  ) {
    throw new Error("PNG incompleto ou com dimensões inesperadas");
  }
  const headers = new Headers(image.headers);
  headers.set("Content-Type", "image/png");
  headers.set("Content-Length", String(bytes.byteLength));
  return withCache(new Response(bytes, { status: image.status, headers }), cache);
}

/** Vercel Web Standard Function: GET /api/clima?cidade=Florianopolis */
export async function GET(request: Request): Promise<Response> {
  const start = performance.now();
  const url = new URL(request.url);
  const wantsJSON = url.searchParams.get("format") === "json";

  try {
    const report = await getReport(url.searchParams.get("cidade"));
    const reportTime = performance.now() - start;

    if (wantsJSON) return withCache(Response.json(report), true);

    const response = await completePNG(renderWeather(report), true);
    response.headers.set("Server-Timing", `report;dur=${Math.round(reportTime)}, render;dur=${Math.round(performance.now() - start - reportTime)}`);
    return response;
  } catch (error) {
    const known = error instanceof WeatherError;
    const message = known
      ? error.message
      : "Não foi possível gerar a previsão. Tente novamente.";

    if (!known) console.error("Erro na API:", error);

    if (wantsJSON) {
      return withCache(
        Response.json({ error: message }, { status: known ? error.status : 500 }),
        false
      );
    }

    // O aviso tem as mesmas dimensões do card normal, mas não é cacheado.
    const response = await completePNG(renderError(message), false);
    response.headers.set("Server-Timing", `warning;dur=${Math.round(performance.now() - start)}`);
    return response;
  }
}

/** HEAD fornece os mesmos metadados de GET, sem enviar o corpo da imagem. */
export async function HEAD(request: Request): Promise<Response> {
  const response = await GET(request);
  return new Response(null, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
