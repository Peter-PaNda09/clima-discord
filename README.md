# Clima Discord · v1.2.0

API independente em TypeScript que consulta o Open-Meteo e gera cartões PNG em português para tags do Carl-bot. Não precisa de um bot próprio nem de chaves de API.

## Recursos

- Temperatura, sensação térmica, umidade, vento, chance de precipitação e previsão de cinco dias.
- Temas dinâmicos para calor, frio, chuva, tempestade, céu nublado, dia e noite, além de temas manuais.
- Ícones meteorológicos vetoriais próprios e três layouts.
- Memes para calor, frio e chuva forte, locais no desenvolvimento e armazenados em Vercel Blob privado na produção.
- Busca por cidade e, opcionalmente, UF/estado/país após vírgula. Ex.: `Florianópolis, SC`, `Curitiba, PR`, `São Paulo, BR`.
- Preferência por resultados brasileiros quando existem cidades homônimas; especifique o estado/país para buscas ambíguas.
- Suporte a GET e HEAD, PNG validado antes do envio, Content-Length e cache HTTP de 10 minutos no CDN. Avisos sem cache e com as mesmas dimensões da previsão de cada layout.

## 1. Desenvolvimento local

Instale o Node.js 24 LTS. No terminal da pasta que contém o package.json:

```powershell
npm.cmd ci
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run dev
```

Abra `http://localhost:3000` para consultar cidades e copiar a URL do Carl-bot. Exemplos:

```text
http://localhost:3000/api/clima?cidade=Florianopolis%2C+SC
http://localhost:3000/api/clima?cidade=Sao+Paulo&format=json
http://localhost:3000/demo.png?cenario=calor&layout=meme
http://localhost:3000/demo.png?cenario=frio&layout=compacto
http://localhost:3000/demo.png?cenario=noite
http://localhost:3000/demo.png?cenario=chuva-forte&layout=meme
http://localhost:3000/demo.png?cenario=chuva-fraca&layout=meme
http://localhost:3000/demo.png?cenario=calor-chuva&layout=meme
http://localhost:3000/demo.png?cenario=frio-chuva&layout=meme
```

O endpoint demo.png existe apenas no servidor local e usa dados fictícios. Cenários disponíveis: calor, frio, noite, chuva (forte), chuva-forte, chuva-fraca, calor-chuva, frio-chuva, tempestade, nublado e dia. Encerre o servidor com Ctrl+C. No Windows, npm.cmd evita a restrição do PowerShell sobre scripts .ps1.

## 2. Personalização

| Parâmetro | Valores |
| --- | --- |
| cidade | Nome da cidade; estado/país opcional |
| tema | auto (padrão), dia, noite, calor, frio, chuva, nublado, tempestade, escuro, claro |
| layout | padrao (760 × 826), compacto (760 × 520), meme (760 × 826) |
| memes | auto (padrão), off |
| v | Identificador da janela de cache, por exemplo o número do intervalo de 10 minutos |
| format | json para dados estruturados em vez de uma imagem |

Exemplo: `/api/clima?cidade=Curitiba&tema=auto&layout=compacto&memes=off`.

Tema automático: tempestade tem prioridade, depois calor (temperatura atual >= 32°C) ou frio (<= 10°C), neve, chuva, noite, céu nublado/neblina e dia. Escolher um tema manual substitui somente a paleta, não as condições meteorológicas.

### Memes

Coloque imagens que você criou ou tem autorização para usar nestas pastas:

```text
assets/memes/calor/calor-01.jpg
assets/memes/calor/calor-02.png
assets/memes/frio/frio-01.jpg
assets/memes/chuva/chuva-01.jpg
```

- JPG/JPEG/PNG até 2 MiB por arquivo, 4096 px em cada lado e 12 megapixels. Recomendamos até 1200 px e 100–300 KB para manter o projeto leve. O cartão ajusta largura e altura proporcionalmente, sem cortar nem esticar a imagem.
- São considerados até 24 arquivos por categoria. Não há downloads em tempo de execução.
- Prioridade: calor (>= 32°C) ou frio (<= 10°C) primeiro. Com chuva forte, se não houver meme válido de temperatura, seleciona um meme de chuva. O limiar configurável em src/appearance.ts é 10 mm/h equivalentes (2,5 mm em 15 minutos). A intensidade usa a chuva líquida (rain + showers) do intervalo atual, ou precipitação total quando há código de chuva/trovoada e os acumulados líquidos estão incompletos. Não usa a probabilidade diária. Dados ausentes não ativam a categoria sem evidência de chuva. O resultado é uma estimativa do modelo, não um alerta oficial.
- O arquivo é escolhido de forma pseudoaleatória por local e janela de cache. Pode haver repetição.
- O layout padrao e compacto exibem um meme em miniatura quando disponível. O layout meme reserva um painel maior; imagens verticais e quadradas são organizadas ao lado da temperatura para ganhar altura. Sem meme válido, a previsão é exibida normalmente no tamanho definido.
- A pasta assets/memes/ é para o desenvolvimento local. O .gitignore exclui os memes pessoais; apenas os arquivos de estrutura (.gitkeep e README) são versionados.
- A produção usa Vercel Blob privado, sem URLs de imagens originais na resposta da API. O PNG meteorológico composto permanece público para funcionar no Discord.

### Configurar o Blob privado

1. No painel Vercel, abra o projeto clima-discord, entre em Storage, escolha Create Storage > Blob, dê um nome (ex.: clima-memes) e selecione acesso **Private**. Confira a região e o plano Hobby.
2. Na aba Projects do armazenamento, conecte o projeto clima-discord aos ambientes Production e Development (Preview é opcional). Use OIDC, o modo padrão; não copie tokens para o código. A Vercel fornece BLOB_STORE_ID e VERCEL_OIDC_TOKEN ao projeto.
3. Abra o terminal na raiz do projeto e instale as dependências com npm.cmd ci. Se o projeto não estiver vinculado na máquina, execute npx.cmd vercel@latest link e selecione o projeto existente. Em seguida:

```powershell
npx.cmd vercel@latest env pull .env.local
npm.cmd run memes:upload
```

O script envia imagens válidas de assets/memes/calor, frio e chuva para os respectivos prefixos memes/calor/, memes/frio/ e memes/chuva/ no Blob privado. Ignora nomes existentes por padrão e não exclui arquivos remotos. Para atualizar imagens de mesmo nome deliberadamente, use npm.cmd run memes:upload -- --overwrite (isso substitui os arquivos correspondentes). Para excluir ou administrar imagens, use o painel do Blob. Não compartilhe .env.local nem credenciais. Renove o ambiente com env pull se a credencial OIDC expirar.

4. Para testar o Blob real antes de publicar, encerre o servidor local com Ctrl+C e execute:

```powershell
node --env-file=.env.local --import tsx dev.ts
```

Abra http://localhost:3000/demo.png?cenario=calor&layout=meme ou outro cenário. O comando npm.cmd run dev, sem carregar .env.local, mantém os testes locais. CLIMA_MEMES_SOURCE=local ou blob permite selecionar explicitamente a origem pelo ambiente (não pela URL). A resposta PNG de /api/clima contém X-Clima-Meme com local, blob ou none.

5. Rode os testes, compile e faça commit/push **apenas do código e do package-lock.json**. Verifique git status e git ls-files -- assets/memes para garantir que nenhuma imagem pessoal é rastreada. O Vercel excluirá a pasta local dos arquivos da função. Atualize rev=5 na tag do Discord depois do deploy.

### Consumo e atualização

O Blob só é consultado para uma categoria de meme elegível e se memes=off não for usado. Em cada instância ativa, uma listagem para as três categorias tem cache de até 30 minutos e imagens já obtidas têm cache de até 10 minutos, limitado a 8 arquivos/8 MiB de base64. Instâncias novas têm caches próprios; o cache HTTP/Discord também pode atrasar mudanças. Ao modificar a coleção pelo painel, não é necessário novo deploy. Se não houver imagem válida ou o Blob falhar, o cartão é gerado normalmente. Não há endpoint público de listagem ou download das imagens originais. Acompanhe as cotas mensais de Blob no painel Vercel.

## 3. Carl-bot

Crie primeiro uma tag de teste. Mantenha o aviso de cidade obrigatória no Content:

```text
{=():}
{{if({args}==):blacklist(📍 Por favor, informe uma cidade! Exemplo: `!clima Florianópolis`):{server(id)}}}
```

**Opção A — link de imagem sem embed personalizado:** acrescente ao Content, em uma nova linha, a URL a seguir. Remova todos os campos do embed e a instrução de timestamp.

```text
https://SEU-PROJETO.vercel.app/api/clima?cidade={urlencode(+):{args}}&tema=auto&layout=compacto&memes=auto&v={math:trunc({unix}/600)}&rev=5
```

O Discord pode mostrar uma prévia automática do link, dependendo do suporte do cliente e das configurações. Não é um upload de arquivo anexado e pode aparecer também como URL em texto.

**Opção B — embed minimalista:** se a prévia automática falhar, use só o aviso acima no Content e cole a URL no campo Image URL do embed. Deixe título, descrição, autor, rodapé, thumbnail e timestamp vazios. Assim o embed contém apenas o cartão.

Use o domínio estável do seu projeto na Vercel. Mude layout=compacto para layout=meme ou layout=padrao se preferir. O parâmetro v muda a URL a cada dez minutos; rev=5 diferencia esta revisão dos cartões anteriores. O proxy do Discord pode manter a imagem em cache por mais tempo. Mudar rev manualmente força uma URL nova após mudanças visuais.

## 4. Publicação

Para um projeto já conectado ao GitHub, faça os testes e rode npm.cmd run build. Inclua api/clima.js gerado, arquivos alterados e package-lock.json no commit, sem memes pessoais ou credenciais. Envie à branch main com git push ou pelo VS Code. Confira o novo deployment na Vercel antes de testar no Discord.

Para um projeto novo, é possível publicar pelo CLI:

```powershell
npm.cmd run build
npx.cmd vercel@latest login
npx.cmd vercel@latest deploy --prod
```

O preset é Other, com public como pasta de saída estática. O domínio de produção deve estar público para que o Discord possa acessar as imagens. Nunca inclua node_modules, .vercel ou segredos de ambiente no Git. O plano Hobby é de uso pessoal/não comercial e possui cotas.

## 5. Estrutura

```text
clima-discord/
├── api/clima.js              # função compilada
├── assets/memes/
│   ├── calor/
│   ├── frio/
│   └── chuva/                 # apenas arquivos locais ignorados pelo Git
├── src/
│   ├── clima.ts              # handler HTTP
│   ├── weather.ts            # geocodificação e meteorologia
│   ├── appearance.ts         # temas, layouts e regras
│   ├── memes.ts              # validação, seleção local e ajuste de imagens
│   ├── blob-memes.ts         # armazenamento privado, seleção e cache
│   ├── card.tsx              # renderização PNG
│   └── demo.ts               # dados fictícios
├── scripts/upload-memes.ts   # importação privada via CLI
├── public/index.html         # interface e gerador da URL
├── tests/
├── dev.ts
├── package.json
├── package-lock.json
├── tsconfig.json
└── vercel.json
```

## Fontes e limites

- [Open-Meteo](https://open-meteo.com/en/docs) — dados meteorológicos CC BY 4.0, com atribuição no cartão. API gratuita para uso não comercial sujeita a cotas.
- [Geocodificação](https://open-meteo.com/en/docs/geocoding-api)
- [Vercel Blob privado](https://vercel.com/docs/vercel-blob/private-storage) e [cotas](https://vercel.com/docs/vercel-blob/usage-and-pricing)
- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Vercel ImageResponse](https://vercel.com/docs/og-image-generation/og-image-api)
- [Carl-bot Tags](https://docs.carl.gg/#/tagstriggers?id=tags)

A previsão não substitui alertas meteorológicos oficiais.
