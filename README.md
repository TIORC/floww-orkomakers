# FLOWW ORKOMAKERS

Quero que crie uma tela com um menu sidebar esquerdo escrito painel ( quero ele da cor azul escura ) e dentro dele quero na cor azul tambem. Tipo isso aqui.

Faça em React e o backend dele será o Supabase, por enquanto.

Consegue fazer?

Nome do projeto é Orcoma Orkomakers

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a6226817-3786-40f1-ba65-8de98873cdf6).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Configuração local

Copie `.env.example` para `.env.local` na raiz e preencha as variáveis. O `.env.local` não vai para o Git.

| Variável | Onde é usada | Onde obter |
| --- | --- | --- |
| `SUPABASE_URL` / `VITE_SUPABASE_URL` | servidor / navegador | Já estão no arquivo `.env` do repositório (valor público). |
| `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY` | servidor / navegador | Já estão no arquivo `.env` do repositório (valor público). |
| `SUPABASE_SERVICE_ROLE_KEY` | somente servidor | Veja abaixo. |

### Sobre a `SUPABASE_SERVICE_ROLE_KEY`

Este projeto usa o Lovable Cloud como backend. Nele, a chave `service_role` é gerenciada pela plataforma: ela é entregue automaticamente ao servidor da pré-visualização do Lovable e do site publicado, e **não pode ser consultada nem copiada** (não há painel do Supabase com Project Settings → API para este projeto).

Por isso, ao rodar `npm run dev` no seu computador, as funções de servidor que usam o cliente administrativo (`src/integrations/supabase/client.server.ts`) falham com `Missing Supabase environment variable(s): SUPABASE_SERVICE_ROLE_KEY`. São elas: contratação (`contratacao.functions.ts`), e-mails (`emails.functions.ts`), SSO do Radar (`radar-sso.functions.ts`), perfil (`perfil.functions.ts`), foto de perfil (`foto-perfil.functions.ts`), banners da home (`home-banners.functions.ts`) e comunicados obrigatórios (`comunicados-obrigatorios.functions.ts`), todas em `src/lib`. O restante do app funciona localmente. Teste essas funções na pré-visualização do Lovable.

Se o projeto for ligado a um Supabase próprio, a chave fica em Project Settings → API (`service_role`) e basta colocá-la no `.env.local`.

Regras:

- A chave `service_role` ignora todas as regras de acesso do banco. Ela nunca vai para o navegador, para variáveis `VITE_*` nem para o Git.
- Só `*.server.ts` e o interior de funções de servidor podem importá-la.
