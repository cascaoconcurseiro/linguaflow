// tests/audit-remediation-574.test.mjs — Regressões comportamentais e de contrato da auditoria #574.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isLinguaFlowHost, isLinguaFlowUrl } from '../utils/site-boundary.js';

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('E2: linguaeflow.vercel.app é reconhecido em site-boundary.js e excluído em manifest.json', () => {
  assert.equal(isLinguaFlowHost('linguaeflow.vercel.app'), true);
  assert.equal(isLinguaFlowUrl('https://linguaeflow.vercel.app/study'), true);
  assert.equal(isLinguaFlowHost('linguaeflow-preview-123.vercel.app'), true);
  assert.equal(isLinguaFlowHost('evil-linguaeflow.vercel.app'), false);

  const manifest = JSON.parse(read('manifest.json'));
  const reader = manifest.content_scripts.find((s) => s.js?.includes('content/web-reader.js'));
  assert.ok(reader.exclude_matches.includes('*://linguaeflow.vercel.app/*'));
});

test('E1 + E3: capture.js inicia sync loop em todas as plataformas declaradas e aplica offset de sincronia', () => {
  const src = read('content/subtitles/engine/capture.js');
  assert.match(src, /\['youtube',\s*'max',\s*'netflix',\s*'disney',\s*'prime'\]\.includes\(this\.platform\)/);
  assert.match(src, /translationAnticipation[\s\S]*translationDelay/);
  assert.match(src, /let t = v\.currentTime \+ syncOffset;/);
});

test('E4 + E5 + E6: tecla R e youtube-hook respeitam isActivated; tema propaga; SW usa alarme MV3 para backfill', () => {
  const indexSrc = read('content/index.js');
  assert.match(indexSrc, /if \(!engine\.isActivated\) return;/);

  const ytHook = read('content/youtube-hook.js');
  assert.match(ytHook, /if \(lfActivated === false\) return false;/);
  assert.match(ytHook, /LF_SET_ACTIVATED/);

  const settingsPanel = read('content/settings-panel.js');
  assert.match(settingsPanel, /new CustomEvent\('lf_theme_changed',\s*\{\s*detail:\s*\{\s*theme\s*\},\s*bubbles:\s*true\s*\}\)/);

  const swSrc = read('background/service-worker.js');
  assert.doesNotMatch(swSrc, /setTimeout\(backfillMissingSentences,\s*10000\)/);
  assert.match(swSrc, /name:\s*'ai-backfill'/);
});

test('F1 + F2: studyView preserva .study-layout na espera e coursePracticeView não destrói Continuar com explanationHeld', () => {
  const studySrc = read('dashboard/js/ui/studyView.js');
  assert.match(studySrc, /study-wait-overlay/);
  assert.match(studySrc, /e\.code === 'KeyR' && !e\.ctrlKey && !e\.metaKey && !e\.altKey/);
  assert.match(studySrc, /e\.code === 'KeyB' \|\| e\.key === '-'\) && !e\.ctrlKey && !e\.metaKey && !e\.altKey/);

  const courseSrc = read('dashboard/js/ui/coursePracticeView.js');
  assert.match(courseSrc, /function closeBreakdown\(\)[\s\S]*if \(explanationHeld\)[\s\S]*continue-after-explain/);
});

test('F3 + F4 + F5 + F6: TTS sincronizado, logout completo, SW sem skipWaiting forçado e storiesView limpa estado', () => {
  const settingsSrc = read('dashboard/js/ui/settingsView.js');
  assert.match(settingsSrc, /localStorage\.setItem\('lf_tts_lang'/);
  assert.match(settingsSrc, /localStorage\.setItem\('lf_tts_speed'/);

  const appSrc = read('dashboard/js/core/app.js');
  assert.match(appSrc, /configureObservability\(/);
  assert.match(appSrc, /localStorage\.removeItem\('lf_saved_stories'\)/);
  assert.match(appSrc, /localStorage\.removeItem\('lf_reader_texts'\)/);
  assert.match(appSrc, /sessionStorage\.removeItem\('lf_admin_token'\)/);
  assert.match(appSrc, /RESTORABLE_ROUTES\.has\(pathRoute\)/);

  const swSrc = read('dashboard/sw.js');
  assert.doesNotMatch(swSrc, /\.then\(\(\) => self\.skipWaiting\(\)\)/);
  assert.match(swSrc, /course-system\.css/);

  const storiesSrc = read('dashboard/js/ui/storiesView.js');
  assert.match(storiesSrc, /currentWordTranslation = '';/);
  assert.match(storiesSrc, /wordTooltip\.remove\(\)/);
});

test('B1 + B2 + B3 + B4 + Q2: migration #574 e Edge Functions endurecidas', () => {
  const sql = read('supabase/migrations/20261226200000_audit_hardening_574.sql');
  assert.match(sql, /canonical_lexicon_rate_limits/);
  assert.match(sql, /rate_limit_exceeded/);
  assert.match(sql, /pg_advisory_xact_lock\(hashtextextended\('admin-pin:'/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /v_daily_cap_seconds CONSTANT INT := 14400/);
  assert.match(sql, /AT TIME ZONE tz\.name/);
  assert.match(sql, /\(\(v_today \+ v_interval\)::TIMESTAMP AT TIME ZONE v_timezone\)/);

  const fluencyEdge = read('supabase/functions/fluency-assessment/index.ts');
  assert.match(fluencyEdge, /admin\.rpc\("get_deepseek_key"\)/);

  const urlImport = read('supabase/functions/url-import/index.ts');
  assert.match(urlImport, /res\.body\?\.cancel\(\)/);
  assert.match(urlImport, /0xff00/);
  assert.match(urlImport, /0x0064/);
});

test('#576: CORS das Edge Functions só aceita os projetos do LinguaFlow na Vercel', () => {
  for (const name of ['deepseek-chat', 'tts', 'fluency-assessment', 'url-import']) {
    const src = read(`supabase/functions/${name}/index.ts`);
    const literal = src.match(/\/(\^https:.*vercel\\\.app\$)\/\.test\(origin\)/);
    assert.ok(literal, `${name}: regra da Vercel não encontrada`);
    const rule = new RegExp(literal[1]);
    for (const ok of ['https://linguaeflow.vercel.app', 'https://linguaflow-web-tau.vercel.app']) {
      assert.equal(rule.test(ok), true, `${name} deveria aceitar ${ok}`);
    }
    for (const bad of ['https://exemplo-estranho.vercel.app', 'https://evil-linguaflow.vercel.app',
      'https://linguaflow.evil.vercel.app', 'http://linguaeflow.vercel.app']) {
      assert.equal(rule.test(bad), false, `${name} deveria recusar ${bad}`);
    }
  }
});
