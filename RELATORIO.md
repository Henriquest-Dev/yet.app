# Relatório de execução

Verificações feitas em 26 de Dezembro de 2026, no Chromium, num ambiente Linux.

## Resultados

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | sem erros |
| `npm run lint` | sem erros |
| `npm test` | 65 testes, todos passaram |
| `npm run test:e2e` | 49 percursos, todos passaram |
| Acessibilidade (axe, WCAG 2.2 A e AA) | 33 endereços, em claro e escuro, sem falhas detectadas |
| Larguras | 320, 390, 430, 768, 1024 e 1440 px, sem conteúdo cortado nem acções tapadas |
| `npm audit --omit=dev` | 0 vulnerabilidades no que é publicado |
| `npm audit` | 4 moderadas, só na ferramenta de compilação `vite-plugin-pwa` (glob e minimatch) |

As migrações correram num Postgres embebido (PGlite), com uma imitação mínima das partes do Supabase. A sincronização foi testada contra um servidor em memória.

## Decisões de desenho

- Base: a versão com a ilustração. Da outra versão vieram a cara grande e as cinco emoções, o selector de tempo, e as barras empilhadas com anel e a faixa de semana cumprida em «A tua evolução».
- Os ícones foram extraídos dos PDFs, em vez de virem de uma biblioteca.
- O pacote com os recursos completos não foi entregue; o logótipo e as ilustrações foram recortados dos PDFs.
- O modo claro é o inicial. A opção «Aspecto» (claro, escuro, dispositivo) foi acrescentada às preferências, porque os PDFs mostram os dois modos mas não onde se escolhem.
- Onde não há exemplo nos PDFs (versão escura de cada ecrã, erros, estados vazios), foram usados os mesmos componentes.

## O que não foi verificado

- Emails de confirmação e de recuperação, e entrada com Google. O resto das contas foi provado no projecto Supabase real.
- iPhone, Safari e Firefox, e telemóveis reais (microfone, câmara, instalação).
- Leitores de ecrã com pessoas.
- O texto de termos e privacidade, por um jurista.

## Limites conhecidos

- Na versão web, com a aplicação fechada, não há lembretes: existe «Pôr no meu calendário». No Android são agendados no telemóvel; as datas estão testadas, a entrega num aparelho real ainda não.
- O APK é compilado no GitHub. Ainda não foi experimentado num telemóvel real.
- O ficheiro para iPhone (App Store) não existe; a página de baixar anuncia-o como «brevemente».
- O navegador pode apagar dados de sites pouco usados quando falta espaço. A cópia de segurança protege disso.
- Vídeos até 200 MB sem conta e até 50 MB com conta.

## Funções F01 a F32

As secções são as do documento principal.

| ID | Secção consultada | Ecrã | Resultado esperado | Evidência | Estado |
|---|---|---|---|---|---|
| F01 | §5, ecrãs 01–09 | Boas-vindas, Passo 1 a 4 | Começar sem conta e recuperar o ponto guardado | E2E «primeira entrada, reabrir sem rede»; teste de ecrã com meta livre | Validada |
| F02 | §5 e §10, 03–08, 56 | Entrar, Nova conta, Recuperar, Juntar dados | Entrar, recuperar e importar sem apagar | No Supabase real: palavra-passe errada recusada, entrar, juntar dados, sincronizar entre dois aparelhos, ficheiros privados e eliminar a conta. Por provar: email de confirmação e de recuperação, que dependem do servidor de email | Validada, menos os emails |
| F03 | §5 e §9, 10–11 | Define a meta, Nas tuas palavras | Texto livre editável, motivo e sinal opcionais | E2E «um prazo que não cabe» escreve a frase; meta livre criada no teste de ecrã | Validada |
| F04 | §5 e §7, 11 | Define a meta | Medir de várias formas; metas abertas sem percentagem | Testes de progresso, validação e mudança de unidade | Validada |
| F05 | §5 e §6, 12–13 | Quando tens tempo?, O teu plano | Plano semanal; prazo inviável dá opções | E2E «um prazo que não cabe dá opções, e a pessoa pode manter» | Validada |
| F06 | §5, 56 | Ponto de partida | Guardar ou saltar a primeira tentativa sem contar sessão | E2E «a primeira tentativa fica guardada como referência e não conta»; saltar em «primeira entrada» | Validada |
| F07 | §5, 14–15 | Como estás hoje? | Escolher ou saltar, sem estado fictício | E2E «Sem energia» e «Saltar»; teste «sem autorização não entra no histórico» | Validada |
| F08 | §6, 16 | Quanto tempo tens agora? | Dois minutos mudam a tarefa e não o plano | E2E «Sem energia propõe 2 minutos»; testes do próximo passo | Validada |
| F09 | §6 e §9, 17 | Hoje | Uma acção principal; sessão aberta primeiro | Testes de prioridade; capturas comparadas com o PDF | Validada |
| F10 | §5, 18–19 | Hoje | Trocar de meta troca tudo | E2E «mudar entre inglês, leitura e escrita» | Validada |
| F11 | §9, 24 | Sessão de hoje | «Na próxima vez quero…» reaparece | E2E «continuidade» | Validada |
| F12 | §5, 20–23, 53 | Metas, Muda o plano, Arquivo | Editar, pausar, arquivar e recuperar sem duplicar | E2E «meta: editar, pausar, arquivar e recuperar» | Validada |
| F13 | §5, 24 | Sessão de hoje | Instrução, exemplo, duração e critério | E2E de sessão; capturas | Validada |
| F14 | §9, 25 | Desafio surpresa | Outra ideia na mesma competência e tempo | E2E «outra ideia troca só esta sessão» | Validada |
| F15 | §6 e §10, 26, 54 | Sessão em curso, Sessão em pausa | A pausa não conta; recupera ao reabrir | E2E «pausar guarda o tempo»; testes do temporizador | Validada |
| F16 | §5, 27–28 | Gravação, Rever resposta | Ouvir, repetir, confirmar | E2E com microfone simulado, incluindo reabrir com a gravação por guardar. Falta experimentar num telemóvel real | Validada |
| F17 | §10, 29 | Mais uma resposta tua | Conta uma vez; desfazer corrige tudo | E2E com duplo toque, 12→13 (65%) e desfazer; chave única no dispositivo e no Postgres | Validada |
| F18 | §5, 44 | E agora? | A pessoa decide se já consegue | E2E «fim do plano» | Validada |
| F19 | §5, 30–33 | Criar, Novo registo | Guardar, rever e apagar sem contar progresso | E2E de foto e gravação; testes de nota e de ficheiro inválido. Vídeo sem teste próprio | Validada |
| F20 | §5, 34–35 | A tua evolução | Período, unidade e total claros | Testes de agregação; E2E 65% em todas as áreas | Validada |
| F21 | §5, 37 | Competências | Autoavaliação datada | E2E «competências» | Validada |
| F22 | §5 e §10, 36 | A tua semana | Voluntário, desliga e apaga | E2E «histórico emocional»; teste de que não sai do dispositivo | Validada |
| F23 | §9, 38 | Máquina do tempo | Filtrar e escolher um par | E2E «memórias» | Validada |
| F24 | §9, 39 | Antes e agora | Comparar só o que é comparável | E2E de áudio e de par recusado; testes de valores e textos | Validada |
| F25 | §9, 40 | Reflexão | Sobrevive à remoção de um original | E2E «memórias» | Validada |
| F26 | §6 e §9, 41 | Que bom ver-te | Aparece uma vez por ausência | E2E «três sessões em falta»; testes de descanso, pausas e dias livres | Validada |
| F27 | §9, 41–42 | Como foi a pausa?, Hoje bastam duas frases | Só a escolha confirmada muda algo | E2E das quatro respostas e de «Prefiro não responder»; o plano fica igual | Validada |
| F28 | §9, 43 | Descanso | Nova data, sem acumular | E2E «descanso»; testes dos lembretes em silêncio | Validada |
| F29 | §5, 45–48 | Perfil, Preferências, Lembretes | Nome, fuso, movimento, aspecto e lembretes | E2E «preferências» e «lembretes». Só existe português | Validada |
| F30 | §8 e §11, 49, 55 | Instalar, uso sem rede | Abre sem rede; versão nova espera | E2E sem rede e de actualização. A instalação num telemóvel real não foi experimentada | Validada |
| F31 | §8 e §10, 47, 50–52 | Privacidade, Eliminar, Restaurar | Exportar, restaurar e eliminar | E2E «exporta, apaga tudo e restaura»; isolamento entre contas em Postgres. Eliminar a conta no servidor depende de configuração | Validada |
| F32 | §4 e §11, 58–59 | Todos | Mesmas acções em qualquer tamanho | E2E em 320, 390, 430, 768, 1024 e 1440 px. Passar dados entre aparelhos sozinho depende de configuração | Validada |

## Assistente

| O quê | Estado |
|---|---|
| Regras, acções, contexto e voz | Testes automáticos passam (72 no total, com os anteriores) |
| Percursos no navegador | 51 passam, com a conta e o servidor imitados no assistente |
| Conversa e acções com os modelos verdadeiros | Validado com o código das funções a correr localmente |
| Voz: microfone, transcrição, resposta e nova escuta | Validado com fala sintética; a qualidade com voz humana está por experimentar |
| Funções no Supabase | Publicadas; a chave está no cofre e o chat e a voz responderam no servidor real |
| `nemotron-3-ultra` e `nemotron-3.5-decision` | Em baixo na NVIDIA a 26/12/2026; a reserva automática assume |
| Voz em Android e iPhone reais | Por experimentar |

## Conta e emoções

| O quê | Estado |
|---|---|
| Conta obrigatória depois das primeiras perguntas | Percurso no navegador passa |
| Criar conta sem código nem email | Validado no servidor real: criada, confirmada e com o plano sincronizado |
| Rosto que se transforma entre emoções e segue o dedo | Percurso no navegador passa; respeita «movimento reduzido» |
| Recuperar a palavra-passe | Passou a usar só a ligação do email, sem código; percurso simulado passa. Falta *Site URL* e um serviço de email no Supabase |

## Conversa, voz, login e segurança (1 de Janeiro de 2027)

| O quê | Estado |
|---|---|
| Respostas com título, negrito, listas e números | Testes e percurso no navegador passam, em claro e escuro |
| Voz natural (HeyGen), com a do telemóvel como reserva | Função publicada; falta ouvir em telemóveis reais |
| Transcrição: filtro de ruído, primeiras palavras guardadas, duas leituras da frase | Com voz natural sintética a transcrição saiu quase perfeita; falta voz humana |
| Login com rosto que reage, força da palavra-passe e botão que confirma | Percurso no navegador e axe passam |
| Palavras-passe já divulgadas recusadas ao criar conta | No servidor; só sai um pedaço da impressão SHA-1 |
| Regras contra código injectado e páginas sobrepostas (CSP) | Os percursos correm com as mesmas regras do site |
