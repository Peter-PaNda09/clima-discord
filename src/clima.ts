import { getReport, WeatherError } from "./weather.js";
import { renderError, renderWeather } from "./card.js";

/** Substitui o cache padrão do gerador de imagens; não acrescenta diretivas conflitantes. */
function withCache(response: Response, cache: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", cache ? "public, max-age=60" : "no-store");
  headers.set(
    "Vercel-CDN-Cache-Control",
    cache ? "public, s-maxage=600, stale-while-revalidate=60" : "no-store"
  );

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Vercel Web Standard Function: GET /api/clima?cidade=Florianopolis */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const wantsJSON = url.searchParams.get("format") === "json";

  try {
    const report = await getReport(url.searchParams.get("cidade"));

    if (wantsJSON) return withCache(Response.json(report), true);

    return withCache(renderWeather(report), true);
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

    // Discord exibe a imagem de aviso; não retorna um corpo JSON para o embed.
    return withCache(renderError(message), false);
  }
}
