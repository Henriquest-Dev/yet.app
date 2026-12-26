# Yet.

O teu ritmo. As tuas metas. Aplicação web instalável (PWA) em React, que funciona sem conta e sem rede.

## Começar

Precisas do Node 20 ou mais recente.

```bash
npm ci
npm run dev          # http://localhost:5173
```

| Comando | O que faz |
|---|---|
| `npm run dev` | Desenvolvimento |
| `npm run typecheck` | Verifica os tipos (TypeScript estrito) |
| `npm run lint` | ESLint |
| `npm test` | Testes de regras, dados, sincronização, base de dados e ecrãs (Vitest) |
| `npm run test:e2e` | Compila e percorre a aplicação no Chromium (Playwright). Na primeira vez: `npx playwright install chromium` |
| `npm run build` | Compilação para publicar, em `dist/` |
| `npm run preview` | Abre a compilação em http://localhost:4173 |
| `npm run build:demo` | Compilação com exemplos, em `dist-demo/`. Não a publiques como aplicação real |

Para ver a demonstração: `npm run build:demo && npx vite preview --outDir dist-demo` e abre `/?demo` (60%), `/?demo=13` (65%) ou `/?demo&tema=escuro`. Os exemplos ficam numa base de dados separada e **não entram** na compilação normal.

## Publicar gastando pouco

`dist/` são só ficheiros. Serve em qualquer alojamento estático com HTTPS (o microfone, a instalação e o uso sem rede exigem HTTPS).

| Alojamento | Como |
|---|---|
| Cloudflare Pages ou Netlify | Comando `npm run build`, pasta `dist`. `_redirects` e `_headers` já vão incluídos |
| Vercel | Comando `npm run build`, pasta `dist`, e uma regra que envie todos os caminhos para `/index.html` |
| Servidor próprio (nginx) | `try_files $uri /index.html;` e `Cache-Control: no-cache` em `/sw.js` |

Todas as rotas têm de devolver `index.html`. Sem isso, abrir directamente `/hoje` dá erro 404 na primeira visita. A aplicação espera estar na raiz do domínio.

## Contas e sincronização (opcional)

Sem configuração, tudo fica no dispositivo e os botões de conta não aparecem. Para ligar:

1. Cria um projecto no [Supabase](https://supabase.com).
2. Aplica as migrações: `npx supabase link --project-ref <ref>` e `npx supabase db push`.
3. Publica a função que elimina contas: `npx supabase functions deploy delete-account`. Define `YET_ORIGIN` com o teu endereço: `npx supabase secrets set YET_ORIGIN=https://o-teu-dominio`.
4. Em *Authentication → Email Templates*, usa `{{ .Token }}` em «Confirm signup» e «Reset password», porque a aplicação pede um código e não uma ligação.
5. Em *Authentication → URL Configuration*, põe o teu endereço.
6. Copia `.env.example` para `.env.local`, preenche o endereço e a chave **pública**, e volta a compilar.
7. Google: activa o fornecedor no painel e só depois põe `VITE_SUPABASE_GOOGLE=1`.

A chave `service_role` nunca entra neste repositório nem nas variáveis `VITE_`. Só a função no servidor a usa, e o Supabase fornece-a automaticamente.

Com conta, cada anexo pode ter até 50 MB.

## Como está organizado

```text
src/domain     regras puras: progresso, calendário, retoma, próximo passo, comparação
src/data       base de dados local (IndexedDB), operações, cópia de segurança, demonstração
src/cloud      conta e sincronização; só é carregado quando existe configuração
src/platform   microfone, calendário, instalação
src/ui         componentes, ícones, marca e tema claro/escuro
src/features   ecrãs, por área
src/app        rotas, navegação e leitura única dos dados
supabase       tabelas, regras de acesso, anexos privados e função de eliminação
e2e            percursos no navegador
```

- As percentagens nunca são guardadas: calculam-se a partir dos avanços. Por isso Hoje, Metas e Evolução mostram sempre o mesmo número.
- Cada sessão só pode gerar um avanço, garantido por uma chave única no dispositivo e no servidor.
- Cada conta tem a sua base de dados local. Sair da conta retira-a do dispositivo.

## Privacidade

Não há telemetria, publicidade nem pedidos a terceiros. Sem conta, nada sai do dispositivo. O histórico emocional está desligado por defeito; desligado, o estado de hoje também não é sincronizado. O texto de «Termos e privacidade» descreve o que a aplicação faz e **precisa de revisão jurídica** antes de um lançamento público.

## Licenças

A Poppins está em `public/POPPINS-LICENSE.txt` (SIL OFL 1.1). As ilustrações e a marca pertencem ao Yet. React, React Router, Dexie, Zod, React Hook Form, fflate, supabase-js e Vite usam licenças permissivas (MIT ou Apache 2.0).

O resultado das verificações e o estado de cada função estão em [RELATORIO.md](RELATORIO.md).
