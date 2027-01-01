# Yet.

O teu ritmo. As tuas metas. Aplicação web instalável (PWA) em React e aplicação Android, feitas do mesmo código. A conta cria-se depois das primeiras perguntas, sem código nem confirmação por email; a partir daí funciona sem rede.

## Começar

Precisas do Node 20 ou mais recente (24 para compilar o APK).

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
| `npm run build:apk` | Prepara o projecto Android em `android/` com os ficheiros mais recentes |
| `npm run build:demo` | Compilação com exemplos, em `dist-demo/`. Não a publiques como aplicação real |

Para ver a demonstração: `npm run build:demo && npx vite preview --outDir dist-demo` e abre `/?demo` (60%), `/?demo=13` (65%) ou `/?demo&tema=escuro`. Os exemplos ficam numa base de dados separada e **não entram** na compilação normal.

## Publicar: site e APK

O site está no Netlify, projecto `yet-app`: https://yet-app.netlify.app. Publica-se a pasta `dist/` com o APK em `baixar/yet.apk` e a ficha `baixar/yet.json` (`{"versao":"1.0.4","bytes":1705901}`, com o tamanho exacto). A página «Baixar o Yet.» lê a versão e o tamanho dessa ficha.

Cada envio para o ramo principal corre `.github/workflows/publicar.yml`: testa e compila o APK, que fica em *Actions → a execução → Artifacts → apk*. O envio para o Netlify é manual. O selo «Powered by Netlify» tapa botões em ecrãs baixos: desliga-o em *Project configuration → General*.

1. **GitHub Pages (opcional):** *Settings → Pages → Source: GitHub Actions* e a variável `YET_PAGES` com o valor `1`.
2. **Chave de assinatura:** *Settings → Secrets and variables → Actions → Secrets*, com `YET_KEYSTORE_B64` e `YET_KEYSTORE_PASSWORD`. Sem ela sai um APK de teste, com uma chave diferente de cada vez: o Android recusa instalá-lo por cima do anterior, e desinstalar apaga os registos. Guarda uma cópia: perdê-la impede actualizar a aplicação.
3. **Contas:** o endereço e a chave pública do Supabase estão em `.env.production`.

Para criar outra chave: `keytool -genkeypair -keystore yet.keystore -alias yet -keyalg RSA -keysize 4096 -validity 10000` e `base64 -w0 yet.keystore`.

Compilar no teu computador, com o Android SDK: `npm run build:apk && cd android && ./gradlew assembleRelease`.

O APK pede acesso ao microfone e às notificações só quando a pessoa toca. Os lembretes são agendados no telemóvel, com 14 dias de avanço, renovados sempre que a aplicação abre.

## Outros alojamentos

`dist/` são só ficheiros. Serve em qualquer alojamento estático com HTTPS (o microfone, a instalação e o uso sem rede exigem HTTPS).

| Alojamento | Como |
|---|---|
| Cloudflare Pages ou Netlify | Comando `npm run build`, pasta `dist`. `_redirects` e `_headers` já vão incluídos |
| Vercel | Comando `npm run build`, pasta `dist`, e uma regra que envie todos os caminhos para `/index.html` |
| Servidor próprio (nginx) | `try_files $uri /index.html;` e `Cache-Control: no-cache` em `/sw.js` |

Todas as rotas têm de devolver `index.html`. Sem isso, abrir directamente `/hoje` dá erro 404 na primeira visita. Se o site ficar numa pasta, compila com `VITE_BASE=/pasta/`.

## Estado do Supabase

O projecto do Yet. já tem as tabelas, o espaço privado de ficheiros e a função que elimina contas. Falta, no painel do Supabase:

- **Para testar já:** *Authentication → Sign In / Providers → Email*, desliga «Confirm email». Quem cria conta entra logo.
- **Antes de lançar:** volta a ligar a confirmação, configura um servidor de email próprio (*Authentication → Emails → SMTP Settings*) e usa `{{ .Token }}` nos modelos «Confirm signup» e «Reset password». Sem servidor próprio, o Supabase só envia emails a membros da equipa, e recuperar a palavra-passe não funciona para as outras pessoas.

Para compilar sem contas (tudo fica só no dispositivo), passa `VITE_SUPABASE_URL=` e `VITE_SUPABASE_ANON_KEY=` vazias.

## Ligar outro projecto Supabase

Sem configuração, tudo fica no dispositivo. As páginas de conta mostram os campos e avisam que as contas abrem em breve. Para ligar:

1. Cria um projecto no [Supabase](https://supabase.com).
2. Aplica as migrações: `npx supabase link --project-ref <ref>` e `npx supabase db push`.
3. Publica a função que cria contas (`npx supabase functions deploy criar-conta --no-verify-jwt`) e a que as elimina (`npx supabase functions deploy delete-account`). Define `YET_ORIGIN` com o teu endereço: `npx supabase secrets set YET_ORIGIN=https://o-teu-dominio`.
4. Deixa o modelo «Reset password» como vem: a aplicação usa a ligação do email.
5. Em *Authentication → URL Configuration*, põe o teu endereço em *Site URL* e nas *Redirect URLs*. Sem isso, a ligação para recuperar a palavra-passe não abre a aplicação.
6. Muda o endereço e a chave **pública** em `.env.production` e volta a compilar.
7. Google: activa o fornecedor no painel e só depois põe `VITE_SUPABASE_GOOGLE=1`.

A chave `service_role` nunca entra neste repositório nem nas variáveis `VITE_`. Só a função no servidor a usa, e o Supabase fornece-a automaticamente.

Com conta, cada anexo pode ter até 50 MB.

## Assistente

O separador «Falar» só envia mensagens com conta e depois de a pessoa o ligar. A chave da OpenRouter existe apenas no servidor.

1. Publica as funções: `npx supabase functions deploy assistente`, `npx supabase functions deploy falar` e `npx supabase functions deploy voz --no-verify-jwt` (a de voz confirma a sessão por si).
2. No painel do Supabase, em *Edge Functions → Secrets*, cria `OPENROUTER_API_KEY`. Em alternativa, guarda-a no cofre (*Integrations → Vault*) com o mesmo nome. Nunca a ponhas em `.env` nem no repositório.

- **Conversa:** `nemotron-3-ultra-550b-a55b`; se estiver em baixo, passa a `nemotron-3.5-super-vl` e depois a `nemotron-3.5-lightning`.
- **Decisão:** `nemotron-3.5-decision-8b`. Se falhar, o assistente segue com todas as ferramentas ligadas.
- **Voz:** `inworld-stt-1.5-realtime` transcreve; quem fala é a voz do próprio telemóvel.
- **Limites:** 40 mensagens e 60 ligações de voz e 15 respostas com voz natural por pessoa e por dia. A conta grátis da OpenRouter tem 50 pedidos por dia **para toda a aplicação**.
- **Acções:** o modelo só propõe; `src/features/assistente/accoes.ts` valida e executa no dispositivo. Nada é apagado de vez além de tarefas e memórias, e as mensagens abrem prontas para a pessoa enviar.

## Como está organizado

```text
src/domain     regras puras: progresso, calendário, retoma, próximo passo, comparação
src/data       base de dados local (IndexedDB), operações, cópia de segurança, demonstração
src/cloud      conta e sincronização; só é carregado quando existe configuração
src/platform   microfone, calendário, instalação, Android e permissões
src/ui         componentes, ícones, marca e tema claro/escuro
src/features   ecrãs, por área
src/app        rotas, navegação e leitura única dos dados
android        projecto Android (Capacitor)
supabase       tabelas, regras de acesso, anexos privados e funções do servidor
e2e            percursos no navegador
```

- As percentagens nunca são guardadas: calculam-se a partir dos avanços. Por isso Hoje, Metas e Evolução mostram sempre o mesmo número.
- Cada sessão só pode gerar um avanço, garantido por uma chave única no dispositivo e no servidor.
- Cada conta tem a sua base de dados local. Sair da conta retira-a do dispositivo.

## Privacidade

Não há telemetria nem publicidade. Só o assistente, depois de ligado pela pessoa, envia dados a terceiros (OpenRouter, NVIDIA, Inworld e HeyGen). Sem conta, nada sai do dispositivo. O histórico emocional está desligado por defeito; desligado, o estado de hoje também não é sincronizado. O texto de «Termos e privacidade» descreve o que a aplicação faz e **precisa de revisão jurídica** antes de um lançamento público.

## Licenças

A Poppins está em `public/POPPINS-LICENSE.txt` (SIL OFL 1.1). As ilustrações e a marca pertencem ao Yet. React, React Router, Dexie, Zod, React Hook Form, fflate, supabase-js e Vite usam licenças permissivas (MIT ou Apache 2.0).

O resultado das verificações e o estado de cada função estão em [RELATORIO.md](RELATORIO.md).
