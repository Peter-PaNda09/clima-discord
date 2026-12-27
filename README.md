# Clima Discord

API independente de Discord em TypeScript que consulta o Open-Meteo e gera cartões PNG de 760 × 826 pixels para usar em tags do Carl-bot. Não é necessário criar um bot nem obter chaves de API.

## Recursos

- Card escuro em português, com temperatura atual, sensação térmica, ícone meteorológico, umidade, vento, chance de precipitação e previsão de cinco dias (incluindo hoje).
- Consulta por nome da cidade e, opcionalmente, UF/estado/país após vírgula. Ex.: `Florianópolis, SC`, `Curitiba, PR`, `São Paulo, BR`.
- Preferência por resultados brasileiros quando existem cidades homônimas. Para resultados ambíguos, especifique o estado ou país.
- Ícones vetoriais próprios, renderizados diretamente no PNG; nenhuma chave ou fonte remota.
- Mensagens de erro em PNG com as mesmas dimensões da previsão (760 × 826), sem cache, para evitar distorções no embed.
- PNG completo e validado antes do envio, com Content-Length; suporte a GET e HEAD.
- Cache HTTP de 10 minutos no CDN da Vercel para previsões; erros não são armazenados pela nossa API.
- Página inicial para testar a API e copiar a URL da tag.

## 1. Pré-requisitos

Instale o [Node.js 24 LTS](https://nodejs.org/) e confirme no terminal:

```powershell
node -v
npm -v
```

Extraia o ZIP em uma pasta de sua preferência. Abra um terminal **dentro da pasta clima-discord**, onde está o package.json. No Visual Studio Code, use Terminal > New Terminal.

```powershell
npm ci
npm run check
npm test
npm run build
npm run dev
```

Acesse (copie e cole a URL no navegador):

```text
http://localhost:3000
```

A página oferece uma caixa de pesquisa de cidades. Você também pode testar diretamente a API:

```text
http://localhost:3000/api/clima?cidade=Florianopolis%2C+SC
http://localhost:3000/api/clima?cidade=Sao+Paulo&format=json
http://localhost:3000/demo.png
```

O terceiro endereço gera uma imagem com dados fictícios e só existe no servidor local de desenvolvimento. Os outros dois consultam dados reais do Open-Meteo.

Se o PowerShell bloquear `npm.ps1`/ `npx.ps1`, use os executáveis `npm.cmd` e `npx.cmd` em vez de alterar a política de execução. Para encerrar o servidor local, pressione Ctrl+C.

## 2. Publicação na Vercel (conta pessoal Hobby)

Use seu próprio navegador para autenticar sua conta da Vercel. Não é necessário compartilhar senha, código de login nem token.

Na pasta do projeto, execute:

```powershell
npm run build
npx vercel@latest login
npx vercel@latest deploy --prod
```

No login, abra a página de autorização apresentada pelo terminal, confira a solicitação e entre na sua conta da Vercel usando o método de login habitual.

No primeiro deploy, a CLI poderá perguntar: se deseja configurar/publicar o projeto, confirme; selecione o escopo **pessoal Hobby**; não vincule a um projeto existente; sugira `clima-discord` como nome; confirme a pasta atual. O preset é **Other**, com `public` como pasta de saída estática, e função JavaScript compilada em `api/clima.js`. Não precisa mudar as configurações detectadas nem adicionar variáveis de ambiente. Se o nome estiver ocupado, escolha outro.

Ao final, copie o **domínio de produção estável** (o alias do projeto, não uma URL de preview que muda a cada deploy). Verifique que o domínio de produção está público para que o proxy de imagens do Discord possa acessá-lo. Não é preciso deixar o PC ligado após o deploy.

Teste no navegador, substituindo o domínio de exemplo pelo seu:

```text
https://SEU-PROJETO.vercel.app/api/clima?cidade=Florianopolis%2C+SC
```

O endereço deve responder com um PNG. O plano Hobby é para uso pessoal/não comercial e possui cotas. Confira o painel de uso se o serviço começar a ter muitas consultas.

## 3. Integração com o Carl-bot

Mantenha a tag `clima` que já funciona. No painel, configure:

**Content:**

```text
{=():}
{{if({args}==):blacklist(📍 Por favor, informe uma cidade! Exemplo: `!clima Florianópolis`):{server(id)}}}
{embed(timestamp):now}
```

**Title:**

```text
🌦️ Previsão do tempo — {args}
```

**Image URL:** (substitua o domínio pelo alias de produção real)

```text
https://SEU-PROJETO.vercel.app/api/clima?cidade={urlencode(+):{args}}&v={math:trunc({unix}/600)}&rev=2
```

**Footer:**

```text
Solicitado por {user} • Dados meteorológicos: Open-Meteo.com
```

**Footer Icon:**

```text
{user(avatar)}
```

**URL do título (opcional):** `https://open-meteo.com/`

Teste `!clima Florianópolis, SC`, `!clima São Paulo`, `!clima Curitiba` e `!clima`. O último deve retornar somente o aviso da tag. O serviço também retorna imagem de erro amigável para cidades inexistentes.

O parâmetro v muda a URL a cada 10 minutos; rev identifica a revisão do formato da imagem. O cabeçalho X-Clima-Result distingue previsão (ok) de aviso (warning); Server-Timing indica os tempos de consulta e renderização, quando presentes.

O Discord pode manter uma cópia da imagem no proxy por mais tempo que nosso cache de 10 minutos. O rodapé do cartão indica a data e hora local dos dados do modelo para facilitar a conferência. Não use para decisões que dependam de alertas meteorológicos oficiais.

## 4. Estrutura do projeto

```text
clima-discord/
├── api/
│   └── clima.js       # gerado por npm run build; função HTTP na Vercel
├── src/
│   ├── clima.ts       # handler HTTP original em TypeScript
│   ├── weather.ts     # busca de cidade, previsão e tradução WMO
│   ├── card.tsx       # layout e render PNG (@vercel/og)
│   └── demo.ts        # dados fictícios de teste
├── public/
│   └── index.html     # interface de teste da API
├── tests/
│   └── weather.test.ts
├── dev.ts            # servidor de desenvolvimento local
├── package.json
├── package-lock.json
├── tsconfig.json
├── vercel.json
└── README.md
```

A API de geocodificação transforma o nome da cidade em coordenadas. A API de previsão retorna JSON, e o gerador transforma esses dados em uma imagem que o Carl-bot pode mostrar. A probabilidade de chuva de cada dia é a probabilidade máxima diária fornecida pelo Open-Meteo; as temperaturas diárias são máxima e mínima em °C.

Para atualizar a Vercel depois de alterar o código, teste com `npm run check` e `npm test`, encerre o servidor local e execute `npm run build` e `npx vercel@latest deploy --prod` na pasta do projeto. O build agrupa os módulos TypeScript e o TSX do cartão em um único arquivo JS para evitar falhas de resolução de módulos na Vercel.

GitHub é opcional; o Vercel CLI publica diretamente da pasta. Se publicar o código no GitHub, não inclua node_modules, .vercel nem segredos de ambiente.

## Fontes e limites

- Open-Meteo, dados meteorológicos: https://open-meteo.com/en/docs
- Geocodificação: https://open-meteo.com/en/docs/geocoding-api
- Limites do plano gratuito Open-Meteo: https://open-meteo.com/en/pricing
- Dados meteorológicos por Open-Meteo.com (CC BY 4.0, atribuição no cartão e na página). API hospedada gratuita somente para uso não comercial, sujeita a cotas.
- Vercel Hobby: https://vercel.com/docs/plans/hobby
- Vercel ImageResponse: https://vercel.com/docs/og-image-generation/og-image-api
- Deploy pelo CLI: https://vercel.com/docs/cli/deploying-from-cli
