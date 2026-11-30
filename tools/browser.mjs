// tools/browser.mjs — runs a test scenario in a headless Edge (no window),
// at phone size (360 × 780), and prints what the scenario logs.
//
//   node tools/browser.mjs <scenario.mjs> <folder for screenshots> <profile folder>
//
// The scenario file exports a default async function that gets helpers:
//   go(url, waitMs)     open a page and wait
//   evaluate(js)        run JavaScript in the page, returns the result
//                       (or "EVAL ERROR: …")
//   send(method, args)  any DevTools command (e.g. Network.emulateNetworkConditions)
//   shot(name)          save a screenshot as <folder>/<name>
//   sleep(ms)
// The profile folder keeps the browser's storage between runs (delete it
// for a fresh phone). Console messages and page errors are printed too.
// Needs Node 22 (built-in WebSocket) and Microsoft Edge.

import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const [scenarioArg, outDir = '.', profileDir = './.browser-profile'] = process.argv.slice(2);
if (!scenarioArg) {
  console.log('Usage: node tools/browser.mjs <scenario.mjs> [screenshot folder] [profile folder]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const edge = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(profileDir)}`,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=360,780', 'about:blank'
], { stdio: 'ignore' });

// Wait for the browser and find its page
let pageUrl = null;
for (let i = 0; i < 50 && !pageUrl; i += 1) {
  await sleep(200);
  try {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    pageUrl = (targets.find((target) => target.type === 'page') || {}).webSocketDebuggerUrl;
  } catch { /* not ready yet */ }
}
if (!pageUrl) {
  console.log('Edge did not start');
  edge.kill();
  process.exit(1);
}

const ws = new WebSocket(pageUrl);
await new Promise((ready) => ws.addEventListener('open', ready));
let lastId = 0;
const waiting = new Map();
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && waiting.has(message.id)) {
    waiting.get(message.id)(message);
    waiting.delete(message.id);
    return;
  }
  if (message.method === 'Runtime.consoleAPICalled') {
    const text = message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ');
    console.log(`[console.${message.params.type}] ${text}`);
  } else if (message.method === 'Log.entryAdded') {
    const { level, text, url } = message.params.entry;
    console.log(`[log.${level}] ${text} ${url || ''}`);
  } else if (message.method === 'Runtime.exceptionThrown') {
    console.log('[page error] ' + (message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text));
  }
});

function send(method, params = {}) {
  const id = ++lastId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((done) => waiting.set(id, (message) => done(message.result ?? message)));
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) return 'EVAL ERROR: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result ? result.result.value : undefined;
}

async function shot(name) {
  const result = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(outDir, name), Buffer.from(result.data, 'base64'));
  console.log('screenshot ' + name);
}

async function go(url, wait = 2000) {
  await send('Page.navigate', { url });
  await sleep(wait);
}

await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
// A headless page counts as "hidden", which slows timers: keep it in front
await send('Page.bringToFront');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });

try {
  const scenarioUrl = /^file:|^[a-z]:\//i.test(scenarioArg) && scenarioArg.startsWith('file:') ? scenarioArg : pathToFileURL(resolve(scenarioArg)).href;
  const { default: scenario } = await import(scenarioUrl);
  await scenario({ go, evaluate, send, shot, sleep });
} catch (error) {
  console.log('SCENARIO ERROR: ' + (error.stack || error));
} finally {
  // Edge starts several processes: close the browser, then stop the whole
  // group (on Windows edge.kill() would only stop the first one)
  try {
    await Promise.race([send('Browser.close'), sleep(1000)]);
  } catch { /* already closed */ }
  try { ws.close(); } catch { /* already closed */ }
  await sleep(300);
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
  else edge.kill();
  await sleep(500);
  process.exit(0);
}
