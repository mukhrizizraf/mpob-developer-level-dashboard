// Builds the self-contained Developer-level studio:
//   node build.mjs   ->   ../MPOB_Mandate_Decision_Studio_developer_level.html   (inside the project)
//                    ->   index.html                                            (inside the GitHub repo copy)
// Data: the reviewed V3 snapshot, plus the last six rows of the V3 master-data trace (cell-provenance.json).
// Inside the project both come straight from V3; data/master-trace.json is refreshed so a standalone
// repo copy (with data/ and vendor/ beside this file) builds identically.
// Lottie player: the unmodified lottie-web 5.13.0 light build bundled with V3 (MIT).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { lottieIcons, lottieStack } from './src/lottie-icons.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const at = path => join(here, path);
const read = path => readFileSync(at(path), 'utf8');

const inProject = existsSync(at('../V3_DASHBOARD_APP'));
const snapshotPath = inProject ? '../../data/V3_DASHBOARD_SNAPSHOT.json' : 'data/V3_DASHBOARD_SNAPSHOT.json';
const lottieDir = inProject ? '../V3_DASHBOARD_APP/src/content/assets/lottie' : 'vendor/lottie';
const provenancePath = '../V3_DASHBOARD_APP/src/content/dashboard/cell-provenance.json';
const output = inProject ? '../MPOB_Mandate_Decision_Studio_developer_level.html' : 'index.html';

// Master-data trace: the latest monthly rows of the V3 master workbook, with their Excel row numbers.
if (inProject) {
  const cells = JSON.parse(read(provenancePath));
  const months = Object.entries(cells.monthly);
  const keep = ['D', 'E', 'F', 'H', 'I', 'J'];
  const trace = {
    masterFile: cells.masterFile,
    headers: Object.fromEntries(keep.map(col => [col, cells.monthlyHeaders[col]])),
    rows: months.slice(-6).map(([period, record]) => ({ period, row: record.row, ...Object.fromEntries(keep.map(col => [col, record.values[col]])) })),
  };
  writeFileSync(at('data/master-trace.json'), `${JSON.stringify(trace, null, 2)}\n`);
}
const trace = JSON.parse(read('data/master-trace.json'));

const snapshotText = read(snapshotPath);
const snapshot = JSON.parse(snapshotText);
if (trace.rows.at(-1).period !== snapshot.queries.decision_snapshot.rows[0].period) throw new Error('Master trace month does not match the snapshot month.');
const inlineJson = value => JSON.stringify(value).replace(/</g, '\\u003c');

// Number origins: what the floating "where does this number come from?" card reads.
//   workbook: every monthly row of the master, with its Excel row numbers, and the settings sheets (from cell-provenance.json).
//   evidence: the Python records and source excerpts in the embedded snapshot.
// Inside the project this is rebuilt on every build; a standalone repo copy reads the saved file.
const originsPath = 'data/number-origins.json';
if (inProject) {
  const cells = JSON.parse(read(provenancePath));
  const months = Object.entries(cells.monthly).map(([p, record]) => ({ p, row: record.row, v: record.values }));
  const workbook = { file: cells.masterFile, headers: Object.fromEntries(Object.entries(cells.monthlyHeaders).map(([col, text]) => [col, String(text).split('\n')[0]])), months, settings: cells.settings };
  let scenes = [], rail = [], guideBuilt = null;
  const guideFile = at('../MPOB_Studio_Guide_User_and_Developer with audio.html');
  if (!snapshot.evidence && existsSync(guideFile)) {
    const line = readFileSync(guideFile, 'utf8').split('\n').find(text => text.startsWith('const DATA = '));
    const guide = line ? JSON.parse(line.slice('const DATA = '.length).replace(/;\s*$/, '')) : null;
    if (guide?.meta?.fingerprint === String(snapshot.releaseFingerprint).slice(0, 12)) {
      guideBuilt = guide.meta.built; rail = guide.rail;
      scenes = guide.scenes.filter(sc => sc.tab !== 'overview').map(sc => ({ id: sc.id, tab: sc.tab, dev: sc.dev, user: sc.user, shot: sc.shot, title: sc.title, beats: sc.beats.map(b => ({
        say: b.say.en, spot: b.spot, shot: b.shot, rail: b.rail, links: b.links, card: b.card && !['journey', 'files', 'detail'].includes(b.card.type) ? b.card : null })) }));
    } else console.warn('Number origins: the audio guide was built from another snapshot, so its sums are left out. Rebuild it with make_motion_guide.py.');
  }
  writeFileSync(at(originsPath), `${JSON.stringify({ fingerprint: String(snapshot.releaseFingerprint).slice(0, 12), guideBuilt, rail, scenes, workbook })}\n`);
}
const origins = existsSync(at(originsPath)) ? JSON.parse(read(originsPath)) : { fingerprint: '', rail: [], scenes: [], workbook: { file: trace.masterFile, headers: {}, months: [], settings: {} } };
const proposalPages = {cost:'proposal-cost-p10.png',gap:'proposal-gap-p10.png',trace:'proposal-gap-p10.png',fund:'proposal-fund-p10.png',survival:'proposal-survival-p11.png',levy:'proposal-levy-p11.png',rule:'proposal-rule-p12.png',volatility:'proposal-volatility-p12.png'};
origins.proposalImages = Object.fromEntries(Object.entries(proposalPages).filter(([,file]) => existsSync(at(`data/${file}`))).map(([key,file]) => [key, `data:image/png;base64,${readFileSync(at(`data/${file}`)).toString('base64')}`]));
delete origins.proposalPage10;
if (inProject) writeFileSync(at(originsPath), `${JSON.stringify(origins)}\n`);
if (origins.fingerprint !== String(snapshot.releaseFingerprint).slice(0, 12)) origins.scenes = [];
const stripExports = source => source.replace(/^export\s+/gm, '');
const lottiePlayer = read(`${lottieDir}/lottie-light-5.13.0.mjs`).replace(/^export \{ lottie as default \};\s*$/m, 'window.lottie = lottie;');
if (!lottiePlayer.includes('window.lottie = lottie;')) throw new Error('Lottie export line not found; the player build changed.');

const html = read('src/index.html')
  .replace('/*__CSS__*/', () => `${read('src/styles.css')}
${read('src/shared.css')}
${read('src/numtrace.css')}`)
  .replace('__SNAPSHOT__', () => inlineJson({ generatedAt: snapshot.generatedAt, status: snapshot.status, releaseFingerprint: snapshot.releaseFingerprint,
    snapshotSha256: createHash('sha256').update(snapshotText).digest('hex'), builtAt: new Date().toISOString(), queries: snapshot.queries, evidence: snapshot.evidence }))
  .replace('__TRACE__', () => inlineJson(trace))
  .replace('__ORIGINS__', () => inlineJson(origins))
  .replace('__LOTTIE_ICONS__', () => inlineJson({ ...lottieIcons, stack: lottieStack }))
  .replace('__LOTTIE_FLOW__', () => inlineJson(JSON.parse(read(`${lottieDir}/fund-flow-arrow.json`))))
  .replace('/*__LOTTIE__*/', () => `(function(){\n${lottiePlayer}\n})();`)
  .replace('/*__MODEL__*/', () => stripExports(read('src/model.js')))
  .replace('/*__MOTION__*/', () => read('src/motion.js'))
  .replace('/*__THEME__*/', () => read('src/theme.js'))
  .replace('/*__HOME__*/', () => read('src/home.js'))
  .replace('/*__HALL__*/', () => read('src/hall.js'))
  .replace('/*__MORPH__*/', () => read('src/morph.js'))
  .replace('/*__ART__*/', () => read('src/art.js'))
  .replace('/*__SOUND__*/', () => read('src/sound.js'))
  .replace('/*__GUIDE__*/', () => read('src/guide.js'))
  .replace('__BRAND__', () => JSON.stringify(brandLogos()).replace(/</g, '\\u003c'))
  .replace('/*__APP__*/', () => read('src/app.js'))
  .replace('/*__NUMTRACE__*/', () => read('src/numtrace.js'));

for (const token of ['/*__CSS__*/', '__SNAPSHOT__', '__TRACE__', '__LOTTIE_ICONS__', '__LOTTIE_FLOW__', '/*__LOTTIE__*/', '/*__MODEL__*/', '/*__MOTION__*/', '/*__THEME__*/', '/*__HOME__*/', '/*__HALL__*/', '/*__MORPH__*/', '/*__ART__*/', '/*__SOUND__*/', '/*__GUIDE__*/', '__BRAND__', '/*__APP__*/', '__ORIGINS__', '/*__NUMTRACE__*/']) {
  if (html.includes(token)) throw new Error(`Unreplaced build token ${token}`);
}
writeFileSync(at(output), html);
console.log(`Built ${relative(process.cwd(), at(output))} (${(html.length / 1024).toFixed(0)} KB) from snapshot ${snapshot.generatedAt}`);

// Sponsor logos for the Home hero: optional files brand/mpob.(svg|png|jpg|webp) and brand/ukm.(…).
// Inside the project they live in dashboard/brand (shared by both levels); in the repo, in ./brand.
function brandLogos() {
  const dirs = [new URL('../brand/', import.meta.url), new URL('./brand/', import.meta.url)];
  const types = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
  const out = {};
  for (const key of ['mpob', 'ukm']) for (const d of dirs) for (const [ext, mime] of Object.entries(types)) {
    const file = new URL(`${key}.${ext}`, d);
    if (!out[key] && existsSync(file)) out[key] = `data:${mime};base64,${readFileSync(file).toString('base64')}`;
  }
  return out;
}
