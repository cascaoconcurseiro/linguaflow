# Mapa do projeto — LinguaFlow

> **Para quem chegou agora:** este é o documento para entender o projeto inteiro sem abrir o código.
> Leia as seções 1 a 3 (5 minutos) para saber o que existe e onde. O resto é consulta.
>
> **Este mapa é mantido por máquina.** O inventário de arquivos (seção 14) é gerado do código por
> `npm run map`, e o teste `npm run test:project-map` falha se um arquivo for criado, apagado,
> renomeado, ficar sem descrição ou mudar de porte sem o mapa ser atualizado. A narrativa (seções 1 a 13)
> é escrita à mão; ao mudar uma peça descrita aqui, atualize a seção correspondente no mesmo PR.

Versão descrita: **3.0.x** (a versão exata está em `package.json`). Idioma do produto e do código: português do Brasil.

---

## 1. O que é o LinguaFlow, em um minuto

Plataforma para aprender inglês com conteúdo real: assistir vídeos com legenda interativa, ler textos e histórias,
salvar o que não conhece e revisar com repetição espaçada (FSRS). É formada por **três peças que se falam por HTTPS**:

| Peça | Onde mora no repositório | Onde roda | Como é publicada |
|---|---|---|---|
| **Extensão Chrome (MV3)** | `manifest.json`, `background/`, `content/`, `popup/` | No navegador do aluno, dentro de YouTube, Netflix, Max/HBO, Disney+ e Prime Video; o Leitor roda em qualquer site | Pacote `.zip` gerado por `npm run build:extension` (`dist/`) |
| **Dashboard (PWA)** | `dashboard/` (e `utils/`) | No navegador, servido pela Vercel | Deploy automático da `main` na Vercel (`vercel.json` reescreve `/css`, `/js`… para `/dashboard/*`) |
| **Backend (Supabase)** | `supabase/` | Supabase: Postgres, Auth e Edge Functions (Deno) | Migrations e funções são aplicadas manualmente; o repositório **não** tem pipeline que as publique |

O código compartilhado entre a extensão e o dashboard fica em `utils/`. Não há bundler nem transpilador:
são **módulos ES nativos** (JavaScript puro). O que o navegador carrega é o que está no repositório.

**Regra de ouro:** o Postgres do Supabase é a única fonte da verdade. O cliente (extensão ou dashboard) nunca calcula
agendamento FSRS nem XP; ele chama RPCs. Detalhes em [ARQUITETURA.md](ARQUITETURA.md).

---

## 2. Visão geral em um desenho

```
 NAVEGADOR DO ALUNO
 ┌────────────────────────────────────────────┐   ┌───────────────────────────────┐
 │ Página de vídeo (YouTube / Netflix / Max…) │   │ Dashboard PWA (linguaflow-web) │
 │  ├─ MAIN world: youtube-hook / hbo-inject  │   │  dashboard.html → js/core/app  │
 │  │     (captam a legenda, avisam por        │   │  roteador + telas (js/ui/*)    │
 │  │      postMessage com nonce)              │   │  sw.js (cache offline da PWA)  │
 │  └─ Content script: index.js                │   └───────────────┬───────────────┘
 │        SubtitleEngine, dock, painel,        │                   │ fetch (REST/RPC)
 │        WordPopup, revisão rápida            │                   │ e Edge Functions
 │              │ chrome.runtime.sendMessage   │                   │
 │              ▼                              │                   │
 │  Service worker (background/)  ◄───── popup/                    │
 │   fila de salvar palavras, tradução,        │                   │
 │   IA, alarmes, selo, notificação            │                   │
 └──────────────┬──────────────────────────────┘                   │
                │ fetch com a sessão (só o service worker tem o token)
                ▼                                                   ▼
 ┌────────────────────────────────────────────────────────────────────────────────┐
 │ SUPABASE                                                                       │
 │  Auth (JWT) · Postgres com RLS em todas as tabelas · RPCs (PL/pgSQL) ·         │
 │  Edge Functions: deepseek-chat · tts · url-import · fluency-assessment ·       │
 │                  push-reminder (cron) · email-reengagement (cron)              │
 └────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Mapa das pastas

| Pasta | O que tem | Comece por |
|---|---|---|
| `content/` | Tudo que roda **dentro** das páginas de streaming: motor de legendas, dock de controles, painel de configurações, popup de palavra, revisão rápida, Leitor web | `content/index.js` |
| `content/subtitles/` | Peças pequenas e testáveis do motor de legendas (VTT, ativação, atalhos, dock, shadowing, ponte segura…) | `content/subtitles/*.js` |
| `background/` | Service worker MV3 e módulos puros dele (fila de palavras, alarmes, TTS) | `background/service-worker.js` |
| `popup/` | Popup da extensão (login, resumo do dia, atalho para as configurações do player) | `popup/popup.js` |
| `dashboard/` | A PWA: `js/core` (roteador, IA, TTS, regras puras), `js/ui` (telas), `css`, `sw.js` | `dashboard/js/core/app.js` |
| `utils/` | Código compartilhado: banco (`db.js`), tradutor, dicionários, lematizador, perfil lexical, observabilidade | `utils/db.js` |
| `utils/db/` | Repositórios por domínio (cursos, estatísticas, histórias/leitor, gamificação) usados por `db.js` | `utils/db/*.js` |
| `supabase/migrations/` | Histórico SQL **append-only** do banco | o arquivo mais recente |
| `supabase/functions/` | Edge Functions (Deno/TypeScript) | `supabase/functions/<nome>/index.ts` |
| `supabase/content/` | Fonte editorial dos cursos (lotes) que viram migrations | [EDITORIAL_CURSOS.md](product/EDITORIAL_CURSOS.md) |
| `tests/` | Testes unitários, de contrato, de banco e de navegador | seção 10 |
| `scripts/` | Automação: empacotar a extensão, gerar conteúdo, validar, gerar este mapa | `scripts/*.mjs` |
| `.github/workflows/` | CI (verificação, CodeQL, monitor de RLS em produção, keep-alive) | `release.yml` |
| `docs/` | Documentação viva; histórico em `docs/history/`, produto em `docs/product/` | [INDICE.md](INDICE.md) |

---

## 4. A extensão por dentro

### 4.1 Como o código chega na página

O `manifest.json` declara três content scripts (nenhum é módulo nativo, então há um "carregador"):

1. **`content/injector.js`** (em `document_start`, só YouTube e Max/HBO): injeta no **mundo da página** (MAIN world)
   o `content/youtube-hook.js` ou o `content/hbo-inject.js`. Esses scripts interceptam `fetch`/`XHR` para captar a legenda
   que o próprio player baixa. Cada injeção leva um **nonce**; só mensagens com o nonce certo são aceitas
   (`content/subtitles/bridge-security.js`).
   Se o recurso falhar ao carregar (#555), o estado da tentativa é liberado, preservando o nonce anterior;
   há no máximo três tentativas por navegação, com intervalo mínimo de um segundo e erro estruturado ao esgotar.
   Respostas tardias de uma navegação anterior não limpam a credencial atual.
2. **`content/boot.js`** (em `document_idle`, nos sites de vídeo): importa `content/index.js` como módulo.
3. **`content/web-reader.js`** (todos os sites, exceto o site oficial e sites de vídeo): o Modo Leitura para qualquer página
   (duplo clique ou seleção traduz e salva).

`content/index.js` só segue em sites suportados e monta: `SubtitleEngine` (legendas), `MaxPlayerUI` (dock lateral, em Max,
Netflix, Disney+ e Prime), `SettingsPanel` (configurações no player) e `ReviewOverlay` (revisão rápida, tecla `R`).
No YouTube o dock é horizontal e vive na barra de controles do próprio player (montado pelo motor).

As fontes do painel (DM Sans, Libre Caslon Text e OpenDyslexic) vêm de `assets/fonts/`, com origem e licenças
incluídas no pacote. Não há import de folhas de estilo de fontes externas no painel. OpenDyslexic também é
declarada no Shadow DOM das legendas; os arquivos binários são expostos apenas às origens dos players (#555).

Na inicialização das legendas (#553), YouTube e Max permitem reenviar respostas já capturadas quando o motor sinaliza
`LF_PRELOAD_SUBTITLES`. A Max guarda no máximo quatro respostas de até 1 MiB em memória, vinculadas à página da
requisição; uma navegação diferente não reutiliza esse conteúdo. No YouTube, falha de rede/HTTP ou corpo inválido
na pré-carga permite uma recuperação pelo próprio player, limitada por vídeo/idioma. Capturas traduzidas ou de outro
idioma não contam como faixa original pronta. Esse tratamento não substitui QA da extensão instalada em cada serviço.
O host visual do YouTube usa apenas `#movie_player` como destino: previews de recomendações não são players de estudo.
O observador existente recupera o host após mudanças no DOM, inclusive se ele estiver preso a um container antigo/oculto.

### 4.2 Como as peças conversam

| Canal | Quem fala com quem | Exemplos |
|---|---|---|
| `window.postMessage` com nonce | Hooks do MAIN world → content script | `LF_HBO_SUB`, `LF_SUBTITLE_HOOK`, `LF_CAPTION_AVAILABILITY`, `LF_PLAYER_STATE`, `LF_YT_SUB_TOGGLE` |
| Eventos do `window` (`CustomEvent`) | Partes do content script entre si | `LF_UPDATE_*` (configurações ao vivo), `LF_TOGGLE_SETTINGS`, `LF_TOGGLE_REVIEW`, `LF_WORD_SAVED/KNOWN/IGNORED` |
| `chrome.runtime.sendMessage` | Content script / popup → service worker | `QUEUE_WORD_SAVE`, `DB_CALL`, `translate`, `dictionary`, `wordSenses`, `ai_*`, `FETCH_TTS`, `FETCH_NEURAL_TTS`, `OPEN_DASHBOARD` |
| Porta `chrome.runtime.connect` | Streaming de IA do service worker para a página | `utils/ai-stream.js` |

### 4.3 O service worker

`background/service-worker.js` é a central. Concentra: o **banco** (as páginas usam `utils/db.js` em *modo proxy* e cada chamada
vira `DB_CALL`, então o token de sessão nunca fica na página), a **tradução** e os dicionários (evita CORS da página),
a **IA** (`background/ai-generator.js`), a **fila local-first de salvar palavras** (`background/word-save-queue.js`: salvar
funciona offline e é reenviado depois, de forma idempotente), os **alarmes** (`background/reminders.js`), o **selo** com os
cards pendentes e a **notificação** de revisão (no máximo 1 a cada 20 h). O áudio do Google Tradutor só é buscado para a URL
permitida em `background/tts-url.js`.

### 4.4 Estado do player

O LinguaFlow **começa desligado** no player (o botão `LF` ou a tecla `C` liga). A regra de início vem de
`content/subtitles/activation-state.js` (modos `session`, `off`, `on`, `remember`). Ligar o LF no Max também liga a legenda
nativa por baixo (`content/subtitles/hbo-native-captions.js`), porque a Max só envia a legenda com ela ligada.
O dock pode ser recolhido para só o botão `LF` (`content/subtitles/dock-collapse.js`).

### 4.5 Onde a extensão guarda coisas

`chrome.storage.local` (sessão do Supabase, fila de palavras, escolhas de UI), `chrome.storage.session` (escolha de ativar
nesta sessão do navegador), IndexedDB (`LinguaFlow_OfflineDict` para dicionário, `lf-audio-cache` para áudio) e `localStorage`
da página (posição do dock, velocidade). Tudo isso é **cache descartável**; a verdade está no Supabase.

### 4.6 Permissões do manifest (e por que existem)

| Permissão | Uso |
|---|---|
| `storage`, `unlimitedStorage` | Sessão, filas e caches de dicionário/áudio |
| `alarms` | Sincronizar fila de palavras e escuta (1 min) e lembrete de revisão (60 min) |
| `notifications` | Lembrete de cards pendentes |
| `contextMenus` | "Salvar no LinguaFlow" com o botão direito |
| `tabs` | Reaproveitar a aba do LinguaFlow e avisar abas abertas de que o Cofre mudou |
| `host_permissions` | Provedores de tradução/dicionário e o projeto Supabase |

---

## 5. O dashboard (PWA) por dentro

- **Entrada:** `dashboard/dashboard.html` carrega `js/core/app.js` (módulo). O `app.js` registra o service worker da PWA,
  cuida de sessão, tema e do aviso "Atualizar".
- **Roteador:** em `app.js`. As telas pesadas são carregadas sob demanda (`import()`); o container de cada tela é um `Proxy`
  que **recusa escrita de uma renderização substituída**, então uma resposta atrasada nunca desenha sobre a tela errada.
  A rota restaurável fica no hash da URL (`js/core/routeHash.js`).
- **Navegação (#570)** — Hoje, Cursos, Leitura, Cofre e Progresso compartilham a mesma ordem no desktop e no celular. Leitura abre a lista de histórias. O atalho de criação continua abrindo o formulário. O plano usa a meta diária de cartões, as sessões e as revisões registradas. O atalho para uma história recente depende da consulta de arquivamento.
- **Rotas e arquivos:**

| Rota | Tela | Rota | Tela |
|---|---|---|---|
| `home` | `ui/homeView.js` | `courses` | `ui/coursesView.js` (+ `ui/courses/`) |
| `learn` | `ui/learnView.js` | `course-practice` | `ui/coursePracticeView.js` |
| `study` | `ui/studyView.js` (revisão FSRS) | `library` | `ui/libraryView.js` (o Cofre) |
| `stories` | `ui/storiesView.js` | `reader` | `ui/readerView.js` |
| `progress` / `stats` | `ui/progressView.js`, `ui/statsView.js` | `leagues` | `ui/leaguesView.js` |
| `settings` | `ui/settingsView.js` | `fluency-check` | `ui/fluencyCheckView.js` |
| `login` | `ui/loginView.js` | `admin` | `ui/adminView.js` (+ `ui/admin/`) |

- **PWA (`dashboard/sw.js`):** casca do app em cache, **rede primeiro** para código e navegação, nunca cacheia o Supabase.
  O nome do cache carrega a versão; versões antigas são apagadas.
- **Estilos:** `dashboard/css/` (`globals.css` com os tokens, `editorial.css`, `editorial-*.css`, `course-*.css`, `admin.css`).
- **Telas devem ter** estados de carregamento, vazio, erro e sucesso (`ui/viewState.js`), teclado e foco visível.

---

## 6. O backend (Supabase)

**Banco.** Segundo as migrations, todas as tabelas de `public` têm RLS ligado; leitura e escrita passam por `auth.uid()`. As funções privilegiadas
(`SECURITY DEFINER`) fixam `search_path`. Domínios das tabelas:

| Domínio | Tabelas principais |
|---|---|
| Vocabulário e cards | `words`, `cards`, `sentences`, `known_words`, `ignored_words`, `review_log`, `card_review_undos`, `card_adaptive_profiles`, `card_learning_signals` |
| Cursos | `course_catalog`, `course_lessons`, `course_units`, `course_practice_sessions`, `course_session_results`, `course_user_reviews`, `course_user_mistakes`, `course_user_notes`, `course_user_vocabulary`, `user_course_enrollment` |
| Leitura e histórias | `reader_texts`, `stories`, `translation_cache`, `canonical_lexicon` |
| Fluência | `fluency_skill_profiles`, `fluency_task_submissions`, `fluency_task_issues`, `learning_task_attempts` |
| Progresso e jogo | `user_stats`, `xp_ledger`, `user_achievements`, `league_meta`, `sessions`, `study_time_heartbeats`, `listening_intervals`, `media_watch_sessions`, `learning_events` |
| Conta e preferências | `settings`, `push_subscriptions` |
| Operação e admin | `admin_users`, `admin_sessions`, `admin_audit_log`, `admin_backups`, `admin_config`, `admin_flags`, `admin_pin_attempts`, `user_reports`, `api_usage_log`, `client_errors`, `keep_alive` |

**Migrations.** Append-only: nunca edite uma já aplicada; crie outra. Nome `AAAAMMDDHHMMSS_assunto.sql`. O CI as reproduz
num Postgres efêmero (`tests/db/validate-migrations.sh`).

**Edge Functions.** As que os clientes chamam validam o **usuário do token** (nunca um id vindo do corpo) e aplicam cota por usuário; as duas de cron validam uma chave de cron comparada em tempo constante:

| Função | Para que serve | Quem chama |
|---|---|---|
| `deepseek-chat` | Proxy de IA (a chave fica só no Supabase) | `dashboard/js/core/ai.js`, service worker |
| `tts` | Áudio neural (Edge TTS com reserva no Google) | `dashboard/js/core/tts.js`, service worker |
| `url-import` | Importa texto de uma URL para o Leitor, com defesa contra SSRF | `ui/readerView.js` |
| `fluency-assessment` | Avalia respostas da Checagem de Fluência | `utils/db.js` |
| `push-reminder` | Notificação push de revisão | `pg_cron` (não é chamada por clientes) |
| `email-reengagement` | E-mail de reengajamento | `pg_cron` |

**Segredos** ficam no Supabase (Secrets/Vault), nunca no repositório nem no cliente. O cliente só tem a URL do projeto e a
chave **publicável** (`utils/db.js`), que por desenho é pública; a proteção real é a RLS.

---

## 7. Como os dados fluem (os cinco caminhos que importam)

1. **Salvar uma palavra do vídeo.** Clique na palavra → `WordPopup` → `QUEUE_WORD_SAVE` → o service worker grava na fila local →
   `syncPendingWordSaves` chama `db.saveWord` → RPC `save_word_with_card`. Se estiver offline ou a rede falhar, a palavra espera
   na fila e é reenviada; duplicar não é possível (idempotência).
2. **Revisar um card.** `studyView.handleGrade` trava cliques duplos, gera um `operationId` e chama `logReview` → RPC atômica
   `record_card_review`. O **servidor** calcula o FSRS e decide se a avaliação é elegível (limites diários, card suspenso…).
   Reenviar a mesma operação é seguro.
3. **Praticar um curso.** `coursePracticeSession.js` guarda o estado (sem DOM); ao concluir, sair da tela, **recarregar ou fechar
   a aba** o parcial vai para `sessionStorage` e é enviado por `commitPractice` (idempotente por `client_session_id`) na
   próxima abertura dos Cursos.
   Nível e sequência pedagógica são definidos por aula em `course_lessons`: `rpc_course_path` recomenda a primeira
   pendente do nível atual que cumpre pré-requisitos; `rpc_course_catalog` informa faixas de cursos mistos e níveis
   individuais. A fonte histórica é `supabase/content/curriculum.mjs`, preservada após publicação;
   o aceite de áudio é `supabase/content/curriculum-current.mjs`; a organização histórica #533 está em
   `supabase/content/curriculum-pedagogy.mjs`; a sequência vigente #535 é `supabase/content/curriculum-sequence.mjs`. Base é obrigatória; extras/opcionais não bloqueiam avanço.
   Planejamento, etapas, dependências e 35 novas aulas de aplicação/consolidação em [SEQUENCIA_PEDAGOGICA.md](product/SEQUENCIA_PEDAGOGICA.md).
   `courseCompletion` salva antes de consultar a trilha e mostra continuar ou finalizar, com retries separados de gravação e recomendação. Cada nível clicável abre `courseLevel` em página própria (`#courses/level/A1`), com módulos, progresso e retorno após a prática; `courseLevelProgress` apresenta evolução em Meus cursos. `course_level_completions` preserva a base concluída com snapshot autoritativo, inclusive quando novas aulas são acrescentadas. Critérios e auditoria histórica em
   [CURRICULO_CEFR.md](product/CURRICULO_CEFR.md). Aulas novas sem auditoria ficam fora da trilha; IDs e progresso são preservados.
4. **Ler uma URL.** `readerView` → `url-import` (valida DNS e IPs a cada redirecionamento) → texto limpo → tabela `reader_texts`.
5. **Checagem de fluência.** `fluencyCheckView` → `utils/db.js` → `fluency-assessment` (IA avalia pela rubrica) →
   RPC autoritativa grava o perfil. O cliente não calcula nível.

---

## 8. Segurança em uma página

- **RLS em 100% das tabelas** e funções privilegiadas com `search_path` fixo. Monitor agendado confere o isolamento entre
  duas contas em produção (`production-rls.yml`).
- **Sem segredos no cliente.** Chaves de IA e de e-mail ficam no Supabase.
- **Sessão fora da página.** Em sites de vídeo, só o service worker fala com o Supabase com o token.
- **Conteúdo de fora é hostil:** legenda, texto da web e resposta de IA entram no DOM escapados (`utils/html.js`,
  `ui/viewState.js`) e há testes específicos (`untrusted-html-security`).
- **Ponte da página:** mensagens do MAIN world só valem com o nonce da injeção atual.
- **Fetch arbitrário recusado:** `FETCH_TTS` só busca `https://translate.google.com/translate_tts`.
- **CSP** da extensão no `manifest.json` e da PWA no `vercel.json`.
- Política de reporte: [SECURITY.md](../SECURITY.md).

---

## 9. Regras de trabalho (resumo do [AGENTS.md](../AGENTS.md))

**Continuidade para a próxima IA.** Leia os documentos locais `HANDOFF.md` e `MASTER_BLUEPRINT.md`, quando disponíveis,
e confira Git, Issues e PRs antes de agir. Esses documentos são ignorados pelo Git; em outro clone, use este mapa,
os documentos de produto e as Issues/PRs como ponto de partida. Ao entregar trabalho, registre o que mudou,
as evidências, as limitações e o próximo arquivo/função/query a trabalhar, conforme o contrato do `AGENTS.md`.

**Publicação de conteúdo conferida (2026-10-06, anterior à auditoria de níveis #528).** A continuação do Claude Code no plano
[#505](https://github.com/cascaoconcurseiro/linguaflow/issues/505) publicou Fala Conectada B2
([#524](https://github.com/cascaoconcurseiro/linguaflow/pull/524), documentação em
[#525](https://github.com/cascaoconcurseiro/linguaflow/pull/525)): 8 capítulos e 80 frases, `is_published = true`
e `is_core = false`. As fontes são `supabase/content/batches/fala-conectada-1.mjs` e a revisão
`fala-conectada-2.mjs`; ambas as migrations foram aplicadas e conferidas no banco. O catálogo tem 30 cursos;
a trilha B2 permanece com 74 capítulos. Loja e página do curso foram verificadas no Brave com conta real,
mas a prática completa e o aceite humano de tradução/IPA continuavam pendentes nessa entrega.
O dono aprovou o áudio de Fala Conectada e do piloto de reduções
[#503](https://github.com/cascaoconcurseiro/linguaflow/issues/503) em 2026-10-07.
A inclusão das nove aulas na trilha usa a migration separada `20261007090000_course_audio_acceptance.sql`;
não reclassifica os níveis nem equivale a revisão humana de tradução/IPA.
A fonte efetiva prevê 372 aulas centrais após essa migration (A1 28, A2 88, B1 142, B2 102, C1 12).
Implementação e evidência da publicação separada no PR
[#530](https://github.com/cascaoconcurseiro/linguaflow/pull/530); rollback de flags em
`supabase/rollback/course_audio_acceptance_503.sql`, antes do rollback curricular se ambos forem necessários.
Consulte [CURSOS.md](product/CURSOS.md) para o estado do produto e
[EDITORIAL_CURSOS.md](product/EDITORIAL_CURSOS.md) para o fluxo de conteúdo. Não reaplique essas migrations
para retomar a revisão; primeiro confira o histórico do banco.

**Auditoria curricular #528 (2026-10-06).** Revisa 30 cursos, 372 aulas e 4.088 itens; 186 aulas mudam de nível.
Gírias saem do A1, cursos mistos recebem níveis por aula e a sequência passa a seguir pré-requisitos.
Consulte [CURRICULO_CEFR.md](product/CURRICULO_CEFR.md) e [CURRICULO_AULAS.csv](product/CURRICULO_AULAS.csv).
Migration `20261006230000` publicada no Supabase em 2026-10-07, antes da interface, e registrada com SQL integral.
Conferência: 30 cursos, 372 aulas, 4.088 itens e 363 aulas centrais; A1 28, A2 88, B1 142, B2 102, C1 12.
Conteúdo preservado por hash `d0002890d367706d6d43090022638f99`; pré-requisitos e cursos opcionais conferidos.
Interface: PR [#529](https://github.com/cascaoconcurseiro/linguaflow/pull/529). Evidências de integração e QA ficam na Issue/PR e no handoff;
o inventário e a auditoria editorial não comprovam sozinhos publicação em produção.
O PR #529 foi integrado à main (`1bccfc6`) e publicado na Vercel. QA Brave autenticado em 2026-10-07:
filtro A1 encontra quatro cursos, Primeiras Frases contém dez capítulos A1 e dois A2,
e a trilha recomenda a segunda aula A1 após a primeira concluída. Uma aba aberta antes do deploy
mostrava o nível único antigo do curso; recarregar carregou a interface com faixas e filtros por aula.

- **Toda mudança começa por uma Issue** (Correção, Melhoria ou Nova função), com escopo, critérios de aceite, riscos e plano de teste.
- Branch a partir da `main`; **deploy só por Pull Request**, com `Closes #N`/`Refs #N`, CI verde e revisão. Nunca push direto.
- **Commits convencionais** (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`…) com **assunto começando em minúscula**; o CI
  rejeita o contrário. Use o modelo `.github/pull_request_template.md`.
- **Mudança de comportamento é teste primeiro** (vermelho, verde, refatora). Testes de contrato e de navegador real são coisas
  diferentes; nunca declare visual ou animação validados só por teste de código.
- **Interface:** estados de carregamento/vazio/erro/sucesso, `prefers-reduced-motion`, teclado, foco visível, nomes acessíveis.
- **Migrations são append-only**; segredos ficam fora do cliente, dos logs e do Git.
- Atualize o `CHANGELOG.md` para mudança que o usuário percebe e este mapa para mudança de estrutura.
- Registre decisões de arquitetura na seção 6 de [ARQUITETURA.md](ARQUITETURA.md).

---

## 10. Testes e qualidade

| Camada | Onde | Como rodar |
|---|---|---|
| Unitário e contrato | `tests/*.test.mjs` | `npm test` (= `test:release`; o `pretest:release` roda antes os grupos de estabilização, adaptativo, fluência…) |
| Extensão | vários, agrupados | `npm run test:ext` |
| Banco | `tests/db/` | `bash tests/db/validate-migrations.sh` (Postgres efêmero) |
| Navegador real | `tests/e2e/` | `npm run test:e2e` (Playwright, carrega a extensão num Chromium) |
| Conteúdo dos cursos | `scripts/content-check.mjs` | `npm run content:check` |
| Lint e código morto | `biome.json`, `knip.json` | `npm run lint:biome`, `npm run lint:knip` (rodam no CI) |
| Este mapa | `scripts/generate-project-map.mjs` | `npm run test:project-map` |

Muitos testes **leem o código-fonte como texto** (verificam que certos trechos existem). Ao mover código entre arquivos, os testes
precisam apontar para o novo lugar sem perder a exigência original.

**CI (`.github/workflows/release.yml`):** Biome, Knip, commitlint, Playwright, cobertura, observabilidade, `npm audit`, testes do
motor, replay das migrations e o `test:release` completo. Os testes do CI **não** provam: RLS real (há um workflow à parte),
Supabase e Edge Functions em produção, login real, comportamento dos sites reais (tela cheia, legendas reais, Disney+/Prime) nem
QA visual. Essas validações são manuais e devem ser declaradas no PR.

---

## 11. Versões e publicação

A versão aparece em **quatro lugares que precisam andar juntos**: `package.json`, `manifest.json`, `dashboard/sw.js`
(nome do cache e URLs da casca) e `dashboard/js/core/app.js` (`CLIENT_BUILD`). Quem confere: `scripts/package-extension.mjs`
(`package.json` × `manifest.json`) e `tests/release-smoke.mjs` (manifest × `CLIENT_BUILD` × nome do cache). O `?v=` de
`dashboard/dashboard.html` e da casca do `sw.js` também é conferido pelo teste de release. Passos de uma versão: atualizar `CHANGELOG.md` → subir a versão nos lugares acima → PR → CI verde → merge
(a Vercel publica o dashboard) → `npm run build:extension` gera o `.zip` em `dist/` (ignorado pelo git).

---

## 12. Onde mexer quando eu quero…

| Quero mudar… | Vá para |
|---|---|
| Atalhos de teclado do player | `content/subtitles/player-hotkeys.js` e a lista em `content/subtitles/shortcuts-help.js` |
| Como a legenda aparece (posição, tamanho, modo) | `content/subtitle-engine.js` (UI) e `content/settings-panel.js` (opções) |
| Captura da legenda no YouTube / Max | `content/youtube-hook.js`, `content/hbo-inject.js`, `content/injector.js` |
| Botões do player (dock) | Max/Netflix/Disney/Prime: `content/max-player-ui.js`; YouTube: `_injectYouTubeControls` no motor e `content/subtitles/youtube-dock-styles.js` |
| Popup de palavra (tradução, salvar, IPA) | `content/word-popup.js` e `content/popup/popup-linguistics.js` |
| Salvar palavras / fila offline | `background/word-save-queue.js`, `background/service-worker.js`, `utils/db.js` |
| Tradução e dicionários | `utils/translator.js`, `utils/offline-dict.js`, `utils/word-senses.js` |
| Voz / TTS | `utils/tts.js` (extensão), `dashboard/js/core/tts.js` (site), `supabase/functions/tts` |
| Revisão de cards e FSRS | `dashboard/js/ui/studyView.js` (tela) e as RPCs em `supabase/migrations` (regra; o cliente não calcula) |
| Cursos | `dashboard/js/ui/coursePracticeView.js`, `dashboard/js/core/coursePracticeSession.js`, `utils/db/courses-repo.js`, [CURSOS.md](product/CURSOS.md) |
| Conteúdo dos cursos | `supabase/content/` e [EDITORIAL_CURSOS.md](product/EDITORIAL_CURSOS.md) |
| Histórias e Leitor | `dashboard/js/ui/storiesView.js`, `readerView.js`, `supabase/functions/url-import` |
| XP, ligas, streak | RPCs e `xp_ledger` no banco; telas `homeView.js`, `leaguesView.js` |
| Console de admin | `dashboard/js/ui/admin/` |
| Preferências da extensão | `content/settings-panel.js` (gravação agrupada dos sliders) |
| Login da extensão | `popup/popup.js`, `utils/db.js` |
| Nova rota do dashboard | `dashboard/js/core/app.js` (e `routeHash.js` se restaurável) |
| Nova migration | `supabase/migrations/` (nunca edite as antigas) |

---

## 13. Glossário

| Termo | Significado |
|---|---|
| **LF** | LinguaFlow; também o botão liga/desliga no player |
| **Dock** | Barra de botões do LinguaFlow no player (vertical no Max/Netflix/Disney+/Prime, horizontal no YouTube) |
| **Cofre** | Tela `library`: as palavras e frases que o aluno salvou |
| **FSRS** | Algoritmo de repetição espaçada (v4.5); calculado só no servidor |
| **RPC** | Função do Postgres chamada pela API (`/rest/v1/rpc/...`) |
| **RLS** | Row Level Security: o banco só entrega ao usuário as linhas dele |
| **CEFR** | Níveis A1 a C2 de proficiência |
| **MAIN world** | O mundo JavaScript da própria página (os hooks de legenda rodam aqui) |
| **Nonce** | Código aleatório de cada injeção que autentica as mensagens da página |
| **bfcache** | Cache de voltar/avançar do navegador, que guarda a página inteira |
| **Shadowing** | Repetir a fala logo depois de ouvir (modo de legenda e ação do dock) |
| **Idempotente** | Repetir a operação não duplica o efeito (base das filas e dos retries) |

---

## 14. Inventário de arquivos (gerado)

**Porte:** `P` até 150 linhas · `M` até 500 · `G` até 1000 · `GG ⚠` acima de 1000 (candidato a divisão).
Para atualizar: `npm run map`.

Revisão do curso (#531): agenda no servidor com teto de 30 dias no Fácil e avanço diário único; reforços locais preservam a evidência original e resultados únicos. Ver `docs/product/CURSOS.md`.

<!-- mapa:inicio (gerado por scripts/generate-project-map.mjs; não edite à mão) -->

### Raiz e configuração

| Arquivo | Porte | Para que serve |
|---|---|---|
| `.mcp.json` | P | Servidores MCP usados nas sessões de desenvolvimento assistido. |
| `biome.json` | P | Regras do Biome (lint e formatação) aplicadas em scripts, utils, dashboard/js/core e tests. |
| `commitlint.config.cjs` | P | Regras de mensagem de commit (Conventional Commits), validadas no CI. |
| `config/biome-undeclared/biome.json` | P | Configuração do Biome só para detectar variáveis não declaradas. |
| `knip.json` | P | Configuração do Knip (código e dependências não usados). |
| `manifest.json` | M | Manifest MV3 da extensão: permissões, sites, content scripts e recursos expostos. |
| `package.json` | P | Versão, dependências de desenvolvimento e todos os scripts de teste/lint/build. |
| `playwright.config.mjs` | P | Configuração dos testes de navegador (Playwright): pasta tests/e2e, relatórios e servidor local. |
| `stryker.config.mjs` | P | Configuração do teste de mutação (Stryker) sobre utils/schema.js. |
| `vercel.json` | P | Deploy do dashboard na Vercel: rewrites para `/dashboard/*`, cabeçalhos de segurança e cache. |

### Extensão Chrome — service worker (`background/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `background/ai-generator.js` | M | Geração com IA no service worker: frases, histórias, variações e preenchimento de frases que faltam nos cards. |
| `background/ai-requests.js` | M | Pedidos de IA do service worker: configuração da chave, repetição de requisições, explicações (palavra, frase, contexto rápido), chat e chunks. |
| `background/cache-cleaner.js` | P | Limpeza dos caches descartáveis (dicionários, Linguee, Reverso, traduções) para liberar espaço quando o armazenamento enche. |
| `background/dictionary.js` | M | Dicionário do service worker: busca a definição, a pronúncia e os exemplos de uma palavra em fontes abertas. |
| `background/reminders.js` | P | Alarmes e lembrete de revisão do service worker (#465) |
| `background/service-worker.js` | G | Service worker MV3: central de mensagens (tradução, dicionário, IA, fila de salvar palavras), alarmes, selo de cards e notificação de revisão. |
| `background/tts-url.js` | P | URLs que o service worker aceita buscar para TTS (#470) |
| `background/word-classifier.js` | P | Classificador de categoria de palavras (palavra, phrasal verb, expressão, gíria): regra estática primeiro, IA como reforço. |
| `background/word-save-queue.js` | P | regras puras da fila local-first de palavras (lf_pending_word_saves_v1). O service worker guarda e sincroniza; aqui fica só a decisão do que repetir e o que mostrar ao… |

### Extensão Chrome — popup (`popup/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `popup/popup.html` | P | Popup da extensão: entrar na conta, ver resumo do dia e abrir as configurações do player. |
| `popup/popup.js` | M | login próprio da extensão (sessão independente do site). |

### Extensão Chrome — fontes locais e licenças (`assets/fonts/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `assets/fonts/DMSans-OFL.txt` | P | Licença SIL OFL 1.1 de DM Sans, incluída no pacote. |
| `assets/fonts/DMSans.ttf` | GG ⚠ | DM Sans variável original, empacotada para o painel de configurações. |
| `assets/fonts/LibreCaslonText-OFL.txt` | P | Licença SIL OFL 1.1 de Libre Caslon Text, incluída no pacote. |
| `assets/fonts/LibreCaslonText.ttf` | G | Libre Caslon Text variável original, empacotada para o painel de configurações. |
| `assets/fonts/OpenDyslexic-Bold.woff2` | M | OpenDyslexic bold local para configurações e legendas acessíveis. |
| `assets/fonts/OpenDyslexic-OFL.txt` | P | Licença SIL OFL 1.1 de OpenDyslexic, incluída no pacote. |
| `assets/fonts/OpenDyslexic-Regular.woff2` | M | OpenDyslexic regular local para configurações e legendas acessíveis. |
| `assets/fonts/SOURCES.md` | P | Proveniência e revisões fixas das fontes locais originais. |

### Extensão Chrome — scripts injetados nas páginas (`content/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `content/boot.js` | P | Bootloader necessário pois o Chrome não aceita "type: module" diretamente nos content_scripts nativos. |
| `content/hbo-inject.js` | P | Injetado via manifest world:MAIN + document_start Intercepta XHR e Fetch para capturar VTT de legendas do HBO/Max/Netflix |
| `content/index.js` | P | Entrada dos scripts de vídeo: só roda em sites suportados e monta o motor de legendas, o dock, o painel de configurações e a revisão rápida. |
| `content/injector.js` | P | Injeta scripts no MAIN world contornando o bug do Chrome (Manifest V3) que gera spam de "Blocked script execution in 'about:blank'" quando usamos "world": "MAIN" no ma… |
| `content/max-player-ui.js` | M | Dock lateral de controles (Max, Netflix, Disney+, Prime): botão LF, frase anterior/próxima, loop, shadowing, velocidade, painel e configurações. |
| `content/review-overlay.js` | M | LinguaFlow Review Overlay — Revisão rápida durante vídeos Mostra 1 flashcard por vez como overlay sem interromper o vídeo. |
| `content/settings-panel.js` | M | Painel de configurações da extensão no player (Shadow DOM): aparência da legenda, sincronia, idiomas e gravação das preferências. |
| `content/settings-panel/expression-mark-options.js` | P | As cinco marcas de expressão da legenda que o painel de configurações liga e desliga. |
| `content/settings-panel/markup.js` | G | Estrutura do painel: Shadow DOM com o CSS e o HTML de todas as seções de configuração. |
| `content/settings-panel/storage.js` | P | Lê e grava as configurações do painel no banco (importado sob demanda para não pesar no carregamento). |
| `content/subtitle-engine.js` | G | Motor de legendas: captura, sincronização, tradução, palavras clicáveis, painel lateral, dock do YouTube e atalhos do player. |
| `content/web-reader.js` | G | LinguaFlow Web Reader — Modo Leitura para qualquer site Ativado por duplo-clique em palavra ou seleção de texto. |
| `content/word-popup.js` | G | LinguaFlow Pro — Word Popup v5 (unified storage, bilingual examples, full grammar) |
| `content/word-popup/ai-context.js` | G | IA no popup: explicar o contexto, gerar frase e trechos, exemplos do vídeo e aviso de login. |
| `content/word-popup/first-recall.js` | P | Primeira lembrança: pergunta de recordação mostrada na primeira vez que a palavra aparece. |
| `content/word-popup/lookup.js` | M | Dados do popup: expressão, CEFR, falsos cognatos, tradução, dicionário, sentidos e trechos de uso. |
| `content/word-popup/positioning.js` | M | Posicionamento do popup sobre o player e acompanhamento da posição. |
| `content/word-popup/save.js` | M | Salvar a palavra (card + contexto), enriquecimento tardio, aviso de salvo e ignorar palavra. |
| `content/youtube-hook.js` | M | Script injetado no MAIN WORLD para contornar o CSP estrito do YouTube e capturar a legenda direto da fonte de rede sem atraso. |

### Extensão Chrome — legendas (`content/subtitles/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `content/subtitles/activation-state.js` | P | Estado inicial do botão LF nos players (Issue #418) |
| `content/subtitles/active-cue.js` | P | Escolha da fala ativa e do fim efetivo. |
| `content/subtitles/bridge-security.js` | P | Validação e segurança de mensagens da ponte de legendas Extraído de content/subtitle-engine.js |
| `content/subtitles/caption-conflict.js` | P | Detecta outra extensão de legendas (Language Reactor) no mesmo vídeo (#400): duas camadas de legenda se sobrepõem e o usuário não sabe qual desativar. |
| `content/subtitles/dock-collapse.js` | P | Recolher/expandir o dock de controles (#462) |
| `content/subtitles/dock-layout.js` | P | Lógica de layout responsivo para a dock horizontal do player Extraído de content/subtitle-engine.js |
| `content/subtitles/engine/caption-display.js` | G | A legenda na tela: host/Shadow DOM, posicionamento, renderização dual, palavras clicáveis e marcas de expressão. |
| `content/subtitles/engine/capture.js` | G | Obtenção das legendas: YouTube (XHR/VTT), DOM da plataforma, loop de sincronização, correção de encoding e legendas nativas. |
| `content/subtitles/engine/export.js` | M | Exportação da transcrição: PDF, CSV e Anki. |
| `content/subtitles/engine/playback.js` | G | Controles de reprodução: navegar entre falas, loops A-B e por fala, shadowing, foco por palavra e velocidade. |
| `content/subtitles/engine/sidebar-panel.js` | M | Painel lateral: criação, abertura, tema, destaque da fala atual e rolagem. |
| `content/subtitles/engine/transcript-tab.js` | M | Aba de transcrição do painel: lista de falas, explicação de linha por IA e tradução da barra lateral. |
| `content/subtitles/engine/words-tab.js` | M | Aba de palavras do painel: vocabulário do vídeo, marcar como conhecida e explorador de frases. |
| `content/subtitles/engine/youtube-dock.js` | M | Dock de botões do LinguaFlow na barra de controles do YouTube e sincronização do estado dos botões de loop. |
| `content/subtitles/expression-marks.js` | P | Marcas de expressão na legenda (phrasal, gíria, fala reduzida, contração, "soa como", marcador): tipos, CSS de cada traço, chaves de configuração e rótulos. |
| `content/subtitles/hbo-native-captions.js` | P | Liga a legenda nativa da Max/HBO por código. |
| `content/subtitles/hover-tip.js` | P | Dica leve ao passar o mouse numa palavra (#369): tradução e traduções por classe gramatical, sem IA e sem abrir o card. O clique continua abrindo o card completo. |
| `content/subtitles/line-explainer.js` | P | "Explicar esta fala" (Issue #347): prompt com a fala e as vizinhas, leitura segura da resposta da IA e cache local por vídeo + início da fala + idioma. |
| `content/subtitles/lookup-memory.js` | P | Memória de consultas repetidas (#488) |
| `content/subtitles/player-hotkeys.js` | M | Gerenciamento isolado dos atalhos de teclado do player Centro de Comando: A, S, D, Q, R, P, O, C, Espaço, Z, X, B, V, F, M, [ ], ? (lista em subtitles/shortcuts-help.js) |
| `content/subtitles/shadow-mode.js` | P | Modo shadowing (#456) Mostra a fala anterior (apagada), a atual (destaque) e a próxima (meio-tom) no lugar da legenda, com uma barra fina de progresso da fala. Só lógi… |
| `content/subtitles/shortcuts-help.js` | P | Painel de atalhos do player (Issue #432) Fonte única da lista de atalhos mostrada ao aluno; o teste de contrato garante que cada tecla listada aqui existe em player-ho… |
| `content/subtitles/smart-captions.js` | P | Legenda que se adapta ao que o aluno já sabe (#488) |
| `content/subtitles/start-tip.js` | P | Dica de primeira vez ancorada no botão LF (Issue #421) |
| `content/subtitles/subtitle-panel-styles.js` | M | CSS do painel lateral de legendas (palavras clicáveis, temas claro e escuro, marcas de expressão), injetado no documento fora do Shadow DOM. |
| `content/subtitles/subtitle-shadow-template.js` | M | HTML e CSS da legenda dentro do Shadow DOM (original, tradução, marcas de expressão e aviso), montados a partir do CSS de shadowing e do CSS das marcas. |
| `content/subtitles/transcript-render.js` | P | Funções puras de texto da legenda: segmentação em palavras/expressões (tela e roteiro), destaque de busca e estado de carregamento do roteiro. |
| `content/subtitles/video-vocabulary.js` | M | Vocabulário de um vídeo agrupado por lema, palavras-chave para o aluno e resumo de compreensão sem exagero. |
| `content/subtitles/vtt-parser.js` | P | Parser de legendas WebVTT Extraído de content/subtitle-engine.js (HBO Max / Max / VTT streams) |
| `content/subtitles/word-frequency.js` | P | Palavras muito comuns do inglês: lista de stop words e posição de frequência (top 5 mil) usadas na legenda e no vocabulário do vídeo. |
| `content/subtitles/youtube-dock-styles.js` | G | CSS dos controles LinguaFlow na barra do YouTube (Issue #429) Extraído sem alteração de content/subtitle-engine.js; o texto é injetado em <style id="lf-yt-styles">. |

### Extensão Chrome — análise linguística do popup de palavra (`content/popup/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `content/popup/popup-linguistics.js` | M | Regras puras do popup de palavra: limpa explicações de IA, detecta falsos cognatos, expressões e blocos comuns e rotula a classe gramatical. |

### Dashboard PWA — núcleo (`dashboard/js/core/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `dashboard/js/core/achievements.js` | P | Onda 8 (Gerente + Eng. SRS): sistema de conquistas — celebra marcos que já existem nos dados (streak, palavras salvas, palavras maduras, histórias), sem tabela nova ne… |
| `dashboard/js/core/adaptiveLearning.js` | P | Regras de aprendizagem adaptativa: plano por card, honestidade da autoavaliação, perfil do aluno e detecção de cansaço. |
| `dashboard/js/core/ai.js` | G | cliente de IA do dashboard. |
| `dashboard/js/core/app.js` | G | Núcleo do dashboard: roteador com renderização protegida contra tela antiga, sessão, tema, atualização da PWA e avisos. |
| `dashboard/js/core/courseBreakdown.js` | P | #544/#551: o que o painel "Mostrar resposta" exibe para a frase EFETIVAMENTE praticada. |
| `dashboard/js/core/courseCompletion.js` | P | Consulta a recomendação somente depois de confirmar o progresso no servidor. |
| `dashboard/js/core/coursePracticeSession.js` | M | Estado de uma sessão de prática, sem DOM. Regras de combo: só acerto sem envio errado e sem dica soma combo; dica, resposta revelada, envio errado ou pular quebram o c… |
| `dashboard/js/core/coursePrefs.js` | P | Preferências do player de cursos, guardadas neste navegador. |
| `dashboard/js/core/courseReviewPacing.js` | P | meta diária das revisões do curso (#501). |
| `dashboard/js/core/courseVault.js` | P | Cursos → Cofre (#434): leva uma frase/palavra estudada num curso para a fila única de revisão espaçada (FSRS, calculada no servidor). É sempre uma ação explícita do al… |
| `dashboard/js/core/env.js` | P | Detecção única do contexto de execução: página da extensão Chrome ou PWA na web. |
| `dashboard/js/core/epub.js` | P | Leitor de EPUB no navegador (Onda 3.1). Um .epub é um .zip com XHTML dentro; usamos fflate (CDN, ~8KB, só descompacta) e o DOMParser nativo do browser pra ler a estrut… |
| `dashboard/js/core/fluencyCheck.js` | M | Modelo de domínio da Checagem de Fluência: níveis A1–B2, habilidades, decisão de tentativa e força da evidência. |
| `dashboard/js/core/fluencyTaskCatalog.js` | M | Catálogo versionado de tarefas de fluência por nível e habilidade, com validação e sobreposição de texto estudado. |
| `dashboard/js/core/inputEngine.js` | M | LinguaFlow — Motor de Entrada e Tokenizador de Palavras Arquivo: dashboard/js/core/inputEngine.js Responsabilidade: Divisão em slots de palavras, cálculo de largura 'ch' |
| `dashboard/js/core/intakeRelease.js` | P | Devolve à fila as palavras que o freio de entrada segurou, quando a dívida baixa (#495). |
| `dashboard/js/core/readability.js` | P | mede o nível CEFR REAL de um texto gerado (A4 do backlog). |
| `dashboard/js/core/reviewBatches.js` | P | Tamanhos de sessão da Revisão dos Cursos (#398). ~30 s por frase: 10 frases cabem em ~5 minutos. Fila grande desanima, então oferecemos uma sessão curta |
| `dashboard/js/core/routeHash.js` | P | Hash das rotas: "#rota" e, em Cursos, "#courses/<seção>" ou "#courses/course/<id>". |
| `dashboard/js/core/sessionQueue.js` | P | Interleaving inteligente da sessão (Marco 2 do motor pedagógico). Decisão do Eng. SRS + Linguista |
| `dashboard/js/core/soundFx.js` | P | Sons do player de cursos gerados na hora com Web Audio (sem arquivos): um clique curto de tecla e tons curtos de feedback. Implementação própria. |
| `dashboard/js/core/statsEngine.js` | P | Agregações PURAS para a tela de Estatísticas (Onda 2.1). |
| `dashboard/js/core/todayPlan.js` | P | Plano único de hoje (#495): junta revisões de cards, revisões do curso e a próxima lição em passos curtos, com um só botão. |
| `dashboard/js/core/tts.js` | M | Áudio natural (Google TTS) com cache em IndexedDB + download do MP3. |
| `dashboard/js/core/videoContext.js` | P | Contexto de vídeo salvo pela extensão. Só YouTube recebe embed: demais plataformas podem bloquear iframes (DRM) e devem abrir no ponto salvo. |
| `dashboard/js/core/videoWordStats.js` | P | Palavras salvas a partir de vídeos (#399). O Cofre já agenda revisão para elas; aqui só medimos quantas vieram de vídeo e quantas já fixaram, para o aluno ver que o há… |
| `dashboard/js/core/ytPlayer.js` | M | Player único de trechos. A fronteira start/end é controlada por uma única máquina de estados local; o iframe não é recarregado a cada repetição. |

### Dashboard PWA — telas (`dashboard/js/ui/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `dashboard/js/ui/activityHeatmap.js` | P | mapa de calor anual (segunda a domingo), navegável por teclado. Usado em Progresso e na Análise dos Cursos. |
| `dashboard/js/ui/adminView.js` | M | Casca do console administrativo (#408): porta de acesso (papel + PIN), abas acessíveis e carga preguiçosa de cada aba. A autoridade é do servidor; aqui só se esconde o… |
| `dashboard/js/ui/coursePracticeView.js` | GG ⚠ | Player de prática (modo foco): ouvir a frase e digitá-la palavra por palavra. |
| `dashboard/js/ui/coursePrepareModal.js` | P | Diálogo antes da prática: modo (fácil / médio / difícil) e configurações. |
| `dashboard/js/ui/coursesView.js` | P | Área de Cursos: navegação própria (Início, Meus cursos, Loja, cadernos, Análise, Ranking) e a página de cada curso. Dados vindos do banco; sem conteúdo de demonstração. |
| `dashboard/js/ui/firstSteps.js` | P | Primeiros passos da tela Hoje (#427): para quem ainda não salvou nenhuma palavra, o caminho é o mesmo da promessa do produto — entender o que você assiste e salvar a p… |
| `dashboard/js/ui/fluencyCheckView.js` | G | Tela da Checagem de Fluência: passos, envio das respostas, estados de carregamento/erro e adaptador de dados. |
| `dashboard/js/ui/homeView.js` | GG ⚠ | Tela Início: próximo passo do dia, palavras difíceis, horas de estudo, conquistas e avisos. |
| `dashboard/js/ui/homeViewStyles.js` | M | Estilos da tela Início, injetados uma vez no <head> pela homeView. |
| `dashboard/js/ui/leaguesView.js` | M | Tela de Ligas: liga atual, ranking da semana e os 5 que avançam. |
| `dashboard/js/ui/learnView.js` | P | Tela Aprender: escolhe entre histórias no seu nível, o Leitor de textos e aprender com vídeo (YouTube e Max). |
| `dashboard/js/ui/libraryView.js` | G | Tela Cofre: palavras e frases salvas por baralho ou por palavra, busca, revisão por tema e preenchimento do contexto que falta. |
| `dashboard/js/ui/libraryViewStyles.js` | M | Estilos da tela Cofre, injetados uma vez no <head> pela libraryView. |
| `dashboard/js/ui/loginView.js` | M | Tela de login e cadastro (entrar ou criar conta). |
| `dashboard/js/ui/progressView.js` | M | Progresso = estatísticas de todo o sistema (vídeo, leitura, revisões FSRS, cursos, histórias e escuta) a partir de uma única RPC (rpc_system_stats). |
| `dashboard/js/ui/readerView.js` | G | Modo Leitor estilo LingQ. |
| `dashboard/js/ui/readingHub.js` | P | Cabeçalho comum de Leitura (Histórias guiadas × Meus textos), compartilhado pelas duas telas. |
| `dashboard/js/ui/reportProblem.js` | P | "Ajuda e relatos" nas Configurações (#412): o usuário descreve um bug, sugestão, abuso ou falha de segurança. O servidor valida, limita a 5 por dia e deduplica; aqui h… |
| `dashboard/js/ui/settingsView.js` | GG ⚠ | Tela Configurações: nível aproximado, limites diários, motor de memória (FSRS) e perfis de SRS, áudio, lembretes e e-mail, dados e portabilidade, ajuda e relatos, cont… |
| `dashboard/js/ui/statsView.js` | M | Onda 2.1 (Gerente+Eng. SRS): tela de Estatísticas, paridade com o "Stats" do Anki. Consome dados REAIS do Supabase (cards, review_log, sessions) através de statsEngine… |
| `dashboard/js/ui/stories/storyFormat.js` | P | Texto das histórias: lista de falsos cognatos e conversão do texto em parágrafos no formato de livro. Funções puras. |
| `dashboard/js/ui/stories/storyGeneration.js` | P | Geração de histórias: roteia para a extensão ou para a Edge Function e escolhe as palavras do aluno para o reencontro. |
| `dashboard/js/ui/stories/storyTranslation.js` | P | Tradução de palavras e frases nas histórias: cofre local, extensão, tradutor, MyMemory e IA como último recurso. |
| `dashboard/js/ui/storiesQuiz.js` | M | Quiz das histórias: valida as perguntas devolvidas pela IA (3 a 5, com 4 opções), gera o quiz e o desenha na tela. |
| `dashboard/js/ui/storiesView.js` | GG ⚠ | Tela Histórias: gera e lê histórias por nível, formato de livro, tradução no hover, quiz e relatório. |
| `dashboard/js/ui/storiesViewStyles.js` | P | Estilos da tela Histórias, injetados uma vez no <head> pela storiesView. |
| `dashboard/js/ui/storyReport.js` | P | "Reportar problema nesta história" (#435): histórias são geradas por IA e ninguém as revisa antes de chegarem ao aluno; este atalho leva o aluno a apontar o problema n… |
| `dashboard/js/ui/study/cardModals.js` | M | Janelas da revisão: edição rápida do cartão (tecla E) e informações completas do cartão (tecla I). |
| `dashboard/js/ui/study/feedback.js` | P | Feedback da avaliação: som curto de acerto/erro (Web Audio) e o "+XP" flutuante. |
| `dashboard/js/ui/study/studyText.js` | P | Funções puras de texto da revisão: comparar respostas digitadas (normalização e distância de edição) e formatar intervalos. |
| `dashboard/js/ui/study/youglish.js` | P | Widget do YouGlish na revisão: carrega o script remoto, busca a palavra, pausa o vídeo e limpa o estado ao sair. |
| `dashboard/js/ui/studyView.js` | GG ⚠ | Tela Estudar (revisão FSRS): fila de cards, 4 formas de revisar, avaliação idempotente, desfazer, áudio e sessão. |
| `dashboard/js/ui/studyViewStyles.js` | M | Estilos da tela Estudar (revisão FSRS), injetados uma vez no <head> pela studyView. |
| `dashboard/js/ui/systemNotice.js` | P | Faixa de aviso global definida em Admin > Sistema (#408). Falha em silêncio: aviso nunca bloqueia o estudo. |
| `dashboard/js/ui/todayPlanView.js` | P | Bloco "Plano de hoje" do Início (#495): passos numerados, tempo estimado e um botão principal. |
| `dashboard/js/ui/viewState.js` | P | Estados padrão de tela (carregando, vazio, erro, sucesso) e escape de HTML para as views. |

### Dashboard PWA — telas de Cursos (`dashboard/js/ui/courses/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `dashboard/js/ui/courses/courseAnalysis.js` | P | Análise de aprendizado dos Cursos. |
| `dashboard/js/ui/courses/courseCurriculum.js` | P | #533/#540: navegação por módulos de conteúdo; abre o mesmo preparo/player de sempre. |
| `dashboard/js/ui/courses/courseHome.js` | M | Início dos Cursos: continuar, trilha por nível e o resumo de hoje (semana + revisão). Aulas ficam na página do nível; tempo/histórico em Análise e Meus cursos. |
| `dashboard/js/ui/courses/courseHomeStrip.js` | P | faixa "Curso" do Início (Issue #492). |
| `dashboard/js/ui/courses/courseLeaderboard.js` | P | Ranking dos Cursos por tempo ativo de estudo (UTC). |
| `dashboard/js/ui/courses/courseLevel.js` | P | Página de um nível: cartão de progresso, avisos de conquista e módulos em cartões (#546). |
| `dashboard/js/ui/courses/courseLevelProgress.js` | P | Evolução por nível distingue conquistas, material atual e dispensa pelo ponto de partida. |
| `dashboard/js/ui/courses/courseNotebooks.js` | M | Cadernos: revisão espaçada, erros, vocabulário e notas. Tudo gratuito. |
| `dashboard/js/ui/courses/courseStore.js` | M | Loja, Meus cursos e página do curso (capítulos). |
| `dashboard/js/ui/courses/courseUi.js` | M | peças compartilhadas pelas seções de Cursos. |

### Dashboard PWA — console administrativo (`dashboard/js/ui/admin/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `dashboard/js/ui/admin/adminAudit.js` | P | Aba "Auditoria": trilha append-only de toda ação administrativa de escrita. |
| `dashboard/js/ui/admin/adminBackups.js` | P | Backups restaurá­veis (7 dias) criados antes de resets. Usado pela aba Backups e pelo detalhe do usuário. |
| `dashboard/js/ui/admin/adminDanger.js` | P | Aba "Zona de perigo": reset global por escopo. Sem backup; exige PIN recente e frase validada no servidor. |
| `dashboard/js/ui/admin/adminOverview.js` | P | Aba "Visão geral": saúde do sistema em uma tela — crescimento, atividade, erros, IA e pendências. |
| `dashboard/js/ui/admin/adminReports.js` | P | Aba "Relatos": triagem dos relatos de usuários (novo → em análise → resolvido/descartado) com nota interna. |
| `dashboard/js/ui/admin/adminResetDialog.js` | P | Reset granular de dados de um usuário: escolher escopos -> dry-run (contagens) -> confirmar digitando o e-mail. |
| `dashboard/js/ui/admin/adminSecurity.js` | M | Aba "Segurança": checagens ao vivo do banco, relatórios de acesso e a lista do que só pode ser ligado nos painéis da Vercel/Supabase (o app não consegue configurar fir… |
| `dashboard/js/ui/admin/adminShared.js` | M | Utilitários compartilhados do console administrativo (#408): formatação, diálogos acessíveis, estados assíncronos e metadados de escopos/ações. Sem acesso a dados: que… |
| `dashboard/js/ui/admin/adminSystem.js` | M | Aba "Sistema": aviso global, erros do cliente, uso de IA e equipe administrativa. |
| `dashboard/js/ui/admin/adminUserDetail.js` | M | Diálogo de gestão de um usuário: fatos, volumes por tabela, backups, trilha e ações (conforme o papel). |
| `dashboard/js/ui/admin/adminUsers.js` | P | Aba "Usuários": busca no servidor, filtros e paginação; a gestão individual abre no diálogo de detalhe. |

### Dashboard PWA — casca, estilos e service worker

| Arquivo | Porte | Para que serve |
|---|---|---|
| `dashboard/css/admin.css` | P | Console administrativo (#408). Carregado sob demanda por dashboard/js/ui/admin/adminShared.js. |
| `dashboard/css/course-player.css` | G | LinguaFlow — Player de Prática Palavra por Palavra (Fullscreen / Modo Foco) Arquivo: dashboard/css/course-player.css Diretriz: Foco imersivo total, latência zero, feed… |
| `dashboard/css/course-system.css` | G | LinguaFlow — Subsistema de Cursos Autônomo & Design System Arquivo: dashboard/css/course-system.css Diretriz: "Menos é mais", visual editorial premium, tipografia limp… |
| `dashboard/css/editorial-home.css` | P | #570 — Navegação e plano. Reutiliza os tokens do tema editorial. |
| `dashboard/css/editorial-sections.css` | M | LinguaFlow #570 — estilos de apresentação, sem dependência de rotas ou dados. |
| `dashboard/css/editorial-study.css` | P | O verso preserva a área reservada ao painel de avaliação e sua rolagem. |
| `dashboard/css/editorial.css` | M | Issue #114 — shared editorial direction. Scoped specificity intentionally wins over legacy view-injected styles; data and scheduling stay untouched. |
| `dashboard/css/globals.css` | GG ⚠ | Estilos globais do dashboard: tokens de cor e tipografia, navegação, movimento de rotas e componentes compartilhados. |
| `dashboard/dashboard.html` | P | Casca da PWA: manifest, fontes, estilos globais e o módulo do app (js/core/app.js). |
| `dashboard/manifest.webmanifest` | P | Manifest da PWA do dashboard (nome, ícones, cores, escopo). |
| `dashboard/sw.js` | M | Service Worker do Web App (Vercel) — estudo offline Estratégias: app shell pré-cacheado; network-first para código; navegação network-first com fallback pro shell; Sup… |

### Código compartilhado (`utils/`) — usado pela extensão e pelo dashboard

| Arquivo | Porte | Para que serve |
|---|---|---|
| `utils/ai-stream.js` | M | streaming de IA entre service worker e content scripts. |
| `utils/caption-casing.js` | M | Normalização inteligente de caixa e maiúsculas/minúsculas em legendas. |
| `utils/caption-grouping.js` | P | Agrupa eventos de legenda em frases do tamanho da tela e casa traduções por tempo, sem alterar palavras nem horários. |
| `utils/cefr-wordlist.json` | P | Nível CEFR (A1…C2) de cada palavra em inglês; base do perfil lexical e da dificuldade dos textos. |
| `utils/context-chunks.js` | P | Estrutura compartilhada para manter o trecho original e a unidade aprendida no mesmo card sem misturar isso com exemplos genéricos de IA. |
| `utils/db.js` | M | Banco único do LinguaFlow (Cloud-Only) Integração 100% direta com Supabase via REST API (sem IndexedDB local) |
| `utils/dom-events.js` | P | Utilitários de eventos DOM e proteção contra conflito de teclado |
| `utils/exclusive-playback.js` | P | Coordena recursos de áudio assíncronos. Uma geração antiga nunca pode recuperar o controle depois que uma reprodução mais nova começou. |
| `utils/expression-detector.js` | M | Detecção única de expressões na fala (legenda, roteiro, aba Palavras e popup), com posições no texto. Tipos: - phrasal: phrasal verb idiomático, inclusive separado ("t… |
| `utils/expressions-db.js` | M | Banco de dados massivo de phrasal verbs e expressões (baseado em análise competitiva) |
| `utils/frequency-en.json` | P | Posição de frequência de cada palavra em inglês (1 = mais comum). |
| `utils/html.js` | P | Escape de HTML para qualquer texto de fora (legendas, IA, web) antes de entrar no DOM. |
| `utils/install-methods.js` | P | Instala em uma classe os métodos que moram em módulos por assunto (motor de legendas, popup de palavra etc.). |
| `utils/intake-guard.js` | P | Freio de entrada (#495): com muitas revisões vencidas, a palavra nova espera em vez de virar mais dívida. |
| `utils/ipa-validator.js` | P | Validação estrita de IPA (International Phonetic Alphabet) Elimina terminantemente pronúncia abrasileirada, respellings em português e aproximações ortográficas. |
| `utils/lemma.js` | P | lematizador leve de regras para inglês. |
| `utils/lexical-profile.js` | M | Motor de auditoria lexical e densidade de novidade (i+1). |
| `utils/local-day.js` | P | Datas de atividade são dias de calendário do aluno, não do servidor UTC. |
| `utils/observability.js` | P | Observabilidade neutra de fornecedor: eventos, erros e spans com redação de dados sensíveis, emitidos como evento do navegador. |
| `utils/offline-dict.js` | P | Cache do dicionário em IndexedDB para consultas repetidas e uso offline. |
| `utils/phrasal-verbs.js` | P | Base de phrasal verbs (significado e exemplo) usada para marcar e explicar expressões. |
| `utils/schema.js` | P | utils/schema.js Utilitários defensivos para sanitização e validação de schemas em bordas: - Respostas de LLMs (JSON truncado, markdown fences, chaves ausentes) |
| `utils/site-boundary.js` | P | Fronteira de sites: identifica o site oficial do LinguaFlow para a extensão não agir nele. |
| `utils/slangs-db.js` | P | Base de gírias e formas coloquiais, com regras que dependem do contexto da frase. |
| `utils/speech-cadence.js` | M | Análise de cadência e fenômenos de fala conectada (Connected Speech). |
| `utils/story-variety.js` | M | variedade obrigatória na geração de histórias. |
| `utils/translation-quality.js` | P | Detecta tradução ruim (vazamento da frase original) para não mostrar nem salvar. |
| `utils/translator.js` | M | Tradutor: cache em memória/local/banco, provedores externos, proxy via extensão e controle de qualidade. |
| `utils/tts.js` | M | Voz do LinguaFlow na extensão: áudio do dicionário, voz neural, Google Tradutor e voz do navegador, nessa ordem. |
| `utils/video-utils.js` | P | LinguaFlow Video Utilities Shared logic for timestamp generation and time formatting |
| `utils/weak-card.js` | P | Fonte única de "palavra fraca" (#338), usada pelo site e pela extensão: Home, sessão de reforço, fila de estudo, modo de recuperação e reencontro nas histórias. O leec… |
| `utils/word-senses.js` | P | Traduções de uma palavra agrupadas por classe gramatical (verbo, substantivo…), a partir do dicionário que o Google devolve junto com a tradução (dt=bd). Mesma fonte d… |

### Camada de dados por domínio (`utils/db/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `utils/db/account.js` | P | Conta e engajamento: estatísticas do usuário, ranking, push, e-mail, cache de tradução e conquistas. |
| `utils/db/admin.js` | M | Painel de administração: papéis, PIN, usuários, backups, auditoria, avisos do sistema e denúncias. |
| `utils/db/cards.js` | M | Cards: fila de estudo, devidos de hoje, enterrar, suspender, restaurar e resetar. |
| `utils/db/course-trail-order.js` | P | Ordem única de estudo das aulas de um curso: a da trilha (nível, depois curriculum_order), nunca o número de capítulo antigo. Cursos mistos (ex.: 1000 palavras, A1 a B… |
| `utils/db/courses-repo.js` | M | Repositório do domínio de Cursos (escuta + digitação) Conteúdo vem das tabelas course_*; progresso, erros, revisões e sessões só mudam por RPC. Leituras lançam erro pa… |
| `utils/db/gamification-repo.js` | P | Repositório especializado em Gamificação, Ligas, Telemetria e Web Push Submódulo modular extraído de utils/db.js (Cloud-Only / Supabase) |
| `utils/db/learning.js` | M | Tarefas de aprendizagem e checagem de fluência: perfis adaptativos, envio, avaliação e rascunho. |
| `utils/db/reader-stories-repo.js` | M | Repositório especializado em Histórias e Web Reader Submódulo modular extraído de utils/db.js (Cloud-Only / Supabase) |
| `utils/db/shared.js` | P | Constantes e funções puras compartilhadas pelo banco (db.js) e pelos seus módulos por assunto. |
| `utils/db/srs-constants.js` | P | Parâmetros do agendamento: chaves de SRS por categoria e os pesos default do FSRS-4.5. |
| `utils/db/srs.js` | M | Agendamento: configurações de SRS, perfis por categoria, FSRS-4.5, previsão e registro/desfazer de revisão. |
| `utils/db/stats-repo.js` | P | Estatísticas de todo o sistema (página Progresso). |
| `utils/db/study.js` | M | Estatísticas e tempo de estudo: histórico, streak, sessões, estudo manual, fila de listening e resumo do painel. |
| `utils/db/words.js` | G | Palavras, frases, histórias, textos do leitor, palavras conhecidas/ignoradas, tags e léxico canônico. |

### Backend — Edge Functions (`supabase/functions/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `supabase/config.toml` | P | Configuração do Supabase: autenticação, pool de conexões e `verify_jwt` das Edge Functions. |
| `supabase/functions/deepseek-chat/anthropic.ts` | P | Adaptador Anthropic (Claude) para a Edge Function de IA do LinguaFlow. |
| `supabase/functions/deepseek-chat/index.ts` | M | deepseek-chat — proxy seguro de IA do LinguaFlow (Fase 2) Chave DeepSeek vive APENAS em Supabase Secrets (DEEPSEEK_API_KEY). |
| `supabase/functions/email-reengagement/index.ts` | P | email-reengagement — chamado exclusivamente pelo pg_cron (Onda 3.4). |
| `supabase/functions/fluency-assessment/index.ts` | M | Edge Function da Checagem de Fluência: avalia a resposta com IA segundo a rubrica e grava o resultado por RPC do servidor. |
| `supabase/functions/push-reminder/index.ts` | P | push-reminder — chamado exclusivamente pelo pg_cron. |
| `supabase/functions/tts/edge_tts.ts` | M | Síntese de voz neural da Microsoft (Edge TTS) via WebSocket. |
| `supabase/functions/tts/index.ts` | M | tts — proxy autenticado de áudio (Google Translate TTS) O navegador não consegue fazer fetch() do translate_tts (CORS); este proxy busca o MP3 no servidor e devolve co… |
| `supabase/functions/url-import/index.ts` | M | url-import — proxy seguro de importação de URL pro Leitor (Onda 3.1) Por que existir: o navegador não consegue fazer fetch cross-origin de qualquer site (CORS) — o ser… |

### Conteúdo editorial dos cursos (`supabase/content/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `supabase/content/courses.mjs` | M | Conteúdo original dos cursos (fonte da migration de seed gerada por scripts/generate-course-seed.mjs). Cada frase: texto, tradução pt-BR natural, nota de uso e grupos … |
| `supabase/content/curriculum-current.mjs` | P | Currículo efetivo após aceite do áudio pelo dono em 2026-10-07 (#503/#505); preserva o snapshot publicado #528. |
| `supabase/content/curriculum-pedagogy.mjs` | M | #533: organização pedagógica versionada. Aulas históricas/níveis são preservados. |
| `supabase/content/curriculum-sequence.mjs` | P | #535: decisões editoriais explícitas. Capítulos antigos e progresso mantêm seus IDs. |
| `supabase/content/curriculum.mjs` | GG ⚠ | Decisões editoriais por aula (#528), após auditoria do conteúdo efetivo em 2026-10-06. |
| `supabase/content/images.mjs` | M | Imagens das palavras dos cursos de vocabulário (#443). Fonte única: este mapa gera a migration de imagens (scripts/generate-course-images.mjs). |
| `supabase/content/lexicon.mjs` | M | Léxico dos cursos: palavra → [classe, IPA (inglês americano, forma de citação), glosa pt-BR no sentido usado nas frases]. |

### Reversões operacionais (`supabase/rollback/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `supabase/rollback/audit_hardening_574.sql` | P | Rollback para 20261226200000_audit_hardening_574.sql Preserva dados existentes e restaura assinaturas/comportamento anteriores se necessário. |
| `supabase/rollback/audit_hardening_578.sql` | P | Rollback para 20261227120000_audit_hardening_578.sql |
| `supabase/rollback/course_audio_acceptance_503.sql` | P | Reverte somente a inclusão aprovada do áudio #503/#505; mantém aulas, níveis e progresso. |
| `supabase/rollback/course_curriculum_528.sql` | P | Reversão operacional #528: executar numa transação; preserva colunas, conteúdo e histórico. |
| `supabase/rollback/course_example_annotations_551.sql` | P | Rollback #551: remove só a coluna derivada; textos, anotações e progresso não são tocados. |
| `supabase/rollback/course_level_history_537.sql` | P | #537: desativa captura e restaura leitura #535; preserva conquistas e progresso. |
| `supabase/rollback/course_pedagogy_533.sql` | M | #533: executar numa transação. Preserva unidades e todo histórico; novas aulas ficam despublicadas. |
| `supabase/rollback/course_review_method_531.sql` | M | Reversão #531: preserva sessões, resultados e vencimentos existentes. |
| `supabase/rollback/course_sequence_535.sql` | G | #535: executar numa transação. Preserva unidades e histórico, despublica adições. |

### Automação (`scripts/` e `.github/workflows/`)

| Arquivo | Porte | Para que serve |
|---|---|---|
| `.github/workflows/codeql.yml` | P | CodeQL |
| `.github/workflows/production-rls.yml` | P | Production RLS Monitor |
| `.github/workflows/release.yml` | M | Build and Release |
| `.github/workflows/supabase-keep-alive.yml` | P | Supabase Keep Alive |
| `scripts/audit-course-coverage.mjs` | P | #548: matriz de cobertura de tópicos por nível. Para cada tópico esperado em um nível do CEFR (lista editorial abaixo), diz se há aula dedicada e quantas frases o usam… |
| `scripts/audit-course-notes.mjs` | P | #544: auditoria de qualidade das notas de explicação. Mede o que é mensurável sem julgamento humano: notas ausentes, curtas, repetidas em muitas frases e sem nenhuma p… |
| `scripts/audit-course-sequence.mjs` | M | #544: auditoria de sequência. Para cada frase da base A1–B2, detecta estruturas gramaticais que a trilha só ensina numa aula posterior. É uma heurística por expressões… |
| `scripts/content-check.mjs` | P | Verificador editorial dos cursos (Issue #428): valida TODOS os lotes de conteúdo sem escrever nada e confere se o SQL gerado ainda é igual ao que foi publicado em supa… |
| `scripts/content-review-sample.mjs` | P | Amostra para revisão humana do conteúdo dos cursos (Issue #435). |
| `scripts/course-content-snapshot.mjs` | P | Conteúdo efetivo para auditoria curricular: replay editorial cronológico, com offsets e retiradas. |
| `scripts/generate-course-curriculum.mjs` | P | Gera metadados curriculares append-only e a auditoria integral por aula (#528), sem alterar conteúdo/progresso. |
| `scripts/generate-course-images.mjs` | P | Gera a migration de imagens das palavras a partir de supabase/content/images.mjs (#443). |
| `scripts/generate-course-pedagogy.mjs` | P | #533: gera conteúdo e metadados novos; nunca reescreve migrations históricas. |
| `scripts/generate-course-seed.mjs` | M | Gera migrations de conteúdo dos cursos a partir de supabase/content/. |
| `scripts/generate-course-sequence.mjs` | P | #535: novas migrations, jamais reescrever o conteúdo publicado em #533. |
| `scripts/generate-project-map.mjs` | M | Gera o inventário de docs/MAPA_DO_PROJETO.md a partir dos arquivos rastreados pelo git. |
| `scripts/package-extension.mjs` | M | LinguaFlow - Script de Empacotamento de Produção da Extensão Chrome Gera dist/linguaflow-extension-v<version>.zip pronto para a Chrome Web Store. |
| `scripts/replay-migrations-local.ps1` | P | Reproduz as migrations em uma pilha Supabase LOCAL e descartável. |
| `scripts/structure-chunker.mjs` | M | Propõe os grupos sintáticos (Sujeito, Verbo, Predicado, Objeto, Adjunto, Expressão) de frases de curso a partir da classe gramatical de cada palavra (LEXICON). |
| `scripts/verificar.ps1` | P | Verificação local oficial do LinguaFlow para Windows. |
| `scripts/wiring-audit.js` | M | Auditoria de FIAÇÃO do LinguaFlow — prova mecânica de desconexão. |

### Grupos resumidos

| Grupo | Quantidade | Observação |
|---|---|---|
| `supabase/migrations/` | 162 | Migrations SQL append-only, ordenadas por data no nome (`AAAAMMDDHHMMSS_assunto.sql`). Primeira: `00000000000000_baseline_schema.sql`. Última: `20261227120000_audit_hardening_578.sql`. Nunca edite uma migration já aplicada. |
| `supabase/content/batches/` | 63 | Lotes editoriais dos cursos (palavras, frases, parágrafos, histórias). Validados por `npm run content:check`. |
| `tests/*.test.mjs` | 213 | Testes unitários e de contrato (Node). Nome do arquivo = assunto testado. |
| `tests/e2e/` | 18 | Playwright: carrega a extensão num Chromium real com páginas-fixture. |
| `tests/db/` | 16 | SQL e scripts que reproduzem as migrations num Postgres efêmero e testam RPCs/RLS. |
| `tests/production/` | 1 | Verificação de isolamento entre contas no Supabase de produção (workflow agendado). |
| `docs/*.md` | 6 | Documentação viva; histórico em `docs/history/`, produto em `docs/product/`. |
| imagens e mídia | 38 | Ícones da extensão e do PWA, logo e vídeo de fixture dos testes. |

<!-- mapa:fim -->

---

## 15. Estado do projeto e limitações conhecidas

Declarado com honestidade, para quem herda o projeto:

- **Sem QA automatizada nos sites reais.** Max, Netflix, Disney+ e Prime só têm testes de contrato e fixtures; o comportamento real
  (seletores do menu de legenda da Max, tela cheia, anúncios) exige teste manual no navegador.
- **Lint só no CI.** O Biome e o Knip rodam no GitHub Actions; em alguns ambientes de desenvolvimento o binário do Biome não executa.
- **Arquivos grandes.** Os de porte `GG ⚠` no inventário concentram muita responsabilidade; a divisão segue o padrão
  "mover e reexportar" para não mudar comportamento.
- **Deploy do backend é manual.** Migrations e Edge Functions não têm pipeline no repositório.
- **Fontes externas.** O dashboard e o painel da extensão carregam fontes do Google Fonts; o dashboard pode baixar o modelo
  de voz local (Kokoro) de uma CDN sob demanda, ao ativar a voz local nas configurações.
- Histórico de estados anteriores: `docs/history/`.
