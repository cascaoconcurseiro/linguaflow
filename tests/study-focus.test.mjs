import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// O CSS da tela vive em studyViewStyles.js; as exigências valem para os dois arquivos juntos.
const source = ['dashboard/js/ui/studyView.js', 'dashboard/js/ui/studyViewStyles.js']
  .map((file) => readFileSync(join(root, file), 'utf8'))
  .join('\n');

assert.doesNotMatch(source, /class="study-sidebar"/,
  'recursos não ocupam uma sidebar permanente');
assert.match(source, /app\.updateFocusStatus\?\.\(/,
  'view publica progresso para o shell de foco');
assert.ok(source.indexOf('id="grading-area"') < source.indexOf('id="study-resources"'),
  'notas aparecem no DOM antes dos recursos auxiliares');
assert.match(source, /id="study-resources" class="study-resources hidden"/,
  'gaveta Explorar começa invisível na frente');
assert.match(source, /getElementById\('study-resources'\)\?\.classList\.remove\('hidden'\)/,
  'gaveta só fica disponível depois da revelação');
assert.match(source, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/,
  'notas usam uma linha de quatro colunas');
assert.doesNotMatch(source, /186px/,
  'compensação móvel antiga de 186px foi removida');

const exerciseFinish = source.slice(source.indexOf('function exerciseFinish'), source.indexOf('// Montar frase'));
assert.doesNotMatch(exerciseFinish, /setTimeout|scheduleStudyTask\([\s\S]*handleGrade/,
  'exercício não avança por timer');
// 17/07 (A2 do backlog): o binário virou tri-estado — acerto oferece 2-4,
// "quase" (typo no ditado) oferece 2-3, erro real oferece somente 1.
assert.match(exerciseFinish, /if \(correct\) hide = grade === 1;/,
  'acerto oferece 2–4');
assert.match(exerciseFinish, /else if \(almost\) hide = grade === 1 \|\| grade === 4;/,
  'quase (typo) oferece somente Difícil/Bom — typo nunca vira lapso');
assert.match(exerciseFinish, /else hide = grade !== 1;/,
  'erro real oferece somente Errei');
assert.match(source, /levenshtein/,
  'ditado usa distância de edição, não igualdade exata');
assert.match(source, /id="ex-answer" role="status" aria-live="polite"/,
  'builder anuncia a resposta montada');
assert.match(source, /<label for="ex-input" class="sr-only">/,
  'ditado possui rótulo acessível');
assert.match(source, /animation-play-state:paused/,
  'waveform fica parada por padrão');
assert.match(source, /@media \(prefers-reduced-motion: reduce\)/,
  'movimento reduzido é respeitado');
assert.match(source, /button\?\.setAttribute\('aria-busy', 'true'\)/,
  'estado do áudio é comunicado sem simular botão toggle');
assert.match(source, /card\._classicStage = 'word'/,
  'card clássico começa numa tela só com a palavra');
assert.match(source, /revealBtn\.textContent = 'Ver na frase'/,
  'primeira ação avança para o contexto, sem revelar a tradução');
assert.match(source, /id="reveal-btn"[^>]*aria-keyshortcuts="Space"/, 'atalho continua anunciado no botão');
assert.match(source, /card\._classicStage = 'context'/,
  'segunda tela mostra a palavra dentro da frase');
assert.match(source, /setClipLoop\(false\)/,
  'trecho original toca uma vez e não fica preso em loop');
assert.doesNotMatch(source, /pronunciationLab|assessPronunciationAudio|MediaRecorder|getUserMedia|shadowing-mic|shadowing-overlay/,
  'modo Estudo não inclui captura nem avaliação de áudio do aluno');
assert.match(source, /hasSourcePhraseLeak\(context, ctxEntry\.pt\)/,
  'tradução de frase híbrida é considerada incompleta e regenerada');
assert.match(source, /needsContextRepair/,
  'chunks persistidos ruins não ficam congelados para sempre');
assert.match(exerciseFinish, /revealCard\(\{\s*preserveSentence:\s*true\s*\}\)/,
  'exercício preserva feedback visual de verificação ao revelar card');
assert.match(exerciseFinish, /Escrita correta!/,
  'exercício anuncia visualmente quando a escrita está correta');
assert.match(exerciseFinish, /Escrita incorreta/,
  'exercício anuncia visualmente quando a escrita está incorreta');
assert.match(source, /if \(!options\?\.preserveSentence\)/,
  'revealCard respeita a flag preserveSentence e não sobrescreve o feedback');
assert.match(source, /exerciseFinish\(true, context, rawVal\)/,
  'ditado envia o valor digitado para a verificação e comparativo');

console.log('25 contratos do modo foco e verificação de escrita passaram — tudo verde ✅');

