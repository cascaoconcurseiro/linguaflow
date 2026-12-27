# Changelog

## Performance, resiliência e operação — Ondas 1 a 3 (27/12/2026)
- **Edge Functions & Supabase:** `tts` (v11) e `url-import` (v10) passaram para validação local de JWT via `admin.auth.getClaims(token)` (eliminando ida extra ao GoTrue em cada requisição); `push-reminder` (v9) e `email-reengagement` (v8) enviam em lotes paralelos de 5 com resumo estruturado em log e redação de erro; `fluency-assessment` (v7) ganhou retry automático em falhas transitórias 5xx/rede do DeepSeek; `supabase/config.toml` passou a declarar todas as 6 funções explicitamente.
- **Dashboard PWA:** `fluencyCheckView.js` virou lazy-load; `homeView.js` agrupa 5 `getSetting` em 1 `getSettings([...])` e paraleliza `courses.hasPracticeSince`; `studyView.js` paraleliza `getTodayCounts()`; `readerView.js` paraleliza `loadStatusSets()`, `loadSyncedTexts()` e `getCurrentUserId()`; `storiesView.js` paraleliza `readArchivedSet()`; `progressView.js` reaproveita cache ao alternar `Tempo`/`Revisões`; `sw.js` normaliza assets relativos em deep-links (`/study`); `app.js` ganhou avisos de `online`/`offline` e diagnóstico sanitizado por mensagem em `reportUnexpectedError`.
- **Extensão MV3 & CI:** `updateBadge()` no Service Worker trocado de `getStats()` (6 tabelas) para `getCardsDueCount()`; `saveWord()` faz 1 única leitura de settings/cards; `drainFirstRecalls()` não descarta entradas offline enquanto a palavra-pai aguarda sync; `notifyDashboards()` filtra apenas abas relevantes; `capture.js` removeu loop legado duplicado, trocou `innerText` por `textContent` a 60 FPS e cacheia `.ytp-caption-window-container`; `caption-display.js` evita reconstruir spans quando o original não mudou; `sidebar-panel.js` removeu polling 500ms e passou destaque para O(1); `transcript-tab.js` prioriza tradução por proximidade e indexa cues em `Map`; `scripts/package-extension.mjs` agora rastreia `export ... from`; `.github/workflows/release.yml` passou a rodar `deno check` nas Edge Functions.

## Auditoria pós-#574: segurança, concorrência e ciclo de vida (27/12/2026)
- **Dashboard PWA:** corrigido XSS armazenado e crash de `null` em `leaguesView.js`; deep-link `/study` via `DIRECT_PATH_ROUTES`, limpeza de sessão entre contas em `401` (`_clearClientSessionState`) e bootstrap pós-login (`onAuthenticated`) em `app.js`/`loginView.js`; proteção contra `undefined` em `card._chunks` e race condition em `handleUndo` (`studyView.js`); eliminado TDZ de saída antecipada em `readerView.js`; cache de navegação no `sw.js` condicionado a `res.ok`; match exato de palavra e `finally` em `storiesView.js`; reset de erro em `epub.js`; fechamento limpo de modais em `cardModals.js` e `coursePrepareModal.js`.
- **Extensão MV3:** serialização por mutex (`withWordSaveQueueLock`) na fila `lf_pending_word_saves_v1` (`service-worker.js`); correção de `dataset.word` em `_createWordSpan` (`caption-display.js`); fim do loop infinito de timers em `settings-panel.js`; restauração de opacidade nativa, limpeza de cue órfã e cancelamento correto de `rVFC`/`rAF` em `capture.js`/`subtitle-engine.js`; deduplicação de `ai_generate_sentence` em `word-popup.js`; fechamento unificado do painel lateral (`sidebar-panel.js`); acoplamento de `monitorPlayer` em navegação SPA no `youtube-hook.js`.
- **Backend, `utils/db` e Edge Functions:** validação de endpoint Web Push e timeout de 10s em `push-reminder`; bloqueio de faixas IPv6 (`::/96`, `fec0::/10`, `64:ff9b:1::/48`) e erro genérico sem vazamento de runtime em `url-import`; limite inferior inteiro de `max_tokens` em `deepseek-chat`; guarda de `_authGeneration` no refresh de token em `utils/db.js`; contador `_storiesCacheGen` contra SWR obsoleto em `reader-stories-repo.js`; invalidação de cache em `addTagsToWord` (`words.js`); retry 401 em `assessFluencySubmission` (`learning.js`); migration append-only `20261227120000_audit_hardening_578.sql` + rollback `supabase/rollback/audit_hardening_578.sql` (aguardando aplicação no Supabase junto com redeploy de `push-reminder`, `url-import` e `deepseek-chat`).

## Correções nas Edge Functions (#576)
- **IA com Claude (ainda não ativada):** o modelo padrão, que a Anthropic aposentou, passa a ser `claude-haiku-5-5`, e o pedido foi ajustado ao que ele aceita (sem `temperature`, raciocínio desligado nas respostas curtas, conversa terminando no usuário). O caminho do DeepSeek não muda.
- **CORS:** `fluency-assessment` e `url-import` deixam de aceitar qualquer endereço `*.vercel.app` e passam a usar a mesma regra de `deepseek-chat` e `tts`.
- **Erros:** a falha de rede do DeepSeek não devolve mais o texto técnico ao aluno; o detalhe fica só no log do servidor.
- **Publicação:** publicadas em produção em 26/12/2026 (`deepseek-chat` v20, `fluency-assessment` v6, `url-import` v8).

## Auditoria completa de qualidade e segurança (#574)
- **Dashboard PWA & UX:** corrigido crash fatal ao encerrar countdown de `renderWaitingScreen` em `studyView.js`; corrigido soft-lock no player de Cursos (`coursePracticeView.js`) ao alternar explicação com `prefs.explain` ativo; sincronizadas preferências de sotaque/velocidade TTS (`lf_tts_lang`/`lf_tts_speed`) entre Supabase e `localStorage`; limpeza completa no `logout()` (`viewContainers`, `#profile-admin-item`, `_adminSessionToken`, `sessionStorage` e `localStorage`); removido `skipWaiting()` forçado no `sw.js`/`app.js` para não interromper sessões; suporte a deep-link por `pathname` (`/study`) e rewrites `/courses` e `/course-practice` em `vercel.json`; corrigida tradução rápida a partir da 2ª palavra e limpeza do tooltip em `storiesView.js`; protegidos atalhos `Ctrl+R`/`Cmd+R`/`Ctrl+B` e escape HTML em `readerView.js`; corrigidos seletores de backfill/lote e validação de categoria em `libraryView.js`.
- **Extensão MV3 & Streaming:** ativado `_startSyncLoop()` e fallback DOM em Netflix, Disney+ e Prime Video (`capture.js`); incluído `linguaeflow.vercel.app` em `manifest.json` e `utils/site-boundary.js`; aplicados `translationAnticipation` e `translationDelay` no loop principal de YouTube/Max; condicionada tecla `R` e `ensureOriginalTrack()` ao estado ativo do LinguaFlow; propagado `lf_theme_changed` com `bubbles: true`; migrado backfill de IA no Service Worker para alarme MV3 (`ai-backfill`); corrigida formatação `1.00×` em `playback.js` e estados de erro/offline no `popup.js`.
- **Backend Supabase, Edge Functions & `utils/db`:** nova migration append-only `20261226200000_audit_hardening_574.sql` (com rollback em `supabase/rollback/audit_hardening_574.sql`, **aplicada em produção**, versão remota `20261227003054`) adicionando anti-overlap + teto diário (4h) e normalização de `due_date` ao dia local em `rpc_course_commit_practice`, unificação de timezone em `rpc_get_course_hub_summary`, rate-limit (60 gravações/min) em `get_or_cache_canonical_lexicon` e lock `FOR UPDATE` + advisory lock em `admin_verify_pin`; endurecidos CORS (`linguaeflow`/`linguaflow`), SSRF IPv6/IPv4 + `res.body?.cancel()` em `url-import`, timeout em `email-reengagement`, fallback Vault em `fluency-assessment`, `DEFAULT_ANTHROPIC_MODEL` em `anthropic.ts` e proteção de race 401/SWR/`JSON.parse` em `utils/db`.
- **Qualidade, Observabilidade & Dependências:** inicializada `configureObservability()` em `app.js` com buffer em memória; corrigidos `test:coverage` (agora cobre a suíte de core/utils) e `knip.json` (entry points reais); `npm audit fix` zerou as 4 vulnerabilidades de `devDependencies` (0 vulnerabilidades totais).

## [3.0.70] — Publicação do design editorial (#570)
- Sincroniza a versão do painel e do pacote da extensão após a falha de publicação de 3.0.69. A validação de entrega agora também verifica a URL do aplicativo no cache da PWA.

## [3.0.69] — Design editorial responsivo (#570)
- Hoje destaca a primeira atividade e a meta de cartões do plano. A semana mostra dias com atividade registrada. Uma história recente pode ser reaberta em Leitura.
- Leitura ganha acesso direto nas duas barras de navegação. Revisão, aulas, Cofre e demais telas recebem ajustes de hierarquia e adaptação a telas menores.
- O popup, o painel de legendas e os controles do YouTube acompanham o novo visual. O painel de configurações recebe cliques enquanto carrega as preferências.

## Refatoração dos arquivos grandes, sem mudança de comportamento (#565)
- `studyView.js` (2.709 → ~2.250 linhas), `storiesView.js` (1.557 → ~1.370) e `service-worker.js` (1.657 → ~950) perderam os blocos autocontidos, que viraram módulos de uma responsabilidade: `ui/study/` (Youglish, feedback, texto/intervalos, janelas do cartão), `ui/stories/` (formato, tradução, geração) e `background/` (`dictionary.js`, `ai-requests.js`, `word-classifier.js`). O fluxo central de cada arquivo ficou onde estava; o que dependia de dezenas de variáveis da tela (clique na palavra, histórico) foi deixado de fora de propósito.
- A checagem "estou na extensão?" estava copiada em 7 arquivos (a de Histórias divergia das demais); agora existe uma só, em `dashboard/js/core/env.js`.
- Novo teste `import-exports-resolve`: todo nome importado de um módulo local precisa ser exportado por ele. Ele nasceu de um erro real da própria refatoração (uma função importada e não exportada, que derrubaria a tela de Histórias e que lint, knip e testes de texto não perceberam), provado reintroduzindo o erro.
- Testes que liam o texto desses arquivos passam a usar ajudantes que reúnem os módulos (`tests/helpers/*-source.mjs`); nenhuma asserção foi removida ou enfraquecida.

## [3.0.68] - 2026-11-19 — Privacidade das frases e retenção de cópias (#559, parte 3)
- **Privacidade (decisão de produto):** o cache compartilhado de palavras continua economizando IA, mas cada aluno agora só recebe a frase de contexto que ele mesmo está estudando, por correspondência exata. Antes, qualquer aluno logado via até 20 frases enviadas por outros alunos (vídeo, Leitor, histórias), inclusive trechos de textos pessoais. Tradução e pronúncia da palavra seguem compartilhadas. Migration `20261119170000_canonical_lexicon_private_contexts.sql` (**aplicada em produção**): a tabela deixa de ser lida diretamente e o acesso passa por `get_canonical_lexicon` e `get_or_cache_canonical_lexicon`, que exigem login e filtram pela frase. Teste de comportamento com dois alunos em `tests/sql/canonical-lexicon-privacy.sql`.
- **Compatibilidade:** versões antigas da extensão (3.0.67 ou anterior) leem o léxico direto da tabela; a leitura passa a falhar e elas seguem pela IA, perdendo só a economia de cache até atualizar para a 3.0.68.
- **Retenção (LGPD):** o schema `backup_20261006` (cópia avulsa de 3 contas, 44 dias, criada à mão e sem nenhuma referência no código ou no banco) foi removido, depois de conferir que nada dependia dele e que nenhum dado atual se perdeu. A única conta que tinha dados só ali foi resetada de propósito pelo admin, que gerou a própria cópia de 7 dias (já vencida). Migration `20261119160000_admin_backup_retention.sql` (**aplicada em produção**), com registro no log de auditoria. Além disso, a limpeza das cópias vencidas do console admin (`admin_backups`, que guardam o snapshot completo do aluno) agora roda todo dia às 04:27 UTC; antes só rodava durante um novo reset com backup, e a cópia vencida ficava no banco indefinidamente.

## Segurança do banco e das dependências — 2026-11-19 (#559, parte 2)
- **Privacidade:** o léxico canônico compartilhado (`canonical_lexicon`) podia ser lido sem login com a chave pública do app, inclusive as frases de contexto enviadas pelos usuários (42 entradas). A leitura passa a exigir usuário logado (migration `20261119150000_canonical_lexicon_authenticated_only.sql`, **aplicada em produção**; o acesso anônimo agora recebe 401). O app sempre leu o léxico com sessão, então nada muda para quem usa.
- Banco: a sequência `admin_audit_log_id_seq` e os privilégios padrão de sequências deixam de incluir o `anon` (migration `20261119140000_anon_least_privilege_sequences.sql`, **aplicada em produção**). Com isso o `anon` não aparece mais em nenhum privilégio padrão do schema `public`.
- Dependências de desenvolvimento: `npm audit` sai de 10 vulnerabilidades (2 altas) para 0. `qs`, `zod`, `follow-redirects` e `fast-uri` foram atualizados; `minimatch` 11.0.9 e `glob` 14.0.6 entram via `overrides`, porque o Stryker e o c8 ainda fixam versões vulneráveis (motivo da falha do Dependabot). c8, Stryker (dry run), knip e o servidor dos testes de navegador validados com as novas versões. Nada disso é enviado aos usuários.

## [3.0.67] - 2026-11-19 — Auditoria de qualidade (#559)
- Celular: Cofre e Configurações deixam de ficar mais largos que a tela (eram cortados à direita; o botão "Ações" de cada frase do Cofre ficava inalcançável). Os campos de "Limites Diários" quebram linha em telas estreitas.
- Player: a tecla C passa a funcionar assim que o botão LF aparece. Antes, os atalhos esperavam o carregamento do popup de palavras, e nessa janela a tecla não fazia nada (o teste de navegador falhava 3 em 10 na `main`; agora passa 20 em 20).
- Acessibilidade: campos URL, Título e Texto do Leitor ganham nome acessível; "Seu Cofre" passa a ser o `h1` da página.
- Supabase: migration `20261119120000_anon_least_privilege_courses.sql` remove do papel `anon` os grants de escrita herdados nas tabelas do curso, `canonical_lexicon` e `keep_alive`, e corrige os privilégios padrão que abriam tabelas e funções novas ao `anon`. O RLS já bloqueava a escrita; esta é a segunda camada. **Aplicada em produção em 2026-11-19** e conferida (anon só com SELECT em catálogo, lições, unidades, léxico e keep-alive).
- Código: removidos o onboarding em 3 passos (inalcançável desde a #498), métricas de missão calculadas e nunca usadas, um wrapper morto no service worker e cerca de 60 imports e variáveis sem uso. O teste `onboarding-p1-c` passou a verificar o contrato atual. O validador de IPA escreve os diacríticos combinantes como `\uXXXX`.
- Qualidade: o gate `npm run lint:biome` passa a cobrir todo o app (extensão, dashboard, popup, Edge Functions, conteúdo e testes: 506 arquivos, antes 104), com regras de imports sem uso, `parseInt` sem base, chaves duplicadas e regex suspeitas.

## [3.0.66] - 2026-10-14
- Ponte YouTube/Max: uma falha de carregamento do script libera o estado da tentativa e permite até três tentativas por navegação, separadas por pelo menos um segundo. Falhas tardias de outra navegação não sobrescrevem o nonce atual; após o limite há um erro estruturado único, sem dados pessoais.
- Configurações: DM Sans, Libre Caslon Text e OpenDyslexic passam a vir do pacote local, com licenças incluídas, eliminando as folhas de estilo de CDNs no painel. A opção OpenDyslexic também carrega a fonte no Shadow DOM das legendas.
- Issue #555. Sem mudança de banco, progresso ou permissões de origem. Testes locais e QA instalado são registrados separadamente na entrega.
- Ferramentas de desenvolvimento: `smol-toml` atualizado para 1.9.1, corrigindo a vulnerabilidade de complexidade quadrática do parser; auditor de fiação ignora checkouts de outras sessões em `.claude` sem ocultar módulos órfãos do produto.

## Correção de inicialização das legendas (#553)
- YouTube: corrige o caso observado ao vivo em que a faixa foi capturada, mas a legenda ficou dentro do preview oculto (`0 × 0`) após navegação. O host passa a acompanhar o player principal, mesmo vindo de outro container, sem precisar recarregar o vídeo.
- YouTube: a recuperação pelo player também cobre falha de rede, HTTP e resposta inválida; uma faixa traduzida ou de outro idioma não impede a obtenção da original. Sem repetir a requisição direta que falhou.
- Max/HBO: faixas capturadas antes de o motor estar pronto podem ser reenviadas, com cache limitado em memória e isolamento por página. Validação real da versão corrigida ainda pendente.

## Palavra por palavra em toda frase do Mostrar resposta (#551)
- Toda frase mostra a lista "Palavra por palavra" (IPA, classe e tradução de cada palavra, na ordem da frase), com ou sem estrutura sintática, inclusive parágrafos e histórias. Palavra sem anotação aparece mesmo assim, sem tradução.
- Na etapa do exemplo (1100 frases de palavras e formas verbais) a lista vem da nova coluna `course_units.example_annotations`, derivada do dicionário já publicado mais 150 palavras que só existiam em exemplos. Migration `20261008120000_course_example_annotations_551.sql` (aplicada em produção; rollback só remove a coluna).
- Corrige bug do #545: o agrupamento por estrutura dividia a frase pela letra "s" por perda da barra invertida na regex.

## Aulas da Loja na ordem da trilha e auditoria de nível, ordem e cobertura (#548)
- Na página do curso (Loja e Meus cursos) as aulas seguem a ordem da trilha (nível, depois `curriculum_order`) e aparecem agrupadas por nível quando o curso mistura níveis (ex.: 1000 palavras, A1 a B1). "Continuar" e a numeração acompanham essa ordem; o número antigo do capítulo fica em `source_chapter_number`. Aplicado ao carregar o catálogo (`utils/db/course-trail-order.js`).
- Auditoria de sequência ampliada para 23 estruturas (passiva, discurso indireto, relativas, would, terceira condicional, wish, causativo, might/may, past perfect, perfect contínuo), com carga de vocabulário novo e comprimento das frases por nível. Resultado: nenhuma frase fora do nível; 19 exceções documentadas (fórmulas e molduras).
- `npm run content:coverage`: matriz de 66 tópicos esperados por nível; revela 5 lacunas reais (backlog na Issue #549). Nenhuma aula foi reordenada nem frase removida; sem migration.

## Página do nível no padrão do sistema e explicação opcional após acertar (#546)
- Página do nível redesenhada com os mesmos blocos da Loja e do Início: cartão de progresso (pílula do nível, barra com %, CTA único), métricas (aulas, módulos, extras), avisos de conquista em bloco discreto, abas de conteúdo (Base, Prática extra, Opcional, Todos) no lugar do select, módulos em cartões numerados com barra de progresso e aulas com ícone de estado. Claro e escuro pelos tokens do sistema; 320 e 390 px sem rolagem lateral; alvos de toque de 44 px nas ações do cabeçalho.
- Nova opção do player e do preparo: "Explicar cada frase depois de acertar" (desligada por padrão). Ligada, o acerto não avança sozinho: abre a explicação, foca "Continuar" e só avança ao pedir (a etapa da palavra segue direto para o exemplo).
- Sem migration; nenhuma frase removida.

## Auditoria de sequência e painel de explicação da frase praticada (#544)
- Painel "Mostrar resposta": na etapa do exemplo explica a frase de exemplo e sua tradução (antes mostrava a palavra); sem grupos sintáticos mostra palavra por palavra e, sem anotações, o foco da aula (`learning_objective`). Nunca exibe "Estrutura" vazia. Modelo em `dashboard/js/core/courseBreakdown.js`.
- `npm run content:audit`: acusa estruturas usadas antes da aula que as ensina (A1–B2 base); exceções documentadas, teste de CI falha em violação nova. Relatório em `docs/product/AUDITORIA_SEQUENCIA.md`.
- Correção: ao mudar uma configuração do player, o foco ia para fora do diálogo e Esc deixava de fechá-lo; o foco agora é restaurado no controle alterado.
- Testes: 32 E2E do player (dificuldades, acerto/erro, dica, revelar, pular, voltar, pausa, saída, configurações, palavra+exemplo, conclusão, falhas de gravação/carregamento, sessão incompleta, acessibilidade, 390 px) e 28 das demais páginas (navegação, loja, Meus cursos, detalhe, cadernos, ranking, análise, diálogo de preparo).
- `npm run content:notes`: mede notas ausentes, curtas, repetidas e sem relação com a frase. Relatório em `docs/product/AUDITORIA_NOTAS.md`. Nenhuma frase alterada ou removida; sem migration.

## Início do curso e página do nível organizados (#542)
- Início dos Cursos reduzido a: Continue seu curso, Sua trilha por nível e Hoje (semana + revisão). Métricas e recentes saem do Início; tempo e histórico seguem em Análise e Meus cursos.
- Página do nível: módulo atual aberto e marcado, módulos concluídos recolhidos, chips de tipo (Gramática, Vocabulário, Situações, Leitura e fala, Frases essenciais) e etapa; pré-requisitos só na próxima aula; um único botão primário. Tipo derivado do ID da aula (`lessonKind`), validado contra as 449 aulas.
- Sem migration, nenhuma aula ou frase removida.

## Ofensiva, fim de aula e home do curso (#540)
- O aviso de ofensiva da Home deixa de aparecer quando houve prática de curso hoje, além de revisão do Cofre (`isStreakAtRisk` em homeView.js; leitura `hasPracticeSince` sob RLS própria, sem migration).
- Fim de aula: botão primário "Próxima aula" recebe o foco quando a recomendação chega; "Terminar por hoje" é o secundário.
- Início dos Cursos mostra a próxima aula uma só vez (cartão "Continue seu curso"); o bloco duplicado em "Sua trilha" foi removido.

## Trilha e evolução por nível (#537)
- Selecionar A1–C1 na trilha abre uma página própria do nível, com módulos, aulas, progresso e próxima aula recomendada. Recarregar preserva a página; finalizar a prática retorna ao nível e continuar acompanha a sequência até o próximo nível.
- Acrescenta evolução por nível em Meus cursos e mantém os cursos individuais, o player e as revisões.
- Registra a base concluída no servidor com snapshot imutável; aulas acrescentadas não apagam a conquista nem devolvem o aluno ao nível anterior.
- Conclusões anteriores são reconhecidas sem inventar datas históricas. Níveis dispensados não são tratados como concluídos.
- Requer `20261007154111_course_level_history_537.sql` antes da interface. Rollback desativa captura e restaura recomendação anterior, preservando snapshots.

## Sequência e conclusão de aula (#535)
- Redistribui a base A1–B2 em oito blocos por nível, com objetivos, dependências de estruturas e fechamento de cada bloco.
- Acrescenta 35 aulas e 280 frases no mesmo método: 32 consolidações e perguntas wh, adjetivos -ed/-ing e question tags.
- Ao terminar, salva o progresso e recomenda a próxima aula da trilha, inclusive em outro curso; oferece finalizar por hoje e retries separados.
- 449 aulas, 247 base, 129 extras e 73 opcionais; progresso e revisão #531 preservados. C1 conserva a sequência anterior, C2 e aceite humano continuam pendentes.
- Requer as duas migrations #535; rollback despublica adições sem apagar histórico.

## Organização pedagógica e fundamentos (#533)
- 42 aulas novas (336 frases): 12 A1, 10 A2, 8 B1, 6 B2 e 6 C1.
- Aulas organizadas em módulos e em base, prática extra e opcionais por objetivo; extras não bloqueiam o avanço.
- Filtros por nível e tipo no catálogo e navegação por módulos no Início dos Cursos.
- Preserva o player, dificuldade, ditado, repetição, revisão, IDs e progresso. Requer as duas migrations #533 antes da interface.
- Currículo C2 e aceite humano de tradução/IPA/áudio continuam pendentes.

## Não publicado — revisão do curso (#531)
- O modo Fácil continua avançando na revisão, com intervalo máximo de 30 dias.
- Repetir antes do vencimento ou no mesmo dia não aumenta o estágio nem adia a próxima revisão.
- Frases com erro voltam uma vez na mesma sessão de revisão, sem duplicar pontos, meta ou resultados.


## [Não lançado]

### Adicionado
- **Curso "Fala Conectada" (B2, #523)**: 8 capítulos e 80 frases com formas reduzidas e ligação entre palavras (shoulda, gonna, whaddya, kinda, pick it up, y'all, wouldn't've). Entrega o conteúdo do item 7 do plano #505; avaliação do áudio e revisão humana continuam pendentes. Fica fora da trilha guiada (`is_core = false`), como o piloto de reduções. A revisão editorial adicional usa IPA nas notas de ligação, corrige a expansão de "dontcha" e traduções literais, preservando a migration original.
- **Parágrafos 5–8 e Vocabulário por Temas no B2 (#521)**: o curso Parágrafos passa de 4 para 8 parágrafos por texto (+40) e nasce o curso Vocabulário por Temas, com 6 capítulos de 20 palavras (meio ambiente, tecnologia, economia, saúde, mídia, relacionamentos). Tradução e IPA ainda sem revisão humana; Fala Conectada segue pendente do áudio do piloto #503.
- **Plano do B2 e primeiro C1 (#519)**: cinco cursos novos no B2 (Colocações Naturais, Reuniões e Negociação, Argumentar e Debater, Phrasal Verbs Avançados e Entrelinhas: Ironia e Subentendidos, 340 frases) e o primeiro curso do C1 (Registro e Precisão, 80 frases). A trilha guiada passa a reconhecer o nível C1. Tradução e IPA ainda sem revisão humana; fala conectada e vocabulário temático ficam para depois (dependem do áudio do piloto #503 e de um gerador de palavras).
- **Curso "Gramática B2 em Uso" (B2, #517)**: 8 capítulos e 80 frases sobre wish/if only, condicionais mistos, causativo (have/get), orações relativas, gerúndio × infinitivo, ênfase, inversão e futuro perfeito/contínuo. É a primeira trilha de Gramática do B2 e não repete o B1 (Tempos Verbais). Quarta fatia do plano #505; tradução e IPA ainda sem revisão humana.
- **Expressões Idiomáticas do B2 ganha 4 capítulos (#505)**: de 6 para 10 capítulos e de 60 para 100 frases. Novos: idioms de relacionamentos (hit it off, tie the knot, see eye to eye), de problemas e soluções (hit a snag, back to square one, sleep on it), de opinião e discordância (I couldn't agree more, I beg to differ, on the fence) e de esforço e ritmo (swamped, running on empty, go the extra mile). Cada frase traz o registro e o sentido literal × o real. Os capítulos 1 a 6 não mudam.
- **Curso piloto "Inglês Falado: Reduções" (A2, #503)**: um capítulo com 10 frases de reduções que as séries usam e o capítulo "Reduções da fala" do curso A1 ainda não cobria: c'mon, gotcha, shoulda, coulda, outta, whaddya, tryna, ain't, lotta e "you gonna…?". Cada frase tem a forma completa, o registro e a armadilha. Fica fora da trilha guiada (não muda seu "continuar"). É um piloto: a continuação depende de você escutar o áudio e dizer se a voz soa certa.

### Alterado
- **Áudio aprovado e inclusão na trilha (#503/#505)**: aceite humano em 2026-10-07 para Fala Conectada e o piloto de reduções. Nove aulas passam à sequência guiada, mantendo os níveis A2/B1/B2 e os pré-requisitos da auditoria #528. A1 conserva 28 aulas. A migration `20261007090000_course_audio_acceptance.sql` altera somente flags de inclusão; revisão humana de tradução/IPA continua pendente.
- **Cursos: nível e sequência por aula (#528)**: auditoria dos 30 cursos, 372 aulas e 4.088 itens. Gírias saem do A1; aulas com múltiplos tempos, interpretação implícita e inversão são reclassificadas. Cursos mistos mostram faixa e capítulos com nível/pré-requisitos; a trilha usa ordem curricular, sem priorizar categorias. A conclusão do material exige todas as aulas centrais, não 80%. Preserva IDs e progresso. "1000 Palavras" passa a "Vocabulário Essencial por Temas" (880 itens reais); "Gramática B2" passa a "Gramática Intermediária e Avançada". Os dois cursos aguardando aceite do áudio continuam complementares. Requer a migration `20261006230000_course_curriculum.sql` antes da interface; critérios e limites em `docs/product/CURRICULO_CEFR.md`.
- **Cursos: iniciante começa por Fundamentos, não pelas gírias (#514)**: o botão "Comece seu primeiro curso" usava o primeiro curso por `order_index` do banco (as gírias) e agora segue a trilha (Primeiras Frases no A1). A ordem do A1 Fundamentos passou a ser Primeiras Frases, Números/Horas/Datas, Verbos Essenciais e 1000 Palavras, para o capítulo mais longo ficar por último.
- **Revisão dos cursos: erro não zera mais o progresso e há uma meta diária (#501)**: errar, usar dica ou revelar a resposta continua trazendo a frase de volta no dia seguinte, mas ela só volta metade do caminho na escada (antes voltava ao começo). O Início, o plano de hoje, o selo da aba e a aba Revisão passam a mostrar a meta de hoje (20 frases, no seu fuso) e o resto como "na fila". A meta nunca bloqueia: depois dela dá para "Revisar mais 10 (opcional)". A aba Revisão avisa quando há frases esperando há mais de 7 dias. Pede a migration `20261005200000_course_review_debt.sql`; sem ela a interface se comporta como antes.

### Removido
- **Teste de nível (#498)**: saem o botão "Estimar meu nível (~4 min)" das Configurações, o "Prefiro estimar com um teste curto" do onboarding, a prova de 3 fases e a correção de redação por IA que só ela usava. O aluno escolhe o nível estimado (A1 a C2) nas Configurações, como antes, e isso continua definindo o ponto de partida do curso. Quem já fez o teste mantém o nível gravado. Check de comunicação e destaque colorido de palavras na legenda não mudam.

### Adicionado
- **Plano de hoje no Início (#495)**: curso e cards viram uma fila só. O Início lista, em ordem, as revisões de cards, as revisões vencidas do curso e a próxima lição, com o tempo estimado ("cerca de N min", heurística, não medição) e um botão principal. Sem nada vencido, mostra "Acabou por hoje". A sessão de cards continua limitada a 35 revisões por dia. Reversão sem deploy: Configurações → desmarcar "Plano de hoje no Início" (o bloco antigo volta).
- **Freio de entrada de palavras (#495)**: com mais de 40 revisões vencidas (ajustável em Configurações → "Freio de entrada"), a palavra salva entra em espera em vez de virar mais dívida. Ela volta sozinha, até 5 por dia, quando a fila cai para a metade do limite; nada se perde. Colocar 0 desliga o freio e devolve tudo o que estava esperando. Migration nova (`20261005100000`) só amplia a lista de eventos de uso.
- **Faixa de Curso no Início**: o Início agora mostra seu curso em andamento (capítulo, progresso, revisões vencidas e erros abertos) com o botão Continuar, ao lado da fila de vídeos. Sem curso, convida a começar o primeiro; com tudo concluído, leva a Meus cursos. O atalho de histórias virou uma linha compacta (#492).
- **Legenda acompanha o tamanho do player**: ao reduzir a janela ou usar o mini player, a legenda encolhe junto (até 55%) para não cobrir o vídeo; em player grande ela continua no tamanho que você escolheu nas configurações (#486).
- **Controles ligados ficam amarelos**: loop, shadowing e painel de legendas ligados agora aparecem em amarelo, como a velocidade alterada, no YouTube e nos demais players. O botão de recolher ganhou ícone próprio (barra + seta), diferente do ‹ › de legenda anterior/próxima (#486).
- **Legenda inteligente (opcional)**: três opções novas em Configurações, todas desativadas por padrão, então nada muda até você ligar. "Esconder tradução do que você já sabe" deixa só o original nas falas em que você conhece todas as palavras; "Pausar só onde há palavra nova" faz a pausa automática pular essas falas; "Avisar palavra consultada várias vezes" mostra no card, na 3ª consulta sem salvar, uma sugestão de salvar para revisar (a contagem fica só neste dispositivo). Ligar cada opção entra no funil de uso (#488).
- **Recolher os controles do player**: um botãozinho de seta, logo abaixo (ou ao lado, no YouTube) do LF, esconde ‹ ↻ › ◐ 1× ▤ ⚙ e deixa só o liga/desliga, para os controles não cobrirem o vídeo. Vale em Max, Netflix, Disney+, Prime Video e YouTube, e a escolha fica guardada. Recolher não desliga as legendas (#462).
- **Modo shadowing no player (YouTube)**: tecla `M` ou o botão ◐ do dock troca a legenda por três linhas, com a fala anterior apagada, a atual em destaque e a próxima em meio-tom, mais uma barra fina com o progresso da fala. A tradução fica escondida (o botão de traduzir continua valendo). Desligado por padrão; a escolha fica guardada neste dispositivo (#456).
- **Velocidade pelo teclado**: `[` fala mais devagar e `]` mais rápido, em passos de 0,05× (de 0,5× a 1,5×), com aviso na tela (#454).
- **Palavra e depois a frase, nos cursos de vocabulário**: depois de acertar a palavra, você digita a frase de exemplo com ela (com áudio e tradução como pista), em vez de só vê-la por um instante. Erros na frase não rebaixam a palavra na revisão.
- **Imagem nas palavras do curso de vocabulário**: 366 palavras (família, cores, números, corpo, roupas, casa, cidade, comida, bebidas, transporte, clima, animais, emoções, escola, esportes, trabalho, tecnologia, dinheiro, saúde, música, viagem e verbos de ação) aparecem com uma ilustração aberta (Noto Emoji, Apache 2.0) e o crédito. Palavras abstratas ficam sem imagem de propósito.

### Corrigido
- **Configurações: arrastar um slider não salva mais dezenas de vezes nem guarda um valor intermediário**: cada movimento mandava uma gravação ao servidor, e como elas podiam terminar fora de ordem, ao recarregar o slider podia aparecer num valor diferente do último escolhido. Agora o efeito continua ao vivo, e a gravação é agrupada e enviada em ordem ao soltar o slider, fechar o painel ou depois de 0,4 s parado (#471).
- **Segurança: a leitura em voz alta só busca o áudio do Google Tradutor**: o serviço em segundo plano recusa qualquer outra URL na mensagem de TTS. Nada muda para o usuário (#470).
- **Cursos: recarregar ou fechar a aba no meio da lição não perde mais o que você já respondeu**: o parcial só era gravado ao sair da tela ou concluir. Agora, ao recarregar ou fechar, ele fica guardado e é enviado na próxima vez que você abrir os cursos (sem duplicar) (#468).
- **Lembrete de revisão voltou a funcionar**: o alarme de 60 minutos era reiniciado toda vez que a extensão acordava em segundo plano e nunca chegava a disparar, então o selo de cards pendentes e a notificação de revisão não eram atualizados por ele. Agora o alarme é criado uma vez só. A notificação (no máximo 1 a cada 20 h) também não duplica mais quando duas verificações coincidem (#465).
- **LinguaFlow não some mais ao voltar para a página pelo botão voltar/avançar do navegador**: quando o Chrome guardava a página e a restaurava depois, a extensão ficava desligada até o F5. Também foram corrigidos listeners que ficavam para trás (painel de configurações, revisão rápida e popup de palavra) e a tecla R apertada duas vezes rápido, que abria a revisão em dobro (#466).
- **YouTube: legenda começava no lugar errado até recarregar**: quando o player demorava a aparecer, a legenda nascia presa à janela do navegador (colada na barra de controles) e nunca era levada para dentro do player, só o F5 resolvia. Agora ela entra no player assim que ele existe, mantendo sua posição salva e o liga/desliga (#463).
- **Max/HBO: LinguaFlow liga a legenda nativa sozinho**: a Max só envia as falas quando a legenda do próprio player está ligada, e o LinguaFlow só tentava ligá-la uma vez, no carregamento da página (com ele ainda desligado). Agora, ao ligar o LinguaFlow (também com o vídeo rodando, sem F5), ele liga a legenda nativa no idioma do vídeo e tenta de novo até as falas chegarem. Se você desligar o LinguaFlow no meio, ele para.
- **Shadowing também nos outros players**: o botão ◐ agora existe no dock lateral de Netflix, Max, Disney+ e Prime (antes só o YouTube tinha). Em Disney+ e Prime a próxima fala só aparece quando a trilha completa está disponível; a anterior e a atual funcionam sempre (#458).
- **Roteiro agora abre com P, não com L**: o L é do YouTube (avançar 10 s) e o LinguaFlow o engolia. Shift + P continua sendo o da playlist (#454).
- **Legenda mudava de tamanho sozinha**: o tamanho vinha da largura do player e sobrescrevia o do painel a cada resize; agora vale só o das configurações. Frases mistas (ex.: "SMELLS LIKE IT'S coming...") também são normalizadas para não ficarem com parte maior (#452).
- **Uso do reforço de palavras fracas agora é medido**: cliques em Reforçar, Ver no Cofre, Pausar e a sessão de reforço concluída entram no funil de uso (um registro por dia, sem dados pessoais). Antes esses eventos não chegavam ao banco.
- **Atalho F perdia a palavra escolhida**: quando a tradução da fala chegava depois, a legenda era redesenhada e o foco sumia; agora a palavra escolhida continua selecionada.
- **CC do YouTube ficava ligado com o LinguaFlow desligado**: o YouTube memoriza o CC que o LinguaFlow liga e o reaplicava nos vídeos seguintes. Agora, desligado, o LinguaFlow desliga o CC nativo; se você mesmo ligar o CC com um clique, ele é respeitado.
- **Atalho da lista de atalhos**: o aviso ao ligar e a lista mostram "Shift + ?" em vez de só "?".

## [3.0.65] - 2026-10-04

### Corrigido
- **O "🔥 N dias de streak mantido!" não aparece mais na tela do vídeo**: ele surgia depois de 10 minutos em qualquer vídeo (mesmo sem o LinguaFlow ligado e mesmo em vídeo que nem era em inglês), parecendo uma pontuação por assistir. A sequência de dias continua vindo só das suas revisões.
- **Popup sem o "Listening" parado**: "Listening hoje/total" dependia do contador automático de escuta, removido em #387, e ficava congelado (por isso os "5 min" nunca mudavam). Agora o popup mostra "Revisões hoje" e "Palavras salvas hoje", que são números vivos, e a dica do rodapé deixa de dizer que `O` captura frase (ele abre as configurações).
- **Novo ícone, na identidade atual**: sai o papagaio verde (identidade antiga) e entra um balão de fala azul com um "L" em serifa, na extensão, no site (PWA), na tela de login e no ícone do navegador. O PWA também troca o verde `#58cc02` pelo azul e pelo papel do site.

### Adicionado
- **"Reportar problema" na leitura da história**: motivos prontos (inglês ou tradução errados, nível que não combina, conteúdo impróprio, outro) enviam o relato pelo canal que já existe, com nível e título da história e sem o texto dela. Fecha o ciclo de qualidade das histórias geradas por IA, que ninguém revisa antes de chegarem ao aluno (#435).
- **Amostra para revisão humana do conteúdo**: `npm run content:review` gera uma planilha reproduzível (por semente) com frase, tradução, IPA e nota de cada curso, com colunas para o revisor aprovar ou corrigir (#435).
- **Frases dos cursos podem ir para o Cofre**: o botão "＋ Enviar ao Cofre" (na resposta da prática e no caderno de vocabulário) coloca a frase na mesma fila de revisão das palavras de vídeo. Nunca sobrescreve uma palavra que você já tem, respeita o limite do Cofre e não envia parágrafos nem histórias (#434).
- **Memória de longo prazo no Progresso**: mostra quanto você lembrou nas revisões feitas depois de 7 dias ou mais, e de 30 dias ou mais, sem ver o cartão. Só aparece o percentual com pelo menos 10 revisões; antes disso o painel explica o que falta. É a medida mais direta de que a palavra ficou na memória (#433).
- **Mais controle no player**: `Z`/`X` ajustam a sincronia da legenda em 0,1 s sem abrir as configurações; `B` marca um laço entre dois pontos (A–B); `V` liga a escuta primeiro (legenda original escondida); `F` escolhe palavras da legenda só com o teclado (setas, Enter abre o card, Esc volta); `?` abre a lista de todos os atalhos. Com o LinguaFlow desligado, nenhum deles age (#432).

### Corrigido
- **Acessibilidade das telas novas**: verificação automática (axe) apontou contraste insuficiente nos passos futuros do "Primeiros passos" e nos botões azuis dos diálogos do player, e títulos pulando um nível; tudo corrigido, 0 violações (#427, #432).
- **Nota errada em "ninety" corrigida**: dizia que a palavra "mantém o 'e' de 'nine'"; é o contrário (perde o 'e'). Achado pela amostra de revisão humana; corrigido por um lote novo, já que migrations publicadas não se editam (#435).
- **Documentação alinhada ao que o app faz**: README e arquitetura citavam modos de revisão "Speed Review" e "Reconhecimento de Áudio" que não existem; agora descrevem as 4 formas reais de revisar. O teste obsoleto de horas de estudo passa a verificar a ausência do contador automático removido em #387 (#435).
- **A tecla `Q` (pausa automática) agora salva a escolha**: ela chamava um método que não existe e a preferência se perdia ao recarregar. O painel de configurações também passa a refletir mudanças feitas por atalho, em vez de mostrar o valor antigo (#432).

## [3.0.64] - 2026-10-03

Inclui também as mudanças acumuladas desde a 3.0.59 que ainda não tinham seção própria.

### Adicionado
- **Verificador editorial dos cursos**: `npm run content:check` valida os 48 lotes de conteúdo, lista as palavras que faltam no léxico num formato pronto para completar e reprova lote alterado depois de publicado. Guia em `docs/product/EDITORIAL_CURSOS.md` (#428).
- **"Primeiros passos" na tela Hoje**: quem ainda não salvou nenhuma palavra vê o caminho em três passos (instalar a extensão, ligar o LF num vídeo, salvar a primeira palavra) em vez de um plano vazio; a leitura de histórias continua como alternativa. Também entra o documento de público e promessa (#427).
- **Funil de uso no painel do administrador**: quantos usuários abrem um player, ligam o LinguaFlow, salvam uma palavra e revisam. Registra só evento e plataforma, nunca conteúdo de vídeo (#426).
- **Teste real da extensão no navegador**: a CI passa a carregar a extensão num Chromium e verificar o início desligado, a persistência na sessão e o painel lateral (#418, #423).
- **Botão LinguaFlow também na Netflix, Disney+ e Prime Video**, com os mesmos controles do HBO Max e a mesma regra de começar desligado. O painel lateral pode ser arrastado na vertical (a posição fica salva) para não cobrir a cena (#423, #424).
- **Aviso ao ligar/desligar e dica de primeira vez**: ligar ou desligar mostra um aviso curto, e na primeira vez o botão LF ganha uma dica explicando o que ele faz e o atalho `C` (#421).
- **"Configurações do player" no popup da extensão**, para abrir os ajustes mesmo com o LinguaFlow desligado (#422).

### Alterado
- **Desligado não traduz nada**: com o LinguaFlow desligado, as falas deixam de ser traduzidas e processadas, economizando rede e custo de tradução (#420).
- **LinguaFlow começa desligado no YouTube e no HBO Max**: o botão LF abre desligado, com só ele visível (anterior, loop, próxima, velocidade, roteiro e configurações ficam escondidos) e os atalhos A/S/D/Q/L/O/Espaço voltam a ser do player; `C` liga. Se você ligar, continua ligado nos próximos vídeos até fechar o navegador. Em Configurações → Reprodução, "Ao abrir um vídeo" permite escolher: desligado e lembrar na sessão (padrão), sempre desligado, sempre ligado ou lembrar para sempre. Netflix, Disney+ e Prime seguem ligados, pois ainda não têm botão visível (#418).

### Corrigido
- **Atalhos do player funcionam de novo**: A, S, D, Q, L, O, C e Espaço eram ignorados até a revisão rápida ser aberta uma vez, porque ela escondida era tratada como aberta (#425).
- **Sessões inativas encerradas e selo de alertas**: sessões que não renovam há 30+ dias passam a ser encerradas automaticamente todo dia (e podem ser encerradas na hora em Administração → Segurança). O item Administração do menu mostra quantas pendências existem (relatos novos, painel bloqueado, muitos erros) (#416).
- **Segurança do repositório**: varredura automática de código (CodeQL), política de segurança com relato privado de vulnerabilidades e alertas de dependências ligados; a `main` agora exige o check de CI e não aceita force-push nem exclusão (#414).
- **Área administrativa fácil de achar (só para o administrador)**: o menu do perfil ganha o item "Administração" (aparece apenas para a conta administradora e abre direto o campo do PIN); o botão em Configurações deixou de ser discreto. Na aba Sistema, os erros passam a mostrar a versão do app e são marcados como "versão antiga" quando já foram substituídos (#410).
- **Nomes que não se contradizem**: o Início agora diz "Ofensiva de revisões" e "Cartões para hoje"; o Progresso diz "Dias seguidos de estudo" (qualquer atividade, inclusive vídeo); Cursos diz "frases dos cursos vencem hoje". Horários de "Estudados recentemente" aparecem no seu fuso, sem "UTC". O Progresso deixa de mostrar "▲312 vs. período anterior" quando o período anterior tem menos de 10 revisões (#395).
- **Notas e cartões difíceis mais claros**: a tela de Notas vazia mostra um exemplo e leva a Meus cursos; no Progresso, "cartões difíceis" explica que o limite vem das configurações (#402).
- **Tirar curso de Meus cursos ficou óbvio**: na aba Meus cursos o botão agora diz "Remover da lista" (antes "✓ Em Meus cursos", que parecia só um selo). O progresso continua salvo e o aviso explica como voltar pela Loja (#401).
- **Aviso de legendas duplicadas**: se o Language Reactor estiver ativo no mesmo vídeo do YouTube, o LinguaFlow avisa uma vez que as duas legendas podem se sobrepor. A legenda nativa do YouTube já fica escondida enquanto a do LinguaFlow está ativa (#400).
- **Cursos lembra a seção no endereço**: Início, Meus cursos, Loja, Revisão, Erros, Análise etc. agora ficam no endereço (`#courses/review`, `#courses/course/<id>`). Recarregar a página e os botões voltar/avançar do navegador mantêm onde você estava (#393).
- **"Continue seu curso" não recomeça mais cursos concluídos**: ao terminar todos os capítulos, o Início mostrava o capítulo 1 a 100% com "Continuar". Agora ele leva ao curso em andamento mais recente ou, se não houver, à próxima aula da trilha ou à loja; na página do curso concluído o botão vira "Revisar do início" (#391). A lista "Frases em revisão" também avisa quando mostra só as 100 primeiras.

### Adicionado
- **Central de segurança e relatos de usuários**: Configurações ganha "Ajuda e relatos" (bug, sugestão, abuso ou falha de segurança; limite de 5 por dia, com acompanhamento do status e da resposta). No painel do administrador, a aba **Relatos** faz a triagem (novo, em análise, resolvido, descartado, com nota visível ao usuário) e a aba **Segurança** mostra checagens ao vivo (RLS, funções abertas a visitantes, PIN, equipe, contas sem confirmação, picos de erro, IPs com várias contas, consumo anômalo de IA), logins recentes e a lista das proteções que só se ligam nos painéis da Vercel e do Supabase (#412).
- **Painel do administrador completo**: abas Visão geral (cadastros, ativos, erros, IA, pendências), Usuários (busca e filtros no servidor, paginação, detalhe com dados armazenados), Backups, Auditoria, Sistema (aviso global, erros agrupados, uso de IA, equipe) e Zona de perigo. Resetar dados agora é por escopo (cards, cursos, fluência, XP/ofensiva, textos, telemetria, configurações), mostra o impacto antes e cria um backup restaurável por 7 dias. Também há suspender/reativar conta, encerrar sessões, exportar dados em JSON, papel de suporte somente leitura e toda ação administrativa registrada numa trilha imutável. O reset global exige PIN validado há menos de 5 minutos e não tem backup (#408).
- **Sessão rápida na Revisão dos Cursos**: com mais de 10 frases vencidas, um botão "Sessão rápida · 10 frases (~5 min)" aparece ao lado do bloco de 20. Com 60 ou mais vencidas, a tela avisa que a fila grande não é problema e que 10 por dia já a fazem encolher (#398).
- **Palavras de vídeo no Início**: em "Métricas detalhadas", o selo "De vídeos" mostra quantas palavras você salvou assistindo e quantas já estão fixadas (#399).

### Alterado
- **Palavras fracas a partir de 2 esquecimentos, com regra única**: antes o limite (3) estava copiado em quatro lugares. Agora `utils/weak-card.js` define a regra para a Home, a sessão de reforço, a ordem da fila, o modo de recuperação e as histórias do site e da extensão. O leech do servidor (padrão 8) não muda. O aviso de leitor de tela diz "Próximo card" em vez de "Novo card", que se confundia com o status "novo".
- **Contador automático de listening removido**: o controle "Áudio: Idioma não confirmado · corrigir" saiu do roteiro do vídeo, junto com a contagem automática de tempo de escuta que dependia dele (a detecção do idioma do áudio falhava na maioria dos vídeos). O registro manual de listening no site continua, e Listening hoje/total no popup e no site seguem mostrando o histórico e o que você registrar à mão (#387).
- **Tradução no YouTube**: remove consultas e gravações duplicadas no cache remoto pelo content script. O cache remoto tem prazo de 2,5 segundos; indisponibilidade do cache permite continuar a tradução e preservar o resultado localmente (#385).
- **Card da palavra mais limpo**: a definição em inglês do dicionário saiu de baixo da tradução (às vezes contradizia o sentido da frase). As abas agora dizem o que têm: "Dicionários" (Reverso, Linguee e Google Tradutor) e "Pronúncia" (vídeos do YouGlish).
- **Passar o mouse numa palavra mostra uma dica rápida, não o card inteiro**: a dica traz só a palavra: a tradução e as outras traduções por classe gramatical, sem a legenda inteira e sem chamar a IA. O card completo (contexto da IA, salvar, exemplos) abre com um clique. Com o card já aberto, passar o mouse em outra palavra continua trocando o card. A pausa ao passar o mouse segue a configuração que você já tinha.
- **"Contexto nesta frase" aparece enquanto a IA escreve**: antes, o popup esperava a resposta inteira da IA (alguns segundos) para mostrar qualquer coisa. Agora a tradução no contexto entra no título assim que a IA a escreve, e a explicação vai aparecendo em seguida. Reabrir a mesma palavra na mesma frase é instantâneo, mesmo depois de a extensão ficar ociosa (a resposta fica guardada no navegador por 30 dias). "Analisar frase completa" também aparece enquanto é gerada. Trocar de palavra no meio cancela o pedido anterior.
- **Leitor em qualquer site mostra a tradução sem esperar a IA**: a tradução rápida aparece assim que chega e é trocada pela tradução no contexto quando a IA responde. Antes, as duas esperavam juntas. O botão Salvar continua liberando só depois da IA, para o card receber o sentido da frase.
- **"Explicar esta fala" aparece enquanto a IA escreve**: no roteiro do vídeo, a tradução natural e o sentido da fala vão surgindo em vez de ficar só o carregamento; as expressões entram no final. Reabrir continua instantâneo pelo cache.
- **Primeiro clique numa palavra abre mais rápido**: os bancos de expressões, phrasal verbs e gírias carregam em paralelo e já são pré-carregados quando o player abre.
- **Toda resposta da IA começa um pouco mais cedo**: o servidor da IA passou a conferir o login do pedido localmente (assinatura do token), sem uma consulta extra ao serviço de autenticação a cada chamada. Uma sessão encerrada em outro dispositivo continua aceita até o token expirar (até 1 hora); o limite de pedidos por minuto não mudou.
- **Home mais enxuta e acionável**: "Hoje" volta a ser o primeiro item do menu, antes de Cursos. "Cards Críticos" vira "Palavras que não estão fixando": lista só palavras esquecidas 3+ vezes (mesmo critério da sessão de reforço), mostra quando o item foi sinalizado e tem o botão "Reforçar" para as vencidas. A dificuldade interna do FSRS deixou de aparecer. A Home mostra no máximo um alerta por vez (retorno, ofensiva ou cofre), e as horas de estudo foram para "Métricas detalhadas". Cada palavra tem "Ver no Cofre" (abre o Cofre já filtrado) e "Pausar" (com confirmação; reativável no Cofre).
- **Card de estudo com a organização do player de Cursos**: uma coluna centralizada, contadores em pílulas e, no verso, um painel único com tradução, pronúncia, palavra estudada e explicação, nesta ordem. Trecho original e "Entender melhor" passam a ficar abaixo do painel, recolhidos, em vez de coluna lateral. A lógica de revisão não mudou.
- **Verso do card sem rolagem, com atalhos como no curso**: após virar aparecem só frase, tradução e IPA. Palavra (P), Por quê (X), Trecho original (V) e Outros contextos (O) abrem por atalho ou botão, um de cada vez, no mesmo lugar; Esc fecha. Botão de algo que o card não tem fica escondido.

- **Roteiro do vídeo ao lado, sem cobrir o vídeo**: a barra lateral deixou de escurecer e desfocar a página; dá para assistir e ler ao mesmo tempo. As palavras do roteiro são clicáveis (abre o popup de palavra) e têm a cor do seu status; a busca destaca o termo em cada fala; enquanto a legenda carrega aparece um esqueleto, separado do aviso de "legenda indisponível". Cada trecho tem botões "Tocar a partir de…" e "Repetir" acessíveis por teclado e leitor de tela.
- **Aba Palavras do roteiro mais útil e honesta**: nova seção "Palavras-chave deste vídeo" com as palavras que mais aparecem e você ainda não marcou, cada uma com "Já sei" e "Ver e salvar". As palavras são contadas por forma base (running/ran contam como run) e nomes próprios ficam de fora. O antigo score "Fluente/Desafio" virou "X% das palavras deste vídeo você já marcou como conhecidas ou dominadas", e só aparece depois de você marcar alguma. O explorador de frases destaca a forma que aparece na fala (ex.: "looked it up", "turns"). A aba segue o tema claro/escuro e funciona por teclado.
- **Menos falso alarme de gíria e phrasal verb**: palavras comuns só contam como gíria na construção de gíria ("here's the tea", "that's fire", "he's loaded"); "I drink tea" ou "the goat ate the grass" não são mais gíria. Verbo + preposição comum ("look at", "add to", "act as", "need to") deixou de ser sublinhado como phrasal verb; continuam os idiomáticos ("look after", "come across", "give up", "run out of"). A legenda, o roteiro, a aba Palavras e o popup usam a mesma detecção. Num conjunto de frases de referência a precisão foi de 60% para 100% (phrasal) e de 45% para 100% (gíria); em frases novas, 86% e 100%.

### Adicionado
- **"Ignorar esta palavra" no card**: para nomes, interjeições ("yeah", "uh") e ruído da legenda automática. A palavra fica sem cor na legenda, sai da aba Palavras e da porcentagem de compreensão, e não conta como conhecida em nenhuma estatística. Vale no site e na extensão (fica salvo na sua conta) e se desfaz no próprio card com "Deixar de ignorar".
- **Card da palavra com "Outras traduções" e "Neste vídeo"**: além da tradução principal, o card lista as traduções por classe gramatical ("let" — verbo: deixar, permitir…; substantivo: impedimento…), com a forma base quando a palavra está flexionada ("filming" → film). Também mostra até 3 outras falas do mesmo vídeo com a palavra (inclusive "filmed", "films"), com a tradução quando disponível e o botão ▶ "Ouvir no vídeo", que fecha o card e toca a partir daquela fala. As seções só aparecem quando há conteúdo.
- **Legenda mostra a fala natural**: a legenda automática escreve "going to", mas a pessoa fala "gonna". Agora esses trechos ganham a forma falada em miniatura ("going to ≈gonna", "want to ≈wanna", "have to ≈hafta", "kind of ≈kinda", "should have ≈shoulda"…), só quando é futuro/redução de verdade ("going to the store" não é marcado). Reduções já escritas (gonna, tryna, 'cause, y'know, c'mon, 'em…) aparecem como fala reduzida com o significado, "I'd" mostra se é "I had" ou "I would" pela palavra seguinte, phrasal verbs separados pelo objeto ("turn the lights off", "pick the kids up") passam a ser reconhecidos e há marcadores de conversa (you know, I mean, "was like"). Cada tipo tem um traço próprio (pontilhado, ondulado, tracejado, duplo), não só uma cor, e pode ser ligado ou desligado em Configurações › Imersão e destaques. Marcadores começam desligados.
- **"Explicar" em cada fala do roteiro**: a IA explica a fala usando a anterior e a seguinte, com tradução natural, o que a pessoa quis dizer e o sentido das expressões naquele contexto ("take off" = decolar, tirar a roupa ou fazer sucesso). Usa a mesma conta/chave de IA do tutor, mostra "Explicando…" enquanto carrega, pede login quando não há sessão e oferece "Tentar de novo" se falhar. Fica guardado no navegador por vídeo e fala, então reabrir é instantâneo.

### Corrigido
- **Extensão após atualização**: a bridge encerra timer e listeners quando perde o contexto; a leitura de legendas evita acessar storage indisponível e o proxy limpa timers quando sendMessage falha. Recarregue abas abertas após atualizar a extensão. Timeouts reais do worker continuam visíveis (#389).
- **Aviso falso na lista de erros da extensão**: todo vídeo registrava "caption_track_empty" como aviso, embora a legenda carregasse normalmente pelo próprio player. Agora esse caso esperado só aparece no log de depuração, e a lista de erros mostra apenas falhas reais.
- **Segurança do cache de palavras compartilhado**: o dicionário comum que acelera as explicações passou a recusar gravações gigantes e guarda no máximo 20 contextos por palavra, para ninguém conseguir inchar ou poluir o cache de todos. Nenhuma conta pode mais esvaziar tabelas inteiras (TRUNCATE).
- **Aba Palavras não perde mais "thing"**: o agrupamento por forma base juntava "thing" com "the" (e ela sumia da lista) e "hoping" com "hop". Agora só junta flexões de verdade (films → film, hoping → hope, running → run).
- **"Contexto nesta frase" sem suposições**: a IA deixou de supor o assunto do vídeo além do que a fala diz (ex.: "provavelmente Halloween" para "it's not September yet"). Explicações antigas guardadas no navegador são descartadas e geradas de novo.
- **Legenda automática do YouTube em trechos maiores e mais fáceis de acompanhar**: a legenda gerada automaticamente aparecia em pedaços de ~7 palavras (cerca de 2 s), cortados no meio da frase. Agora ela mostra até duas linhas por vez (~14 palavras), preferindo terminar no ponto final — o mesmo ritmo do player do YouTube. Vale para a legenda na tela, o roteiro, o "Explicar" e a pausa automática. A tradução continua correspondendo ao trecho exibido, e nomes próprios ("September") e começo de citação não viram mais minúsculos ao juntar pedaços.
- **Legenda presa depois de pular o vídeo**: ao pular de uma fala para um trecho sem fala (música, silêncio, abertura), a legenda anterior continuava na tela até a próxima fala começar, tocando ou pausado. Agora ela some no mesmo instante.
- **Legenda do YouTube não iniciava ao trocar de vídeo**: a legenda baixada pelo player durante a navegação interna do YouTube era descartada pela ponte de segurança (nonce antigo) e nunca reenviada; ficava só a legenda nativa traduzida até um Ctrl+Shift+R. Agora a última faixa capturada do vídeo atual é reenviada assim que a ponte é renovada.
- **Botão CC desligando sozinho após várias trocas de vídeo**: cada navegação somava um novo listener de `play` no mesmo `<video>`, clicando o CC várias vezes por play.
- **Nível CEFR do painel do vídeo não chegava ao site**: trocar o nível no painel de legendas gerava ReferenceError (`db` não importado) e o nível não sincronizava. O teste de variáveis não declaradas passa a cobrir também a extensão (`content`, `background`, `popup`).
- **Sessão caía com o token de renovação ainda válido**: qualquer 401 deslogava na hora. Com o relógio do PC atrasado alguns minutos, o token parecia válido localmente e o servidor recusava. Agora o 401 força uma renovação e repete a chamada uma vez; só desloga se a renovação for recusada.
- **Palavra salva que o servidor recusava sumia em silêncio**: o popup confirmava "salvo" e a fila repetia o envio a cada minuto para sempre. Agora uma recusa do servidor (4xx) para de repetir, e o popup da extensão mostra as palavras aguardando sincronização e as que não puderam ser salvas, com "Tentar de novo" e "Descartar" (com confirmação). Deslogado, o popup avisa quantas palavras vão sincronizar ao entrar.
- **Histórias: cada tema gera o tipo de texto escolhido**: auto-ajuda, biografia e não-ficção geravam um conto de ficção com personagens e diálogos. Agora temas de auto-ajuda geram um texto de auto-ajuda falando com o leitor, "Biografia" gera a biografia de uma pessoa real, e os temas de fatos reais geram um texto informativo, sem diálogos nem personagens inventados. Textos desses temas gerados antes da correção deixam de ser reaproveitados.
- **Pausa automática em falas longas**: falas com mais de ~8 s nunca pausavam e a legenda sumia antes de a pessoa terminar. Agora a legenda fica até o fim real da fala (com limite só para trechos presos em música/silêncio) e a pausa acontece mesmo a 2x ou quando a próxima fala já começou.
- **Barra lateral destacava outra frase**: a tela e o roteiro escolhiam a fala ativa por regras diferentes; agora usam a mesma.
- **Netflix: roteiro, loop e anterior/próxima**: as falas eram gravadas com o fim ~2 horas depois e repetidas a cada mudança de texto. Agora cada fala fecha quando o texto muda ou some, sem duplicar ao voltar o vídeo.
- **Idioma do áudio do vídeo**: o seletor para corrigir vídeo dublado estava escondido. Volta como uma linha recolhida no topo do roteiro ("Áudio: … · corrigir").
- **Botão de tradução rápida** não troca mais o ícone por texto depois do primeiro uso e tem nome para leitor de tela.
- **Legenda do YouTube às vezes não aparecia ao abrir um vídeo**: se o player baixava a legenda antes de a extensão começar a escutar, a resposta se perdia, e a busca direta volta vazia (falta o token do player). Agora, sem legenda capturada, a extensão pede ao próprio player que recarregue a faixa original uma vez por vídeo.
- **Velocidade escolhida não valia ao abrir outro vídeo**: o botão mostrava 0.75× com o vídeo em 1×, porque o YouTube volta a velocidade ao padrão quando carrega a mídia. Agora a velocidade salva é reaplicada a cada vídeo carregado. O teste dos controles do player (`test:max-ui`) encerrava o processo antes de executar e passa a rodar de verdade.
- **Vídeo sem legenda ficava em silêncio**: quando o YouTube não tem legenda no idioma do vídeo, a LinguaFlow mostra por alguns segundos "Este vídeo não tem legenda em inglês." (anunciado a leitores de tela), em vez de parecer que falhou.

## [3.0.59] - 2026-09-27

### Adicionado
- **Cursos**: nova área no site para ouvir frases do inglês cotidiano e escrevê-las palavra por palavra (modos fácil, médio e difícil), com tradução, IPA e explicação de cada expressão, Caderno de Erros, revisões espaçadas e vocabulário salvo. Começa com 1 curso (A1, 10 frases); o catálogo mostra só o que tem conteúdo. Resultado gravado por RPC idempotente, com reenvio se a rede cair.

### Corrigido
- **Voz neural em produção**: a função `tts` passa a fazer o handshake com a Microsoft à mão sobre TLS; antes a Microsoft recusava (403) e todo áudio caía no Google sem aviso.

## [3.0.58] - 2026-09-27

### Adicionado
- **Síntese de Voz Neural Microsoft (Edge TTS)**: Integração com vozes neurais de alta fidelidade da Microsoft (`en-US-JennyNeural`, `pt-BR-FranciscaNeural`, `es-ES-ElviraNeural`, etc.) sem custo e sem necessidade de cartão/chave de API, com fallback transparente para Google TTS e compatibilidade total com o cache offline do IndexedDB (`lf-audio-cache`).
- **Pipeline em Segundo Plano (Background Pre-warming) no Estudo**: Pré-geração e resolução em 2º plano de IPA, traduções contextuais e áudio natural da frase seguinte (`dueQueue[1]`) e subsequente (`dueQueue[2]`), garantindo transições sem espera e sem telas travadas em "Gerando pronúncia...".
- **Cache Léxico Canônico Multi-tier (FinOps)**: Resolução de IPA e contexto em 3 níveis (L1 RAM, L2 Local Storage offline-first, L3 Supabase RPC) com de-duplicação de requisições concorrentes, impedindo chamadas repetidas à IA para termos ou frases já enriquecidos.
- **Inteligência de Mídia no YouTube**: Detecção automática de palavras por minuto (WPM) e connected speech (reduções coloquiais, linking consoante + vogal, elisões e assimilação palatal).
- **Temas Expandidos de Histórias**: Geração de contos adaptativos calibrados por CEFR com novos temas de Auto-ajuda e Histórias Reais.
- **Padronização de Testes**: Adicionado comando canônico universal `npm test` e atalhos por domínio (`test:fsrs`, `test:ext`, `test:ui`, `test:db`).

### Corrigido
- **Atalhos do Player & Auto-Pause**:
  - Resolução do loop infinito de auto-pause ao pressionar Espaço (a verificação de término de legenda causava re-pausa imediata no syncLoop de 60fps).
  - Captura prioritária de eventos de teclado com `capture: true` e parada estrita de propagação (`stopPropagation`, `stopImmediatePropagation`), evitando conflitos e cancelamentos mútuos com o player nativo do YouTube.
  - Eliminação de concorrência na tecla `O` (duplo toggle no painel de configurações), adição do atalho `R` para o overlay de revisão e repetição resiliente com `S` mesmo quando o playback alcança o final exato da frase.
- **Persistência de Chunks e Fonética**: Correção de dupla serialização JSON em `parseChunks`/`persistChunks`, inclusão de `ai_chunks` nos campos permitidos de `updateWord` e atualização atômica da tabela `words`.
- **Merge Inteligente no Banco**: Migration `20260927120000_canonical_lexicon_update_merge.sql` corrigindo a RPC `get_or_cache_canonical_lexicon` para atualizar frases existentes com fonéticas e traduções mais ricas.
- **FSRS Math Hardening**: Recuperação resiliente de estabilidade zerada, sanitização de NaN e valores negativos no motor de repetição espaçada.
- **Normalização Fonética IPA**: Normalização de estresse fonético, fontes tipográficas com glifos completos e eliminação de pronúncia abrasileirada inconsistente.
- **Persistência de Explicação Contextual**: Reutilização segura da explicação sem requisições redundantes de IA e sem duplicação de texto no card.
- **Segurança & Resiliência de Mídia**: Eliminação do proxy de terceiros `allorigins.win`, throttling com `requestAnimationFrame` no MutationObserver do YouTube e prevenção de estouro de quota no `chrome.storage.local`.

### Refatoração
- **Decomposição Modular**: Modularização em repositórios desacoplados (`settings`, `stories`, `word-popup`, `subtitles`, `service-worker`).
- **Limpeza de Documentação**: Consolidação da arquitetura viva em `docs/ARQUITETURA.md` e arquivamento de diários de bordo legados em `docs/history/`.

## [3.0.46] - 2026-09-12

### Corrigido
- **Ditado e Exercícios de Escrita**: O sistema agora valida e exibe explicitamente o resultado da digitação do aluno (Correto / Quase lá / Incorreto) com comparativo do texto digitado versus resposta correta, corrigindo o problema em que a revelação do verso sobrescrevia o feedback da verificação.
- **Dicionário e Phrasal Verbs**: Termos compostos (ex.: "face off", "give up") não travam mais em `(Carregando dicionário...)`. Detecção prévia de termos com espaço pula a consulta inútil à DictionaryAPI e exibe a tradução contextual e análise em 3s em vez de travar por 7s.
- **Auditoria de Banco e Telemetria**: Adicionada migração de hardening relacional e tabela `db_audit_telemetry`. Métodos de auditoria adicionados a `db.js`.
- **Dashboard e Visualização**: Correções pontuais de rendering na visualização de cards, modais e gestão de filas de revisão.

## [3.0.45] - 2026-09-11

### Adicionado
- **Reset de Card**: Funcionalidade para resetar card individual para o estado `new` mantendo integridade dos dados históricos de revisão.

### Corrigido
- **Auto-scroll de Legendas**: Corrigido scroll automático da lista lateral de legendas durante a reprodução no player.

## [3.0.44] - 2026-09-11

### Corrigido

- Cadastro reconhece os tokens retornados na raiz pela API REST do Supabase,
  persiste a sessão e permite entrada direta na Home quando a confirmação de
  email está desativada. Antes, a sessão era ignorada e a tela afirmava que um
  email de confirmação havia sido enviado.
- Teste de regressão cobre resposta REST, envelope de sessão, persistência,
  invalidação de cache e resposta sem token. Versão do cache PWA atualizada.

## [3.0.43] - 2026-09-09

### Corrigido

- A tradução antecipada da barra lateral passa pelo service worker da extensão,
  que possui as permissões de host necessárias, em vez de fazer `fetch` a partir
  do origin do YouTube e ser bloqueada por CORS.
- Falha do proxy não repete a chamada pelo transporte bloqueado da página; o
  service worker valida remetente e limita o texto antes de encaminhar.

### Validação

- Novo contrato diferencia content script, página da extensão, service worker e
  PWA e impede regressão para acesso direto ao Google no contexto do YouTube.

## [3.0.42] - 2026-09-09

### Corrigido

- A barra lateral solicita a trilha completa do YouTube no início e antecipa a
  tradução de todas as cues, inclusive as que ainda estão fora da rolagem.
- A fila entrega cada tradução à interface assim que ela termina, preserva a
  ordem e limita concorrência a 12 chamadas para evitar rajadas sem atrasar a
  lista inteira até a última resposta.
- Troca de vídeo ou idioma invalida resultados tardios; a pré-carga usa uma
  única URL `json3` sem `tlang`, `t`, `range` ou `spv` e não dispara fan-out de
  blocos nem depende de rede nos testes.

### Validação

- Contratos cobrem concorrência real da fila, ordem, preenchimento de todas as
  cues, pré-carga da trilha completa e ausência da estratégia por viewport.

## [3.0.41] - 2026-09-09

### Corrigido

- Configurações persistidas de idioma original e tema voltam a ser carregadas
  pelo painel da extensão; a tradução permanece ativada por padrão.
- A barra lateral traduz somente legendas próximas da área visível, evitando
  milhares de requisições em vídeos longos, e escapa traduções antes do HTML.
- PDF, CSV e exportações Anki neutralizam HTML e fórmulas de planilha; o Anki
  principal inclui a explicação contextual e a dica já salvas no card.
- Jogos, Histórias, Cofre, menus e rotas receberam foco previsível, nomes
  acessíveis, teclado completo e resultados que não desaparecem sozinhos.
- Sinais adaptativos rejeitam reutilização divergente do mesmo evento.
  Push e e-mail reservam atomicamente cada envio; e-mail também usa chave de
  idempotência estável no provedor.

### Validação

- Novos contratos cobrem conteúdo não confiável, carregamento limitado de
  traduções, acessibilidade, exportação contextual e concorrência do backend.

## [3.0.40] - 2026-09-08

### Corrigido

- O teto máximo também limita a primeira graduação por Bom/Fácil, e cards leech
  existentes podem ser suspensos após a mudança da configuração.
- Retry de uma revisão já desfeita devolve o card atual; valores SRS não finitos
  degradam para defaults e a interface impede persistir entradas inválidas.
- Frase, tradução e feedback de IA são escapados nos sinks restantes.
- Notificações Push só navegam dentro da PWA; placement ganhou diálogo e ciclo
  de foco; a exportação Anki descreve corretamente o sidecar de agendamento.

### Validação

- Contratos comportamentais cobrem o endurecimento FSRS, HTML não confiável,
  configurações, acessibilidade e navegação de notificações.

## [3.0.39] - 2026-09-07

### Corrigido

- A RPC de revisão calcula a transição FSRS no servidor, sob bloqueio do card,
  e ignora propostas de estado do cliente mantendo a assinatura compatível.
- O cliente aceita somente o card e o snapshot de undo devolvidos pelo servidor.
- As configurações completam nomes, estados pressionados e anúncios acessíveis
  para CEFR, voz, velocidade, Kokoro, push, e-mail e posicionamento.
- O carregamento da extensão no Chrome falhava por match pattern inválido com
  subcaminho em `web_accessible_resources[1]`; o padrão foi corrigido para origem (`*://*.amazon.com/*`).
- No YouTube, legendas auto-traduzidas (`tlang=pt`) eram aceitas como idioma
  original; o engine agora força a trilha de origem no player e remove `tlang` para carregar a legenda no idioma original.

### Segurança

- O manifesto substitui hosts genéricos por provedores HTTPS explícitos e limita
  recursos acessíveis à Web aos módulos realmente carregados por cada integração.

### Validação

- Contratos novos cobrem a autoridade FSRS, as permissões mínimas, padrões de match
  do manifesto e isolamento de tlang no ciclo de vida de legendas.

## [3.0.38] - 2026-09-06

### Corrigido

- A fila consulta learning, review/mature e novos separadamente, aplica tópico
  antes dos limites e suporta até 1.000 revisões sem starvation entre estados.
- O canal de legendas valida origem, navegação, nonce rotativo, tipo, URL,
  protocolo e tamanho do payload antes de aceitar mensagens da página.
- O popup de palavras ganhou diálogo e abas ARIA, foco contido e restaurado,
  teclado completo, chips nativos, contraste AA e movimento reduzido.

### Validação

- Novos contratos de fila, ponte de legendas e acessibilidade integram o gate
  oficial de release.

## [3.0.37] - 2026-09-06

### Corrigido

- O popup encerra tradução e dicionário com estado visível mesmo quando uma
  API externa trava; o dicionário tenta Dictionary API, Datamuse e Wiktionary
  dentro de um orçamento compatível com a espera da interface.
- Uma falha no `Desfazer` preserva a tentativa para repetição; após adiar um
  card, o botão não aponta mais para uma avaliação anterior.
- Campos das configurações e grupos de voz possuem nomes acessíveis.

### Segurança

- O proxy de dados da extensão passou a aceitar somente métodos públicos
  enumerados e bloqueia acesso ao helper REST interno `_fetch`.
- Termos persistidos são escapados também no editor do Cofre, no progresso do
  backfill e no reencontro de Histórias.
- Undo ignora snapshots enviados pelo cliente e reutiliza o estado anterior
  imutável do evento, inclusive após retry idempotente.
- FSRS calcula estabilidade com a dificuldade anterior; limites SRS inválidos
  voltam a defaults finitos e limitados.

### Validação

- Gate funcional completo e smoke com árvore intencionalmente alterada passaram.

## Atualização de código — 2026-09-05 (build 3.0.33)

- Primeiro acesso abre o dashboard sem onboarding obrigatório; preferências
  ausentes, inválidas ou indisponíveis não bloqueiam a Home.
- Meta anterior preservada; novas contas usam 20 revisões como padrão local,
  sem gravar nível ou conclusão de onboarding fictícios.
- Home interrompe atualizações após cancelamento da rota.
- Popup corrige import de banco, carregamento do dicionário e classificação CEFR.
- Professor explica blocos no contexto e retorna pronúncia brasileira no mesmo
  JSON; pronúncia salva permanece prioritária.
- Consulta de sessão local e tarefas paralelas reduzem esperas antes da resposta.
- Convite de login da extensão reutiliza uma guia e retoma o contexto aberto.
- IA exclusivamente DeepSeek autenticada; removida captura de voz do aluno.
- Novas regressões de entrada direta, dicionário, pronúncia e autenticação;
  contrato de tradução atualizado. Release completo e auditoria de dependências
  passaram localmente; QA autenticado e confirmação do deploy continuam separados.
- Documentação ativa reconciliada; planos antigos permanecem no histórico Git.

## [3.0.33] - 2026-07-29

### Corrigido

- Alinha `getFluencyProfiles()` ao schema canônico
  (`evidence_status` e `authoritative_attempt_count`), eliminando `42703`.
- Sincroniza manifest, PWA, HTML e cache do Service Worker no build `3.0.33`.

### Documentação

- Cria uma página canônica de estado atual.
- Reescreve Blueprint, Checklist, Handoff, índices e backlog com base em
  `main`, testes e estado de produção registrado.
- Marca planos/auditorias anteriores como históricos ou superados.
- Diferencia alinhamento CEFR de exame ou certificação oficial.

## [3.0.32] - 2026-07-29

### Corrigido

- O Check de comunicação usa o pipeline de TTS natural compartilhado.
- Reprodução é cancelada ao trocar de etapa/rota e só conta após terminar.
- Web Speech permanece apenas como fallback de indisponibilidade.

## Corte de fluência e tradução contextual - 2026-07-28/29

- Catálogo privado de 32 tarefas A1–B2, autoridade SQL e Edge Function
  `fluency-assessment`.
- Migrations aplicadas no Supabase canônico e índices de FKs adicionados.
- Tradução contextual promovida da captura ao card sem hardcode por palavra.
- QA autenticado de navegador e calibração humana permanecem gates.

## Operação de produção — 23/07/2026

- Adicionado monitor diário autenticado de RLS com dois usuários reais.
- O teste prova isolamento de leitura, alteração, exclusão e criação por proprietário.
- Credenciais ficam somente nos Secrets do GitHub e o dado de prova é removido ao final.
- O cliente web passou da chave `anon` legada para a chave publicável atual do Supabase.

As mudanças relevantes do LinguaFlow são registradas aqui. O projeto segue
[Versionamento Semântico](https://semver.org/lang/pt-BR/) para os pacotes
publicados.

## [3.0.31] - 2026-07-23

### Corrigido

- Impede que permissões tardias do microfone reabram a gravação após sair do
  treino e encerra recursos de áudio ao trocar de tela.
- Descarta respostas adaptativas obsoletas e listeners de telas desmontadas.
- Deduplica no banco o mesmo intervalo de estudo entre abas e origens, mantendo
  o Supabase como autoridade do tempo de atividade.
- Serializa sinais simultâneos do mesmo card para preservar o estado adaptativo.
- Torna o rate limit das Edge Functions atômico e limita o tamanho dos pedidos.
- Inclui a versão do cliente na telemetria de erro e sincroniza PWA, service
  worker e extensão na versão 3.0.31.

### Segurança e operação

- Remove escrita direta nas tabelas adaptativas; mutações passam somente pela
  RPC autenticada e vinculada ao dono do card.
- Adiciona índices de chaves estrangeiras e gates SQL reais ao pipeline de
  release.
- Adiciona testes de regressão para ciclo de vida do áudio, fronteiras das Edge
  Functions e contratos de produção.
