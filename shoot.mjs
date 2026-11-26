// Visual + interaction check with headless Chrome/Edge over CDP (no npm packages needed).
//   node shoot.mjs [outDir]          (SCHEME=dark for dark mode)
// Walks every tab and step, then checks the code-review acceptance criteria: input drafts, reset scopes,
// snapshot labelling, phone layout, Lottie lifecycle, keyboard tabs, live reduced motion, print, swipe, themes.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, existsSync(join(here, '../V3_DASHBOARD_APP')) ? '../MPOB_Mandate_Decision_Studio_developer_level.html' : 'index.html');
const outDir = process.argv[2] ?? join(tmpdir(), 'mpob-developer-level-shots');
mkdirSync(outDir, { recursive: true });
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const port = 9333 + Math.floor(Math.random() * 400);
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, '--no-first-run', '--disable-gpu', `--user-data-dir=${join(tmpdir(), `mpob-cdp-${port}`)}`, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

let targets;
for (let i = 0; i < 50 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); const problems = [];
ws.addEventListener('message', ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') problems.push(`EXCEPTION ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`);
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) problems.push(`CONSOLE ${msg.params.type}: ${msg.params.args.map(a => a.value ?? a.description).join(' ')}`);
});
const send = (method, params = {}) => new Promise(r => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) problems.push(`EVAL ${r.result.exceptionDetails.exception?.description ?? expr}`); return r.result?.result?.value; };
let W = 1440;
async function size(width, height = 900) { W = width; await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 }); await sleep(250); }
async function shot(name, full = true) {
  const height = full ? await run('Math.ceil(document.documentElement.scrollHeight)') : 900;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: Math.min(height, 6000), deviceScaleFactor: 1, mobile: W < 600 });
  await sleep(150);
  const { result } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(result.data, 'base64'));
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: 900, deviceScaleFactor: 1, mobile: W < 600 });
}
const media = (features, type = '') => send('Emulation.setEmulatedMedia', { media: type, features });
const scheme = process.env.SCHEME ?? 'light';

await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await media([{ name: 'prefers-color-scheme', value: scheme }]);
await size(1440);
await send('Page.navigate', { url: pathToFileURL(page).href });
await sleep(1500);
await run(`localStorage.clear(); history.replaceState(null, '', location.pathname); true`);
await send('Page.reload');
// Wait for the app itself, not a fixed delay: a large page on a slow machine takes longer to start.
for (let i = 0; i < 100 && !(await run("typeof S !== 'undefined' && document.readyState === 'complete'")); i++) await sleep(100);
await sleep(200);

const click = sel => run(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'missing ' + ${JSON.stringify(sel)}; el.click(); return 'ok'; })()`);
const text = sel => run(`document.querySelector(${JSON.stringify(sel)})?.textContent?.trim()`);
const slide = (key, value) => run(`(() => { const el = document.querySelector('.stage:not(.is-leaving) [data-range="${key}"]'); if (!el) return 'missing'; el.value = ${value}; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; })()`);
const key = (k, code = k) => send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: { Enter: 13, Escape: 27, ArrowRight: 39, ArrowLeft: 37, Tab: 9, Home: 36, End: 35 }[k] ?? 0 }).then(() => send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }));
async function typeInto(numKey, value) {
  await run(`document.querySelector('.stage:not(.is-leaving) [data-num="${numKey}"]').focus()`);
  await run(`(() => { const el = document.activeElement; el.value = ${JSON.stringify(value)}; return true; })()`);
}
const checks = [];
const expect = (label, actual, wanted) => checks.push(`${actual === wanted ? 'PASS' : 'FAIL'} ${label}: ${JSON.stringify(actual)}${actual === wanted ? '' : ` (wanted ${JSON.stringify(wanted)})`}`);
const go = async (tab, step) => { await click(`.tab[data-tab="${tab}"]`); await sleep(900); for (let i = 0; tab !== 'home' && i < 60 && !(await run(`Boolean(document.querySelector('#page .stage'))`)); i++) await sleep(50); if (step !== undefined) { await click(`.node[data-go="${step}"]`); await sleep(700); } };

// 0 · Home: opens first, straight into the journey (no preloader), and is the journey only: one long camera move, few words
expect('Home opens first', await run('S.tab'), 'home');
expect('No preloader count stands in front of the page', await run(`document.querySelectorAll('.hive-intro-ui').length + (document.documentElement.classList.contains('hive-intro') ? 1 : 0)`), 0);
await sleep(1500);
expect('The swarm layer covers the whole screen', await run(`(() => { const r = document.querySelector('#hive-layer canvas').getBoundingClientRect(); return Math.abs(r.width - document.documentElement.clientWidth) < 1 && Math.abs(r.height - document.documentElement.clientHeight) < 1; })()`), true);
expect('Home is the journey only: no hero text, swarm hero, cards or pour scene', await run(`document.querySelectorAll('#page [data-home-hive], #page .home-title, #page .home-card, #page .pour').length`), 0);
expect('The page title stays for screen readers', await run(`document.querySelector('#page h1.sr-only')?.textContent === TABS[0].title`), true);
expect('The journey starts at the top, under the top bar', await run(`Math.round(document.querySelector('#page [data-story]').getBoundingClientRect().top + scrollY)`), 0);
expect('The top bar turns to night glass over the journey', await run(`document.documentElement.classList.contains('story-under-bar')`), true);
await shot('home', false);
// The journey: one long camera move with six screens of copy
const storyAt = p => run(`(() => { const s = document.querySelector('#page [data-story]'), r = s.getBoundingClientRect(), span = r.height - s.querySelector('.story-stage').clientHeight; scrollTo({ top: scrollY + r.top + ${p} * span, behavior: 'instant' }); })()`);
expect('Six screens of copy and six chapter buttons', await run(`document.querySelectorAll('#page [data-ss]').length + ':' + document.querySelectorAll('#page [data-story-go]').length`), '6:6');
await storyAt(0); await sleep(1000);
expect('The journey opens through a closed keyhole', (await run('HOME.scene.story.open')) < 0.05, true);
expect('The stage is pinned to the screen', await run(`Math.round(document.querySelector('#page .story-stage').getBoundingClientRect().top)`), 0);
await shot('home-story-keyhole', false);
await storyAt(0.09); await sleep(1600);
expect('Scrolling on opens the keyhole', (await run('HOME.scene.story.open')) > 0.99, true);
const sf0 = await run('HOME.scene.story.frames'); await sleep(600);
expect('The journey keeps moving', (await run('HOME.scene.story.frames')) > sf0, true);
expect('Only the first screen of copy shows', await run(`[...document.querySelectorAll('#page [data-ss]')].map(e => Number(getComputedStyle(e).opacity) > 0.5 ? 1 : 0).join('')`), '100000');
await shot('home-story-1', false);
await click('#page [data-story-go="3"]');
for (let i = 0; i < 40 && (await run('HOME.scene.story.chapter')) !== 3; i++) await sleep(150);
await sleep(1600);
expect('A chapter button travels to that chapter', await run('HOME.scene.story.chapter'), 3);
expect('Its screen of copy shows', await run(`Number(getComputedStyle(document.querySelector('#page [data-ss="3"]')).opacity) > 0.9`), true);
expect('The chapter count follows', await text('#page [data-story-n]'), '04');
expect('The chapter button is marked current', await run(`document.querySelector('#page [data-story-go][aria-current]')?.dataset.storyGo`), '3');
await shot('home-story-4', false);
await storyAt(0.45); await sleep(1800); await shot('home-story-3', false);
await storyAt(0.76); await sleep(1800); await shot('home-story-5', false);
// Play: the journey runs without scrolling; any wheel, touch or key hands it back
await storyAt(0.2); await sleep(900);
await click('#page [data-story-play]'); await sleep(200);
expect('Play runs the journey by itself', await run('HOME.scene.story.auto'), true);
const pp0 = await run('HOME.scene.story.progress'); await sleep(1500);
expect('Playing moves the camera on', (await run('HOME.scene.story.progress')) > pp0 + 0.005, true);
expect('The Play button turns into Pause', await text('#page [data-story-play] span'), 'Pause');
await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 400, deltaX: 0, deltaY: 40 }); await sleep(200);
expect('A wheel hands control back', await run('HOME.scene.story.auto'), false);
await storyAt(1); await sleep(2000);
expect('The last screen invites the next call', await run(`Number(getComputedStyle(document.querySelector('#page [data-ss="5"]')).opacity) > 0.9`), true);
expect('The page ends in the same night', await run(`document.documentElement.classList.contains('home-night-end') && getComputedStyle(document.querySelector('footer.foot')).backgroundColor`), 'rgb(1, 5, 10)');
await shot('home-story-end', false);
expect('The MPOB and UKM marks sit on the last screen', await run(`document.querySelectorAll('#page [data-ss="5"] .hive-sponsors img, #page [data-ss="5"] .hive-sponsors .sp-word').length`), 2);
await storyAt(0.75); await sleep(1600);
await click('#page [data-ss="4"] button[data-tab="obj3"]'); await sleep(1200);
expect('A link in the journey opens its objective', await run('S.tab + ":" + S.step.obj3'), 'obj3:0');
expect('Leaving Home ends the night footer and the night top bar', await run(`['home-night-end', 'story-under-bar', 'home-on'].some(c => document.documentElement.classList.contains(c))`), false);
// The swarm carries on as the background of every other page, in the colour of the step on show
expect('The swarm becomes the page background', await run('document.querySelector("#hive-layer").classList.contains("is-on")'), true);
await sleep(1500);
expect('The swarm writes the step in hand under the objective', await run('HOME.scene.words + ":" + HOME.scene.writing'), 'See how fund moves:true');
await shot('obj3-swarm-words', false);
expect('Every step box shows a drawn picture of its step', await run("document.querySelectorAll('#page .flow-wrap.has-art').length + ':' + document.querySelectorAll('#page .node .ring > .step-art').length"), '1:' + await run("document.querySelectorAll('#page .node').length"));
expect('The pictures move', await run("[...document.querySelectorAll('#page .step-art')].every(s => s.getAnimations({ subtree: true }).length > 0)"), true);
expect('Each card carries its number and value, not a ring arrow', await run("getComputedStyle(document.querySelector('#page .has-hall .ring'), '::after').display"), 'none');
await click('.node[data-go="1"]'); await sleep(1800);
expect('A new step: the swarm writes its words', await run('HOME.scene.words'), 'Choose oil-price case');
await run("document.body.style.paddingBottom = '1600px'; window.scrollTo(0, 1e6)"); await sleep(900); // room to scroll the band away on a short step
expect('Scrolled on, the words break up into the background', await run('HOME.scene.roaming'), true);
await run("document.body.style.paddingBottom = ''; window.scrollTo(0, 0)"); await sleep(600);
const bf0 = await run('HOME.scene.frames'); await sleep(700);
expect('The background keeps moving', (await run('HOME.scene.frames')) > bf0, true);
expect('The background takes the step colour', await run('HOME.scene.tint'), await run(`(() => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.getElementById('page')).getPropertyValue('--accent').trim(); const m = /^#(..)(..)(..)$/.exec(c.fillStyle); return m ? \`rgb(\${[1, 2, 3].map(k => parseInt(m[k], 16)).join(', ')})\` : null; })()`));
expect('The old ambient glow gives way to the swarm', await run(`getComputedStyle(document.getElementById('aurora')).display`), 'none');
await shot('obj3-swarm', false);
await click('[data-home-pause]'); await sleep(150); const fp = await run('HOME.scene.frames'); await sleep(500);
expect('Pause in the top bar stops the swarm', await run('HOME.scene.frames'), fp);
await click('[data-home-pause]'); await sleep(500);
expect('Play restarts it', (await run('HOME.scene.frames')) > fp, true);
await go('home'); await sleep(1500);
await storyAt(0.58); await sleep(1600);
await click('#page [data-ss="3"] button[data-tab="obj4"][data-step="1"]'); await sleep(1200);
expect('A step link in the journey opens that exact step', await run('S.tab + ":" + S.step.obj4'), 'obj4:1');

// 1 · Tour every step
let placeholderLeaks = 0, oldTerms = 0;
const tabs = { obj1: 6, obj3: 6, obj2: 5, obj4: 7, decision: 4 };
for (const [tab, steps] of Object.entries(tabs)) {
  await go(tab);
  for (let s = 0; s < steps; s++) { await click(`.node[data-go="${s}"]`); await sleep(750); await shot(`${tab}-step${s + 1}`); placeholderLeaks += await run(`document.body.innerText.includes('$' + '{') ? 1 : 0`); oldTerms += await run(`/price gap|price signal|price check/i.test(document.body.innerText) ? 1 : 0`); }
}
expect('No unfilled code placeholder on any step', placeholderLeaks, 0);
expect('Only the standard term viability gap appears on any step', oldTerms, 0);
// A number's label names only the settings that can change that number
await run(`set('governmentSeed', 5000); true`);
await go('obj1', 5);
const basisAfterSeed = await run(`document.querySelector('#stage-shell .basis')?.textContent ?? ''`);
expect('OBJ1 label does not list starting money, which cannot change the viability gap', basisAfterSeed.includes('Reviewed snapshot'), true);
await run(`set('governmentSeed', 1000); true`);
const nanCount = await run(`[...document.querySelectorAll('[data-out]')].filter(el => /NaN|undefined/.test(el.textContent)).length`);
expect('No NaN/undefined in outputs on the last step', nanCount, 0);

// 2 · CR01: invalid text and Escape never change the model; a valid Enter commits once
await go('obj1', 0);
await typeInto('mops', 'abc'); await run(`document.activeElement.blur()`); await sleep(200);
expect('CR01 "abc" leaves MOPS unchanged', await run('S.mops'), 4004.93);
expect('CR01 "abc" shows a field error', await run(`!document.querySelector('.stage:not(.is-leaving) .field-error').hidden`), true);
await typeInto('mops', '1.2.3'); await key('Enter'); await sleep(150);
expect('CR01 malformed decimal rejected', await run('S.mops'), 4004.93);
await run(`document.activeElement.blur()`);
await typeInto('mops', '4500'); await key('Escape'); await sleep(150);
expect('CR01 Escape cancels the draft', await run('S.mops'), 4004.93);
await typeInto('mops', '9999'); await key('Enter'); await sleep(150);
expect('CR01 out-of-range value rejected', await run('S.mops'), 4004.93);
await run(`document.activeElement.blur()`);
await typeInto('mops', 'RM 4,500/t'); await key('Enter'); await sleep(200);
expect('CR01 valid Enter commits', await run('S.mops'), 4500);
expect('CR04 edited MOPS is labelled as your scenario', (await text('.stage:not(.is-leaving) [data-out="mopsSub"]'))?.startsWith('per tonne · your scenario'), true);
await click('.stage:not(.is-leaving) [data-reset="mops"]'); await sleep(150);

// 3 · CR02: focus and blur without editing creates no override; OBJ1 edits still flow in
await go('decision', 0);
await run(`document.querySelector('.stage:not(.is-leaving) [data-num="dec.mops"]').focus()`); await sleep(80); await run(`document.activeElement.blur()`); await sleep(150);
expect('CR02 unchanged blur creates no override', await run('Object.keys(S.dec).length'), 0);
await go('obj1', 0); await slide('mops', 5000); await sleep(200);
expect('CR02 OBJ1 change still reaches Decision', await run('decisionControls().mops'), 5000);

// 4 · CR03: reset scopes do what they say
await go('decision', 0); await slide('dec.mops', 5100); await sleep(200);
await go('decision', 3);
await click('[data-use-objectives]'); await sleep(200);
expect('CR03 "Use the objective settings" returns to OBJ1 value', await run('decisionControls().mops'), 5000);
await click('.reset-row [data-restore]'); await sleep(200);
expect('CR03 "Restore the reviewed snapshot" restores MOPS', await run('decisionControls().mops'), 4004.93);
expect('CR03 changed indicator clears', await run(`document.getElementById('scenario').hidden`), true);
expect('Baseline blend is B20', await text('.stage:not(.is-leaving) .verdict-blend'), 'B20');

// 5 · Rule checks still match V3
await go('obj1', 0); await slide('mops', 4800); await go('obj1', 2);
expect('OBJ1 gap after diesel RM4,800', await text('.stage:not(.is-leaving) .eq-term.result strong'), '+RM 149.06/t');
await go('obj4', 2); await click('[data-switch="b30Auth"]'); await sleep(200); await click('.node[data-go="3"]'); await sleep(900);
expect('OBJ4 positive gap + approval gives B30', await text('.stage:not(.is-leaving) .verdict-blend'), 'B30');
await shot('obj4-step4-B30');
await go('decision', 0); await slide('dec.mops', 1500); await slide('dec.pme', 2100); await click('.node[data-go="1"]'); await sleep(600); await slide('dec.fund', 0);
await click('.node[data-go="3"]'); await sleep(900);
expect('Decision deep-stress case is B15', await text('.stage:not(.is-leaving) .verdict-blend'), 'B15');
await shot('decision-step4-B15');
await click('.reset-row [data-restore]'); await sleep(300);

// 6 · CR12: untested choice is neither zero nor failure; OBJ3 numbers
await go('obj3', 2); await click('[data-set="horizon"][data-val="9"]'); await sleep(200);
await click('.node[data-go="4"]'); await sleep(900);
expect('OBJ3 9-month low-oil six-month survival', await text('.stage:not(.is-leaving) .gauge strong'), '96.9%');
expect('OBJ3 answer line names B20', (await text('.stage:not(.is-leaving) [data-out="rq2Sub"]'))?.startsWith('B20 · '), true);
expect('OBJ3 saved-run label names B20', (await text('.stage:not(.is-leaving) .run-badge'))?.startsWith('Saved run · B20 · '), true);
expect('OBJ3 answer says a pass is not a move to B30', await run(`[...document.querySelectorAll('.stage:not(.is-leaving) .out .note')].some(n => n.textContent.includes('Tested on B20 only.') && n.textContent.includes('It is not a move to B30'))`), true);
await run(`set('capture', 0.33)`); await sleep(200);
expect('CR12 untested share shows "Not tested"', await text('.stage:not(.is-leaving) .gauge strong'), 'Not tested');
expect('CR12 untested share has no failure colour', await run(`document.querySelector('.stage:not(.is-leaving) .bar > i').dataset.state`), 'na');
await run(`set('capture', 1); set('horizon', '60')`);
await sleep(200);
expect('Tabs run OBJ1, money sources, fund test, OBJ4', await run(`[...document.querySelectorAll('.tab')].map(t => t.dataset.tab).join()`), 'home,obj1,obj2,obj3,obj4,decision');
expect('OBJ3 says oil price fluctuations', await run(`document.querySelector('.hero h1').textContent.includes('withstand oil price fluctuations')`), true);
expect('OBJ3 shows five oil-price cases', await run(`document.querySelectorAll('.stage:not(.is-leaving) .mini-case').length`), 5);
expect('OBJ3 crash case at the default money', await text('.stage:not(.is-leaving) .mini-case[data-val="E"] strong'), '0.0%');
expect('Money panel at the default mix', await text('[data-out="moneyYearT"]'), 'About RM 1,521 mn a year');
expect('In-place sources have no switch', await run(`[...document.querySelectorAll('.moneyin-row')].filter(r => /Export-point|Production tax/.test(r.textContent)).every(r => !r.querySelector('button, select'))`), true);
const fullNow = () => run(`document.querySelectorAll('.stage:not(.is-leaving) .gauge strong')[1].textContent`);
expect('Low oil, 5 years, default money', await fullNow(), '9.2%');
await click('.moneyin [data-switch="bslOn"]'); await sleep(250);
expect('BSL off lowers survival', await fullNow(), '3.3%');
expect('BSL off lowers the money', await text('[data-out="moneyYearT"]'), 'About RM 1,005 mn a year');
await click('.moneyin [data-switch="bslOn"]'); await sleep(250);
await run(`const el = document.querySelector('.moneyin select[data-select="governmentSeed"]'); el.value = '10000'; el.dispatchEvent(new Event('change', { bubbles: true })); set('scenario', 'B'); true`); await sleep(250);
expect('More starting money can pass the test', await text('.stage:not(.is-leaving) [data-out="rq2Head"]'), 'Passes both tests');
expect('The panel shows the same result', await text('.moneyin-result [data-out="rq2Head"]'), 'Passes both tests');
await run(`set('bslRate', 33); true`); await sleep(200);
expect('A mix with no saved run says so', await text('.stage:not(.is-leaving) .run-badge'), 'No saved run for this money mix');
await run(`set('bslRate', 25); set('governmentSeed', 1000); set('scenario', 'A'); true`); await sleep(200);
await sleep(200); await click('.stage:not(.is-leaving) .out .note [data-tab="obj4"]'); await sleep(1200);
expect('OBJ3 "See the rule" opens the Objective 4 rule step', await run('S.tab + ":" + S.step.obj4'), 'obj4:3');
expect('OBJ4 rule step says the survival answer is not a check', await run(`document.querySelector('.stage:not(.is-leaving)').textContent.includes('The Objective 3 survival answer is not one of these checks.')`), true);

// 7 · CR05: funding is labelled by period, never "money available"
await go('obj2', 3);
expect('OBJ2 money in each year at RM25/t, 100%', await text('.stage:not(.is-leaving) [data-out="moneyYear"]'), 'RM 1,521.0 mn');
expect('CR05 no "Money available" wording', await run(`!document.body.innerText.includes('Money available')`), true);

await go('obj2', 4);
expect('OBJ2 the test button sits on the starting-money step', await run(`Boolean(document.querySelector('.stage:not(.is-leaving) .stage-body [data-tab="obj3"][data-step="4"]'))`), true);
await click('.stage:not(.is-leaving) .stage-body [data-tab="obj3"]'); await sleep(900);
expect('OBJ2 the test button opens the Objective 3 answer', await run('S.tab + ":" + S.step.obj3'), 'obj3:4');

// 8 · CR10: Lottie instances settle to what is mounted
await go('decision', 3); await sleep(600);
const before = await run('lottie.getRegisteredAnimations().length');
for (let i = 0; i < 10; i++) { await click('.node[data-go="2"]'); await sleep(450); await click('.node[data-go="3"]'); await sleep(450); }
await sleep(800);
expect('CR10 Lottie registrations do not grow with navigation', await run('lottie.getRegisteredAnimations().length'), before);
expect('CR10 every registered animation is mounted', await run(`lottie.getRegisteredAnimations().every(a => a.wrapper.isConnected && !a.wrapper.closest('.is-leaving'))`), true);

// 9 · CR11: tabs are a real tablist with arrow keys
await run(`document.getElementById('tab-obj1').click(); document.getElementById('tab-obj1').focus()`); await sleep(400);
await key('ArrowRight'); await sleep(300);
expect('CR11 ArrowRight on a tab selects the next tab', await run('S.tab'), 'obj2');
expect('CR11 focus follows the selected tab', await run('document.activeElement.id'), 'tab-obj2');
expect('CR11 roving tabindex', await run(`[...document.querySelectorAll('[role=tab]')].filter(t => t.tabIndex === 0).length`), 1);
expect('CR11 panel is labelled by its tab', await run(`document.getElementById('page').getAttribute('aria-labelledby')`), 'tab-obj2');
expect('CR11 stage is not a live region', await run(`document.querySelectorAll('.stage[aria-live]').length`), 0);

// 10 · Swipe: drag the step card left to advance, with momentum
await go('obj1', 0);
for (let i = 0; i < 40 && await run("document.getElementById('fold-layer').children.length + document.querySelectorAll('.stage.is-leaving').length"); i++) await sleep(100); // start from a settled page
await run("document.querySelector('.stage:not(.is-leaving)').scrollIntoView({ block: 'center' })"); await sleep(400); // the card sits below the step hall, so bring it on screen first
const box = await run(`(() => { const r = document.querySelector('.stage:not(.is-leaving) .stage-head').getBoundingClientRect(); return [r.left + r.width * 0.7, r.top + r.height / 2]; })()`);
await run("window._sw = []; ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => window._sw.push(t[7] + Math.round(e.clientX)), { capture: true }))");
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box[0], y: box[1], button: 'left', clickCount: 1 });
for (let k = 1; k <= 8; k++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box[0] - k * 60, y: box[1] + 2, button: 'left', buttons: 1 }); await sleep(16); }
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box[0] - 480, y: box[1] + 2, button: 'left', clickCount: 1 }); await sleep(1600);
expect('Swipe left advances one step', await run('S.step.obj1'), 1);
if (checks.at(-1).startsWith('FAIL')) checks.push('INFO swipe events ' + await run('window._sw.join(" ")') + ' fold ' + await run("document.getElementById('fold-layer').children.length"));
await shot('obj1-after-swipe', false);

// Developer · CR07: a collapsed card's inputs are not reachable
const live = sel => '.stage:not(.is-leaving) ' + sel;
const cardBy = title => "[...document.querySelectorAll('.stage:not(.is-leaving) .dcard')].find(c => c.textContent.includes('" + title + "'))";
await go('obj2', 3); await sleep(500);
await click(live('[data-stack-toggle]')); await sleep(700);
expect('CR07 WPL input inert while its card is collapsed', await run("Boolean(document.querySelector('.stage:not(.is-leaving) [data-range=\"wplCpo\"]').closest('[inert]'))"), true);
await run("document.querySelector('.stage:not(.is-leaving) [data-range=\"wplCpo\"]').focus()");
expect('CR07 focus cannot land in a collapsed card', await run("document.activeElement?.dataset?.range ?? 'none'"), 'none');
await run(cardBy('WPL · baseline') + ".querySelector('[data-card-toggle]').click()"); await sleep(700);
expect('CR07 expanding the card exposes its controls', await run("!document.querySelector('.stage:not(.is-leaving) [data-range=\"wplCpo\"]').closest('[inert]')"), true);
expect('CR07 card header reports expanded', await run(cardBy('WPL · baseline') + ".querySelector('[data-card-toggle]').getAttribute('aria-expanded')"), 'true');
await shot('dev-obj2-stack-open');
// CR13: constant shown and terms reconcile
await go('obj1', 1); await click(live('[data-stack-toggle]')); await sleep(700);
const terms = await run("[...document.querySelectorAll('.stage:not(.is-leaving) .build b')].map(b => b.textContent)");
expect('CR13 build-up lists the constant', terms?.length, 5);
const val = t => { const neg = /−|-/.test(t); const n = Number(String(t).replace(/[^0-9.]/g, '')); return neg ? -n : n; };
expect('CR13 terms reconcile to fitted PME within RM 0.02', Math.abs(terms.slice(0, 4).reduce((a, t) => a + val(t), 0) - val(terms[4])) < 0.02, true);
expect('CR13 methanol from the master input', await run('S.methanol'), 1647.041175);
// CR14: VaR and CVaR have separate definitions
await go('obj3', 4); await click(live('[data-stack-toggle]')); await sleep(600);
expect('CR14 VaR labelled as the 95th-percentile requirement', await run("document.querySelector('.stage:not(.is-leaving)').textContent.includes('95th-percentile support requirement (VaR 95%)')"), true);
expect('CR14 CVaR labelled as the tail average', await run("document.querySelector('.stage:not(.is-leaving)').textContent.includes('Average support in the worst 5% of paths (CVaR 95%)')"), true);
// CR15: source inspector
await run("document.querySelector('.foot [data-prov-open]').click()"); await sleep(500);
expect('CR15 source inspector opens', await run("document.getElementById('prov').open"), true);
await run("document.querySelector('#prov [data-prov=\"rq1_monthly\"]').click()"); await sleep(400);
expect('CR15 inspector shows the query rows', await run("document.querySelectorAll('#prov .prov-rows tbody tr').length"), 196);
expect('CR15 inspector shows the snapshot fingerprint', await run("/[0-9a-f]{64}/.test(document.getElementById('prov-body').textContent)"), true);
await shot('dev-provenance', false);
await key('Escape'); await sleep(500);
expect('CR15 Escape closes the inspector', await run("document.getElementById('prov').open"), false);
// CR16: three named runs; a missing run is never replaced
await go('obj4', 4);
expect('CR16 three geopolitical choices', await run("document.querySelectorAll('.stage:not(.is-leaving) [data-set=\"geo\"]').length"), 3);
await click('[data-set="geo"][data-val="ME spike/decay"]'); await sleep(300);
expect('CR16 run label follows the choice', (await text(live('[data-out="mRun"]')))?.includes('ME spike/decay'), true);
await run("set('energy', 'Nonexistent')"); await sleep(200);
expect('CR16 missing run shows "No saved run"', await text(live('[data-out="mMean"]')), 'No saved run');
await run("set('energy', 'Baseline'); set('geo', 'Normal')");
// CR17: keyboard chart read-out and data table
await go('obj1', 0); await click(live('[data-stack-toggle]')); await sleep(600);
await run("document.querySelector('.stage:not(.is-leaving) .dcard [data-card-toggle]').click()"); await sleep(600);
await run("document.querySelector('.stage:not(.is-leaving) [data-chart]').focus()"); await sleep(200);
await key('Home'); await sleep(150);
expect('CR17 keyboard reads the first point', await text('#tip b'), '2010-01');
await key('ArrowRight'); await sleep(150);
expect('CR17 arrow key moves one point', await text('#tip b'), '2010-02');
expect('CR17 chart has a data table', await run("document.querySelectorAll('.stage:not(.is-leaving) .chart-data tbody tr').length"), 196);
await shot('dev-chart-keyboard', false);
// No "undefined" card icons (ICON.link was missing before)
await go('decision', 0); await click(live('[data-stack-toggle]')); await sleep(500);
expect('Decision detail card icons render', await run("[...document.querySelectorAll('.stage:not(.is-leaving) .dcard-ico')].filter(e => !e.querySelector('svg')).length"), 0);

// 11 · Themes
expect('Six looks offered', await run('THEME.themes.map(t => t.id).join()'), 'system,dark,bloom,tonal,citrus,mono');
expect('No "inspired by" wording in the selector', await run(`/inspired|iphone|ipad/i.test(document.getElementById('theme-pop').textContent)`), false);
for (const t of ['dark', 'bloom', 'tonal', 'citrus', 'mono']) {
  await run(`THEME.choose('${t}')`); await sleep(700);
  await shot(`look-${t}`, false);
  const looks = await run(`(() => { const g = s => getComputedStyle(document.querySelector(s)); return [g('.stage:not(.is-leaving) .btn-primary').borderRadius, g('#page .node .ring').borderRadius, g('#page .disc svg').strokeWidth].join(' | '); })()`);
  checks.push(`INFO look ${t}: button radius | ring radius | icon stroke = ${looks}`);
}
expect('Looks change shapes, not only colour', await run(`(() => { const r = []; for (const t of ['bloom', 'citrus']) { document.documentElement.dataset.theme = t; r.push(getComputedStyle(document.querySelector('#page .node .ring')).borderRadius); } document.documentElement.dataset.theme = 'mono'; return r[0] !== r[1]; })()`), true);
await run(`THEME.choose('mono')`); await sleep(300);
expect('Theme applied to the root', await run(`document.documentElement.dataset.theme`), 'mono');
await go('home'); await sleep(600); await shot('home-mono', false);
await run(`THEME.choose('dark')`); await sleep(700); await shot('home-dark', false);
await go('obj1', 0);
await run(`THEME.choose('system')`); await sleep(500);

// 12 · Phones: status stays readable, no overlap, no horizontal scroll
for (const width of [375, 320]) {
  await size(width, 800);
  await go('obj2', 3); await sleep(600);
  await shot(`mobile-${width}-obj2-compare`);
  expect(`${width}px snapshot status visible`, await run(`(() => { const s = document.querySelector('.status .status-short'); return Boolean(s && s.offsetWidth > 0); })()`), true);
  expect(`${width}px compare cells do not overflow`, await run(`[...document.querySelectorAll('table.compare tbody td, table.compare tbody th')].filter(el => el.scrollWidth > el.clientWidth + 1).length`), 0);
  expect(`${width}px no horizontal page scroll`, await run('document.documentElement.scrollWidth <= window.innerWidth'), true);
  await go('decision', 3); await sleep(600); await shot(`mobile-${width}-decision`);
  await go('home'); await sleep(900); await shot(`mobile-${width}-home`);
  expect(`${width}px journey header stays on one line`, await run(`document.querySelector('#page .story-top').offsetHeight < 40`), true);
  await run(`(() => { const s = document.querySelector('#page [data-story]'), r = s.getBoundingClientRect(), span = r.height - s.querySelector('.story-stage').clientHeight; scrollTo({ top: scrollY + r.top + 0.58 * span, behavior: 'instant' }); })()`); await sleep(1600);
  expect(`${width}px journey words fit below the chapter bar`, await run(`(() => { const b = document.querySelector('#page [data-ss="3"]').getBoundingClientRect(), r = document.querySelector('#page .story-rail').getBoundingClientRect(); return b.top >= r.bottom && b.bottom <= innerHeight + 1; })()`), true);
  expect(`${width}px journey has no horizontal scroll`, await run('document.documentElement.scrollWidth <= window.innerWidth'), true);
  await shot(`mobile-${width}-journey`, false);
  await run('window.scrollTo(0, 0)'); await sleep(600);
  expect(`${width}px home has no horizontal scroll`, await run('document.documentElement.scrollWidth <= window.innerWidth'), true);
}
await size(812, 375); await go('obj1', 0); await shot('landscape-812-obj1', false);
await size(1440);

// 13 · CR20: reduced motion followed live
await media([{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }]); await sleep(200);
expect('CR20 reduced motion picked up mid-session', await run('MOTION.reduce'), true);
await go('home'); await sleep(1000);
expect('Reduce motion makes the journey a still picture and a column of words', await run(`HOME.scene.story.still && document.querySelector('#page [data-story]').offsetHeight < innerHeight * 5`), true);
await shot('home-story-still', false);
await go('obj1', 0);
await media([{ name: 'prefers-color-scheme', value: scheme }]); await sleep(200);

// 14 · A03: dark print uses light ink on white and carries the decision record
await run(`THEME.choose('mono')`); await sleep(600);
await go('decision', 3);
await run(`window.dispatchEvent(new Event('beforeprint'))`);
await media([{ name: 'prefers-color-scheme', value: 'dark' }], 'print'); await sleep(300);
expect('A03 print stage background is white', await run(`getComputedStyle(document.querySelector('.stage:not(.is-leaving)')).backgroundColor`), 'rgb(255, 255, 255)');
expect('A03 print summary has the blend', (await text('#print-summary .ps-result'))?.includes('B20'), true);
expect('A03 print keeps the snapshot status', await run(`getComputedStyle(document.getElementById('status')).display !== 'none'`), true);
await media([{ name: 'prefers-color-scheme', value: scheme }]); await run(`THEME.choose('system')`);

// 15 · The step-card flight runs on the compositor, lands exactly on the real card and survives being interrupted
await send('Page.reload');
for (let i = 0; i < 100 && !(await run("typeof S !== 'undefined' && document.readyState === 'complete'")); i++) await sleep(100);
await size(390, 844); await sleep(900);
expect('Flight: the tap is answered first, the page is built after that frame', await run(`(() => { document.querySelector('.tab[data-tab="obj1"]').click(); return pageBuild !== null && document.querySelectorAll('#page .page').length === 0; })()`), true);
for (let i = 0; i < 100 && !(await run(`document.querySelectorAll('.morph-card').length > 0`)); i++) await sleep(20);
const flight = await run(`(() => {
  const cards = [...document.querySelectorAll('.morph-card')], all = document.getAnimations().filter(a => a.effect?.target?.closest?.('.morph-card'));
  const props = [...new Set(all.flatMap(a => a.effect.getKeyframes().flatMap(k => Object.keys(k))))].filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)).sort().join(',');
  document.querySelector('#page .page').getAnimations().forEach(a => a.finish()); // compare against the page at rest, not in mid-fold
  all.forEach(a => { a.pause(); a.currentTime = a.effect.getComputedTiming().endTime - 0.5; });
  const box = e => e.getBoundingClientRect();
  const off = cards.map((c, i) => {
    const n = document.querySelectorAll('#page .flow .node')[i]; n.classList.remove('morph-wait'); n.classList.add('morph-snap');
    const a = box(c.querySelector('.ring')), b = box(n.querySelector('.ring')); n.classList.add('morph-wait'); n.classList.remove('morph-snap');
    return Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
  });
  const moving = cards.flatMap(c => [...c.querySelectorAll('.step-art, .step-art *')]).filter(e => getComputedStyle(e).animationName !== 'none').length;
  const worst = Math.max(...off);
  all.forEach(a => a.play());
  return { cards: cards.length, props, moving, close: worst < 1, worst: Number(worst.toFixed(2)) };
})()`);
expect('Flight: every card is in the air', flight.cards, await run(`document.querySelectorAll('#page .flow .node').length`));
expect('Flight: only transform and opacity animate, so the compositor can run it', flight.props, 'opacity,transform');
expect('Flight: the flying pictures hold still', flight.moving, 0);
expect(`Flight: each copy lands on its real card (worst ${flight.worst}px)`, flight.close, true);
const cleared = `document.querySelectorAll('.morph-card, .morph-wait, .is-morphing').length + document.getElementById('fold-layer').children.length`;
for (let i = 0; i < 60 && await run(cleared); i++) await sleep(50);
expect('Flight: nothing is left behind after landing', await run(cleared), 0);
expect('Flight: the landed cards stay put, their own entrance does not replay', await run(`[...document.querySelectorAll('#page .flow .node')].flatMap(n => n.getAnimations().map(a => a.animationName)).filter(n => n === 'nodeIn').length + (getComputedStyle(document.querySelector('#page .flow .node')).opacity === '1' ? 0 : 100)`), 0);
expect('Flight: the real cards are back, with their moving pictures', await run(`getComputedStyle(document.querySelector('#page .flow .node .step-art')).visibility`), 'visible');
await run(`document.querySelector('.tab[data-tab="obj3"]').click(); document.querySelector('.tab[data-tab="obj2"]').click(); true`); // two tabs inside one frame
for (let i = 0; i < 100 && !(await run(`document.querySelectorAll('.morph-card').length > 0`)); i++) await sleep(20);
await sleep(200);
expect('Flight: two quick tabs open the last one', await run(`S.tab + document.querySelectorAll('#page .page').length`), 'obj21');
await click('.tab[data-tab="decision"]'); await sleep(300); await click('.tab[data-tab="home"]'); // change of mind in mid-air, then Home
await sleep(1500);
for (let i = 0; i < 60 && await run(cleared); i++) await sleep(50);
expect('Flight: changing tab in mid-air leaves nothing behind', await run(cleared), 0);
expect('Flight: Home opens after it', await run(`S.tab + document.querySelectorAll('#page .page').length`), 'home1');
await click('.tab[data-tab="obj1"]'); await sleep(1200);
expect('Flight: a page already seen only pops', await run(`document.querySelectorAll('.morph-card').length + (document.querySelector('#page .flow-wrap').classList.contains('morph-seen') ? 0 : 100)`), 0);
await media([{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }]); await sleep(200);
await click('.tab[data-tab="obj4"]'); await sleep(100);
expect('Flight: under Reduce motion the cards simply appear', await run(`document.querySelectorAll('.morph-card').length + (pageBuild ? 100 : 0) + (document.querySelector('#page .flow .node') ? 0 : 100)`), 0);
await media([{ name: 'prefers-color-scheme', value: scheme }]); await sleep(200);
await size(1440);

// 16 · Swiping between tabs on a phone
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await size(390, 844); await run(`window.scrollTo(0, 0); true`);
const touchSwipe = async (x0, y, dx) => {
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let k = 1; k <= 8; k++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * k / 8, y: y + 1 }] }); await sleep(16); }
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(1100);
};
const spot = sel => run(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
await go('home'); await sleep(500);
await touchSwipe(320, 500, -240);
expect('Swipe: left on Home opens OBJ1', await run('S.tab'), 'obj1');
await sleep(400); let at = await spot('#page .hero h1');
await touchSwipe(320, at[1], -240);
expect('Swipe: left on the heading opens the next tab', await run('S.tab'), 'obj2');
await sleep(400); at = await spot('#page .hero h1');
await touchSwipe(70, at[1], 240);
expect('Swipe: right on the heading goes back a tab', await run('S.tab'), 'obj1');
await sleep(400); at = await spot('#page .hero h1');
await touchSwipe(320, at[1], -40);
expect('Swipe: a small drag stays on the page and settles back', await run(`S.tab + '|' + document.querySelector('#page .page').style.transform`), 'obj1|');
at = await spot('#page .flow-wrap');
const left0 = await run(`document.querySelector('#page .flow-wrap').scrollLeft`);
await touchSwipe(320, at[1], -200);
expect('Swipe: the row of step boxes keeps its own scroll', await run(`S.tab + (document.querySelector('#page .flow-wrap').scrollLeft > ${left0})`), 'obj1true');
await run(`document.querySelector('#page .flow-wrap').scrollLeft = 0; true`);
const toCard = async () => { await run(`document.querySelector('#page .stage:not(.is-leaving) .stage-head').scrollIntoView({ block: 'center' }); true`); await sleep(300); return spot('#page .stage:not(.is-leaving) .stage-head'); };
for (let i = 0; i < 60 && !(await run(`Boolean(document.querySelector('#page .stage:not(.is-leaving) .stage-head'))`)); i++) await sleep(50);
at = await toCard();
await touchSwipe(320, at[1], -240);
expect('Swipe: left on the step card changes tab, not step', await run(`S.tab + S.step.obj1`), 'obj20');
await sleep(400); at = await toCard();
await touchSwipe(70, at[1], 240);
expect('Swipe: right on the step card changes tab', await run('S.tab'), 'obj1');
await sleep(400); at = await toCard();
await touchSwipe(384, at[1], -260);
expect('Swipe: left from close to the right edge works', await run('S.tab'), 'obj2');
await sleep(400); at = await toCard();
await touchSwipe(70, at[1], 240); await sleep(400);
await run(`document.querySelector('#page [data-next]').scrollIntoView({ block: 'center' }); true`); await sleep(300);
at = await spot('#page [data-next]');
await touchSwipe(at[0], at[1], -220);
expect('Swipe: starting on a button still changes tab and does not press it', await run(`S.tab + S.step.obj1`), 'obj20');
await go('decision', 3); await sleep(300); at = await toCard();
await touchSwipe(320, at[1], -240);
expect('Swipe: Decision now is the last tab', await run('S.tab'), 'decision');
await go('obj1', 2); await sleep(300); at = await toCard();
await touchSwipe(70, at[1], 240);
expect('Swipe: right from a later step goes back a tab', await run('S.tab'), 'home');
await send('Emulation.setTouchEmulationEnabled', { enabled: false });
await size(1440);

/* ── Number origins: the floating card ── */
{
const ntAt = needle => run(`(() => { const root = document.querySelector('.stage:not(.is-leaving)'); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const i = n.data.indexOf(${JSON.stringify(needle)}); if (i < 0 || n.parentElement.closest('[hidden], [inert]')) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + ${needle.length}); let b = r.getBoundingClientRect(); if (!b.width) continue; if (b.top < 70 || b.bottom > innerHeight) { n.parentElement.scrollIntoView({ block: 'center' }); b = r.getBoundingClientRect(); } return [b.left + b.width / 2, b.top + b.height / 2]; } return null; })()`);
const ntMouse = (x, y, type = 'mouseMoved', more = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...more });
const ntHover = async needle => { const at = await ntAt(needle); await sleep(120); await ntMouse(at[0] - 10, at[1] + 30); await sleep(30); await ntMouse(at[0], at[1]); await sleep(700); return at; };
const ntLeave = async () => { await ntMouse(4, 4); await sleep(450); };
const ntText = sel => run(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`);
await run('NUMTRACE.voice(false); true');
await go('obj1', 1);
const before = await run('JSON.stringify([S.mops, S.pme, S.fund, S.bslRate, S.capture, S.governmentSeed, S.tab, S.step])');
await ntHover('RM 4,650.94');
expect('Origins: resting on a number opens the card', await run('NUMTRACE.isOpen()'), true);
expect('Origins: the card names the number', await ntText('.nt-val'), 'RM 4,650.94/t');
expect('Origins: the workbook cell carries the ORIGIN pin', await run(`[...document.querySelectorAll('.nt-cards td.hl')].map(c => c.dataset.a).join()`), 'cell:I201');
expect('Origins: a thread runs from the number to the card', await run(`document.querySelectorAll('.nt-wire path.t').length`), 1);
const box = await run(`(() => { const a = document.querySelector('.nt-inner').getBoundingClientRect(); const b = document.querySelector('.nt-ring').getBoundingClientRect(); return { covers: !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom), inside: a.left >= 0 && a.top >= 0 && a.right <= innerWidth && a.bottom <= innerHeight }; })()`);
expect('Origins: the card does not cover the number', box.covers, false);
expect('Origins: the card stays on screen', box.inside, true);
expect('Origins: the card sits above everything', await run(`document.querySelector('.nt-panel').matches(':popover-open')`), true);
await ntLeave();
expect('Origins: leaving the number closes the card', await run('NUMTRACE.isOpen()'), false);
expect('Origins: looking changes no setting', await run('JSON.stringify([S.mops, S.pme, S.fund, S.bslRate, S.capture, S.governmentSeed, S.tab, S.step])'), before);
// the fitted sum threads three workbook cells into its terms
await run(`S.pmeMode = 'formula'; refresh(); true`); await sleep(250);
await ntHover('RM 4,628.39');
expect('Origins: the fitted cost shows its three workbook cells', await run(`[...document.querySelectorAll('.nt-cards td.hl')].map(c => c.dataset.a).join()`), 'cell:D200,cell:E201,cell:F201');
expect('Origins: threads tie each cell to its term', await run(`document.querySelectorAll('.nt-threads path.t').length`), 3);
await ntLeave();
await run(`S.pmeMode = 'latest'; refresh(); true`);
// a moved slider gets a live sum with the new value, not the guide's fixed one
await run(`S.mops = 3000; refresh(); true`); await go('obj1', 2);
await ntHover('−RM 1,650.94');
expect('Origins: after a change the sum is worked out live', (await ntText('.nt-kind')).startsWith('Worked out live'), true);
expect('Origins: the live sum uses the new diesel price', (await ntText('.nt-cards')).includes('RM 3,000.00/t'), true);
await ntLeave();
await run(`restoreSnapshot(); true`); await sleep(200);
// click keeps it, Escape closes it, moving onto the card keeps it
await go('obj2', 0);
let ntPos = await ntHover('RM 516.2 mn');
await ntMouse(ntPos[0], ntPos[1], 'mousePressed', { button: 'left', clickCount: 1, buttons: 1 }); await ntMouse(ntPos[0], ntPos[1], 'mouseReleased', { button: 'left', clickCount: 1 }); await sleep(150);
await ntLeave();
expect('Origins: a click keeps the card open', await run('NUMTRACE.isOpen()'), true);
await key('Escape'); await sleep(150);
expect('Origins: Escape closes it', await run('NUMTRACE.isOpen()'), false);
await ntHover('RM 516.2 mn');
const inner = await run(`(() => { const r = document.querySelector('.nt-inner').getBoundingClientRect(); return [r.left + 60, r.top + 60]; })()`);
await ntMouse(inner[0], inner[1]); await sleep(500);
expect('Origins: the cursor can move onto the card', await run('NUMTRACE.isOpen()'), true);
await ntLeave();
// the switch in the footer turns it off and on
await run(`document.getElementById('nt-toggle').click(); true`); await sleep(80);
await ntHover('RM 516.2 mn');
expect('Origins: the footer switch turns it off', await run('NUMTRACE.isOpen()'), false);
await ntLeave();
await run(`document.getElementById('nt-toggle').click(); true`);
// every number on every step, Detail included, has an origin
const ntWalk = `(() => { const skip = '.step-jump, .step-pill, .dstack-count, .dstack-bar, .dcard-head, .src-link, .prov-line, .tags, .light > span, .hb > span, .art, [data-art], .stage-head, .cyc > b'; const root = document.querySelector('.stage:not(.is-leaving)'); const out = { n: 0, none: [] }; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const p = n.parentElement; if (!p || p.closest(skip) || p.closest('style, script, [hidden]')) continue; for (const t of NUMTRACE.tokensIn(n.data)) { out.n++; const info = NUMTRACE.resolve(t.text, p); if (info.kind === 'unknown') out.none.push(t.text); } } return out; })()`;
const ntTabs = await run(`TABS.filter(t => t.id !== 'home').map(t => [t.id, t.steps.length])`);
let ntCount = 0; const ntNone = [];
for (const [tab, n] of ntTabs) for (let step = 0; step < n; step++) {
  await run(`goTab(${JSON.stringify(tab)}, { instant: true, step: ${step} }); true`); await sleep(120);
  const r = await run(ntWalk); ntCount += r.n; ntNone.push(...r.none.map(v => `${tab}-${step + 1} ${v}`));
}
expect(`Origins: all ${ntCount} numbers on the steps and Detail cards have an origin`, ntNone.join(', '), '');
// result words have a reason too, and each card says whether the item is on the User level
await run(`goTab('obj4', { instant: true, step: 3 }); scrollTo(0, 0); true`); await sleep(450);
const blendAt = await run(`(() => { const r = document.querySelector('.stage:not(.is-leaving) .verdict-blend'); r.scrollIntoView({ block: 'center' }); const range = document.createRange(); range.selectNodeContents(r); const b = range.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
await sleep(150); await ntMouse(blendAt[0] - 8, blendAt[1] + 24); await sleep(30); await ntMouse(blendAt[0], blendAt[1]); await sleep(700);
expect('Origins: the blend verdict has its reason', (await ntText('.nt-cards')).includes('The rule, in order'), true);
expect('Origins: it says where it is on the User level', await ntText('.nt-where'), 'Also on the User level · OBJ4 step 4');
await ntLeave();
const wordsLeft = [];
for (const [tab, n] of ntTabs) for (let step = 0; step < n; step++) {
  await run(`goTab(${JSON.stringify(tab)}, { instant: true, step: ${step} }); true`); await sleep(100);
  const r = await run(`[...document.querySelectorAll('.stage:not(.is-leaving) [data-out]')].filter(el => ['priceWord', 'dPriceWord', 'fundWord', 'dFundWord', 'approvalWord', 'dApprovalWord', 'mandate', 'dMandate', 'mandateTag', 'dMandateTag', 'reason', 'dReason', 'gapWord', 'rq2Head', 's6word', 'solword'].includes(el.dataset.out)).map(el => { const i = NUMTRACE.resolve(el.textContent.trim(), el); return i.kind === 'unknown' ? el.dataset.out : ''; }).filter(Boolean)`);
  wordsLeft.push(...r.map(v => tab + '-' + (step + 1) + ' ' + v));
}
expect('Origins: every Pass, Fail, blend and answer word has a reason', wordsLeft.join(', '), '');
await run(`goTab('obj1', { instant: true, step: 4 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('79.0');
expect('Origins: a Developer-only step says so', await ntText('.nt-where'), 'Developer level only');
await ntLeave();
// the voice: a stand-in records what would be said, because headless Chrome has no speakers
await run(`(() => { window.__said = []; const real = window.speechSynthesis; real.speak = u => { window.__said.push(u.text); u.onboundary?.({ charIndex: u.text.length / 2, charLength: 1 }); setTimeout(() => u.onend?.(), 60); }; real.cancel = () => {}; NUMTRACE.voice(true); return true; })()`);
await run(`SOUND.enable(); goTab('obj1', { instant: true, step: 0 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('RM 4,004.93'); await sleep(900);
const said = await run('window.__said');
expect('Voice: resting on a number reads the guide line aloud', said.some(t => /4,004\.93 ringgit per tonne/.test(t)), true);
expect('Voice: it reads the run of lines about this number', said.length >= 2, true);
expect('Voice: the card has the guide controls', await run(`Boolean(document.querySelector('.nt-play') && document.querySelector('.nt-rate') && document.querySelector('.nt-narr').options.length)`), true);
await ntLeave();
await run(`NUMTRACE.close(); window.__said.length = 0; S.mops = 3000; refresh(); goTab('obj1', { instant: true, step: 2 }); true`); await sleep(400);
await ntHover('−RM 1,650.94'); await sleep(900);
expect('Voice: a live sum is read with the new values', (await run('window.__said')).some(t => /3,000\.00 ringgit per tonne minus .*equals minus 1,650\.94 ringgit per tonne/.test(t)), true);
await run(`NUMTRACE.close(); restoreSnapshot(); window.__said.length = 0; true`); await ntLeave();
await run(`SOUND.disable(); goTab('obj1', { instant: true, step: 0 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('RM 4,004.93'); await sleep(600);
expect('Voice: the round mute button also silences it', (await run('window.__said')).length, 0);
await run(`document.querySelector('.nt-play').click(); true`); await sleep(500);
expect('Voice: Play still reads it when muted', (await run('window.__said')).length > 0, true);
await run(`NUMTRACE.close(); SOUND.enable(); true`); await ntLeave();
// the label says what the number really is
await run(`NUMTRACE.voice(false); goTab('obj2', { instant: true, step: 0 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('RM 20/t');
expect('Label: a saved button that is not pressed', await ntText('.nt-kind'), 'A saved choice');
await ntLeave();
await run(`goTab('obj1', { instant: true, step: 3 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('RM 1,410.5');
expect('Label: a sum at the snapshot values', await ntText('.nt-kind'), 'Worked out in the app, at the snapshot values');
await ntLeave();
await run(`goTab('obj1', { instant: true, step: 1 }); S.pmeMode = 'formula'; refresh(); true`); await sleep(400);
expect('Label: an ingredient read from the workbook', await run(`NUMTRACE.resolve('RM 4,321/t', document.querySelector('.stage:not(.is-leaving) [data-num="cpoLag"]')).kind`), 'workbook');
await run(`S.pmeMode = 'latest'; S.mops = 3000; refresh(); true`); await sleep(200);
await run(`goTab('obj1', { instant: true, step: 0 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('RM 3,000.00');
expect('Label: a value you entered', await ntText('.nt-kind'), 'Your setting');
await ntLeave();
await run(`restoreSnapshot(); goTab('obj4', { instant: true, step: 1 }); scrollTo(0, 0); true`); await sleep(400);
await ntHover('RM 0 mn');
expect('Label: a slider limit is not a result', await ntText('.nt-kind'), 'Fixed setting or target');
await ntLeave();
await run(`NUMTRACE.voice(true); true`);
// Explain: a visible button that walks every number on the step, with no hovering
await run(`goTab('obj2', { instant: true, step: 0 }); scrollTo(0, 0); window.__said.length = 0; true`); await sleep(450);
const explainAt = await run(`(() => { const r = document.getElementById('nt-explain').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; })()`);
expect('Explain: the button is on screen on an objective', explainAt[2] > 0, true);
await ntMouse(explainAt[0], explainAt[1]); await sleep(60); await ntMouse(explainAt[0], explainAt[1], 'mousePressed', { button: 'left', clickCount: 1, buttons: 1 }); await ntMouse(explainAt[0], explainAt[1], 'mouseReleased', { button: 'left', clickCount: 1 }); await sleep(250);
expect('Explain: pressing it opens the card with no hovering', await run('NUMTRACE.isOpen()'), true);
expect('Explain: it reads aloud', (await run('window.__said')).length > 0, true);
const walkAt = await run('NUMTRACE.tourAt()');
expect('Explain: it knows how many numbers are on the step', walkAt[1] >= 3, true);
await sleep(1600);
expect('Explain: it moves on by itself', (await run('NUMTRACE.tourAt()'))?.[0] > 0, true);
await run(`document.querySelector('[data-nt-next]').click(); true`); await sleep(120);
await key('Escape'); await sleep(150);
expect('Explain: Escape ends the walk', [await run('NUMTRACE.isOpen()'), await run('NUMTRACE.tourAt()')].join(), 'false,');
await run(`goTab('home', { instant: true }); true`); await sleep(500);
expect('Explain: it is hidden on Home', await run(`getComputedStyle(document.getElementById('nt-explain')).display`), 'none');
await run(`goTab('obj1', { instant: true, step: 0 }); NUMTRACE.voice(false); true`); await sleep(300);
for (const w of [1180, 390]) { await size(w); await sleep(350); const fit = await run(`(() => { const b = document.getElementById('nt-explain').getBoundingClientRect(); const t = document.querySelector('.theme').getBoundingClientRect(); return b.width > 0 && b.right <= innerWidth && t.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; })()`); expect(`Explain: the top bar still fits at ${w}px`, fit, true); }
await size(1440);
// phone: tap a number, the card is a sheet at the bottom
await size(390);
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await run(`goTab('obj2', { instant: true, step: 0 }); scrollTo(0, 0); true`); await sleep(400);
const tapAt = await ntAt('RM 516.2 mn');
await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tapAt[0], y: tapAt[1] }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(600);
expect('Origins: on a phone a tap opens it', await run('NUMTRACE.isOpen()'), true);
expect('Origins: on a phone it fits the screen width', await run(`(() => { const r = document.querySelector('.nt-inner').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()`), true);
await run('NUMTRACE.close(); true');
// an amount carried from an earlier step shows how it was built, and the pieces add up to the saved figure
const built = (tab, step, sel, token) => run(`(() => { goTab('${tab}', { instant: true, step: ${step} }); const el = document.querySelector('.stage:not(.is-leaving) ${sel}'); return el ? NUMTRACE.resolve('${token}' || el.textContent, el).cards.map(c => c.title).join('|') : 'no element'; })()`);
expect('Origins: savings show the yearly build-up', (await built('obj2', 2, '[data-out="paidSavings"]', '')).includes('Average of all the years'), true);
const worked = await run(`(() => { goTab('obj3', { instant: true, step: 0 }); const el = document.querySelector('.stage:not(.is-leaving) .stage-body'); return NUMTRACE.resolve('RM 1,000 mn', el).cards.map(c => c.title).join('|'); })()`);
expect('Origins: the worked month explains its income and its support', worked.includes('monthly income') && worked.includes('3 · Support paid that month'), true);
expect('Origins: the fund limit shows the 12 months behind the drawdown', (await built('obj4', 3, '.stage-body', 'RM 693 mn')).includes('Average of the 12 months'), true);
expect('Origins: mean cost shows its two steps', (await built('obj4', 4, '[data-out="mMean"]', '')).includes('2 · Mean cost'), true);
expect('Origins: the 95th percentile shows its two steps', (await built('obj4', 4, '[data-out="mP95"]', '')).includes('2 · 95th percentile cost'), true);
await send('Emulation.setTouchEmulationEnabled', { enabled: false });
await size(1440);
}

console.log(checks.join('\n'));
const failed = checks.filter(c => c.startsWith('FAIL')).length;
console.log(`${checks.length - failed} of ${checks.length} checks pass.`);
console.log(problems.length ? problems.join('\n') : 'No page exceptions or console errors.');
console.log(`Screenshots: ${outDir}`);
ws.close(); proc.kill();
process.exit(failed || problems.length ? 1 : 0);
