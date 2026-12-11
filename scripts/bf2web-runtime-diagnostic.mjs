/* global window, location, crossOriginIsolated, GPUDevice, GPUAdapter */
// Public, frozen-build diagnosis only. Exit 0 means the probe completed, never renderer/release acceptance.
// MODE=baseline|vulkan node scripts/bf2web-runtime-diagnostic.mjs
// Optional DIAGNOSTIC_GPU_LIFETIME=1 changes browser prototypes; leave unset for the baseline comparison.
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const mode = process.env.MODE;
if (!['baseline', 'vulkan'].includes(mode)) throw new Error('MODE must be baseline or vulkan');
const instrument = process.env.DIAGNOSTIC_GPU_LIFETIME === '1';
const url = 'https://tilakpatell.com/battlefront/engine/r1085-2fbfc79d/?from=%2Fgalaxy%2Fhoth';
const args = ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
if (mode === 'vulkan') args.push('--use-vulkan=swiftshader', '--enable-features=Vulkan');
const parent = resolve('probe-output');
mkdirSync(parent, { recursive: true });
const out = resolve(parent, mode);
mkdirSync(out); // Exclusive fresh directory: an earlier attempt's evidence must never be overwritten.
const events = openSync(resolve(out, 'events.jsonl'), 'wx');
const started = Date.now();
let phase = 'setup', browser, page, polling, snapshotTask;
const failures = [], runtimeFailures = [], counts = { snapshots: 0, pageerrors: 0, console: 0, responseFailures: 0, requestFailures: 0 };
const metadata = {
  mode, url, build: 'r1085-2fbfc79d', engineCommit: '2fbfc79d23d9345b2b4a4c6259ef61521c4ac725', args,
  instrumentGpuLifetime: instrument, sourceCommit: process.env.GITHUB_SHA ?? null,
  sourceSha256: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version, platform: process.platform, startedAt: new Date(started).toISOString(),
  navigationTimeoutMs: 90000, observationMs: 60000, snapshotIntervalMs: 500, screenshotTimeoutMs: 10000,
};
const record = (kind, data = {}) => appendFileSync(events, JSON.stringify({ at: new Date().toISOString(), elapsedMs: Date.now() - started, phase, kind, ...data }) + '\n');
const errorText = error => String(error?.stack ?? error);
const pause = ms => new Promise(done => setTimeout(done, ms));
async function bounded(promise, ms, label) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + ' timed out')), ms); })]); }
  finally { clearTimeout(timer); }
}
const runtimeFailure = (kind, detail) => {
  const entry = { kind, detail };
  if (!runtimeFailures.some(item => JSON.stringify(item) === JSON.stringify(entry))) runtimeFailures.push(entry);
};
let latest = null, observedMs = 0, screenshot = null;
async function snapshot() {
  try {
    const state = await bounded(page.evaluate(() => {
      const r = window.__gameFrame, menu = window.__menuScene, flow = window.__playFlow;
      const copy = value => {
        if (value == null) return null;
        try { const text = JSON.stringify(value); return text.length <= 16000 ? JSON.parse(text) : { truncated: true, text: text.slice(0, 16000) }; }
        catch (error) { return { unreadable: String(error) }; }
      };
      return {
        url: location.href, isolated: crossOriginIsolated, gpu: !!navigator.gpu,
        frame: r ? { done: r.done, passed: r.passed, error: copy(r.error), threadFatal: copy(r.threadFatal), progress: r.progress, deviceRequest: copy(r.deviceRequest), adapter: copy(r.adapter), deviceLost: copy(r.deviceLost), gpuErrors: copy(r.gpuErrors), runtimeErrors: copy(r.runtimeErrors), systemTextureReadbacks: copy(r.systemTextureReadbacks), presentedFrames: r.presentedFrames ?? window.__gameFrameGpu?.presentedFrames ?? null, draws: r.draws ?? window.__gameFrameGpu?.graphics?.draws ?? null } : null,
        menu: menu ? { state: menu.state, reason: copy(menu.reason), starts: copy(menu.starts), losses: copy(menu.losses) } : null,
        flow: flow ? { state: flow.state, menuDeviceLosses: copy(flow.menuDeviceLosses), menuScene: copy(flow.bootLoads?.menuScene) } : null,
        lifetime: window.__bf2RuntimeDiagnosticEvents?.splice(0) ?? [],
      };
    }), 5000, 'runtime snapshot');
    latest = state; counts.snapshots++; record('snapshot', state);
    if (state.frame?.error) runtimeFailure('frame-error', state.frame.error);
    if (state.frame?.deviceLost) runtimeFailure('device-lost', state.frame.deviceLost);
    if (state.frame?.deviceRequest?.failed) runtimeFailure('device-request-failed', state.frame.deviceRequest);
    if (state.frame?.gpuErrors?.length) runtimeFailure('gpu-errors', state.frame.gpuErrors);
    if (state.frame?.runtimeErrors?.length) runtimeFailure('runtime-errors', state.frame.runtimeErrors);
    if (state.flow?.menuDeviceLosses?.length) runtimeFailure('menu-device-losses', state.flow.menuDeviceLosses);
    if (state.menu?.state === 'failed') runtimeFailure('menu-failed', state.menu.reason);
    for (const event of state.lifetime) record('gpu-lifetime', { event });
  } catch (error) {
    const message = errorText(error); failures.push(message); record('snapshot-error', { message });
  }
}
function requestSnapshot() {
  if (snapshotTask) return;
  snapshotTask = snapshot().finally(() => { snapshotTask = null; });
}
record('metadata', metadata);
try {
  browser = await chromium.launch({ args, timeout: 30000 });
  browser.on('disconnected', () => record('browser-disconnected'));
  metadata.browserVersion = browser.version(); record('browser', { version: metadata.browserVersion });
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', error => { counts.pageerrors++; const message = errorText(error); record('pageerror', { message }); if (phase !== 'teardown') runtimeFailure('pageerror', message); });
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type()) || /gpu|webgpu|dawn|vulkan|swiftshader|menu-scene/i.test(message.text())) {
      counts.console++; record('console', { type: message.type(), text: message.text(), location: message.location() });
    }
  });
  page.on('crash', () => { record('page-crash'); runtimeFailure('page-crash', phase); failures.push('page crashed'); });
  page.on('close', () => record('page-close'));
  page.on('requestfailed', request => { counts.requestFailures++; record('requestfailed', { url: request.url(), failure: request.failure() }); });
  page.on('response', response => { if (response.status() >= 400) { counts.responseFailures++; record('response-error', { url: response.url(), status: response.status() }); } });
  if (instrument) await page.addInitScript(() => {
    const events = window.__bf2RuntimeDiagnosticEvents = [], ids = new WeakMap(); let next = 0;
    const emit = event => { if (events.length < 500) events.push({ at: performance.now(), ...event }); };
    const frame = () => ({ progress: window.__gameFrame?.progress, error: window.__gameFrame?.error, menu: window.__menuScene?.state, flow: window.__playFlow?.state });
    const id = device => { if (!ids.has(device)) ids.set(device, ++next); return ids.get(device); };
    if (typeof GPUDevice !== 'undefined') {
      const destroy = GPUDevice.prototype.destroy;
      GPUDevice.prototype.destroy = function (...args) { emit({ kind: 'destroy', device: id(this), frame: frame(), stack: new Error('GPUDevice.destroy').stack }); return Reflect.apply(destroy, this, args); };
    }
    if (typeof GPUAdapter !== 'undefined') {
      const requestDevice = GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice = async function (...args) {
        const device = await Reflect.apply(requestDevice, this, args), deviceId = id(device);
        const info = this.info;
        emit({ kind: 'device-created', device: deviceId, adapter: { vendor: info?.vendor, architecture: info?.architecture, device: info?.device, description: info?.description, isFallbackAdapter: info?.isFallbackAdapter ?? this.isFallbackAdapter }, frame: frame() });
        device.addEventListener('uncapturederror', event => emit({ kind: 'uncapturederror', device: deviceId, message: event.error?.message, frame: frame() }));
        device.lost.then(info => emit({ kind: 'lost', device: deviceId, reason: info.reason, message: info.message, frame: frame() }), error => emit({ kind: 'lost-promise-rejected', device: deviceId, error: String(error), frame: frame() }));
        return device;
      };
    }
    window.addEventListener('unhandledrejection', event => emit({ kind: 'unhandledrejection', message: String(event.reason?.stack ?? event.reason), frame: frame() }));
  });
  phase = 'navigation'; polling = setInterval(requestSnapshot, 500);
  try {
    const response = await page.goto(url, { waitUntil: 'load', timeout: 90000 });
    metadata.navigationStatus = response?.status() ?? null;
    if (!response?.ok()) failures.push('navigation HTTP ' + metadata.navigationStatus);
    record('navigation-complete', { status: metadata.navigationStatus, url: page.url() });
  } catch (error) { const message = errorText(error); failures.push(message); record('navigation-error', { message }); }
  phase = 'observing'; const observationStarted = Date.now();
  await pause(60000); observedMs = Date.now() - observationStarted;
  clearInterval(polling); polling = null;
  if (snapshotTask) await snapshotTask;
  await snapshot();
  try { screenshot = 'page.png'; await page.screenshot({ path: resolve(out, screenshot), timeout: 10000 }); record('screenshot', { path: screenshot }); }
  catch (error) { screenshot = null; const message = errorText(error); failures.push(message); record('screenshot-error', { message }); }
} catch (error) { const message = errorText(error); failures.push(message); record('probe-error', { message }); }
finally {
  clearInterval(polling);
  if (snapshotTask) await snapshotTask;
  phase = 'teardown';
  try { if (browser) await bounded(browser.close(), 10000, 'browser close'); }
  catch (error) { const message = errorText(error); failures.push(message); record('close-error', { message }); }
  const summary = {
    ...metadata, finishedAt: new Date().toISOString(), observedMs, counts, screenshot,
    probeComplete: failures.length === 0 && observedMs >= 60000,
    runtimeVerdict: runtimeFailures.length ? 'failure-observed' : 'no-failure-observed-in-bounded-probe',
    rendererPassed: false, releaseAccepted: false, failures, runtimeFailures, latest,
  };
  writeFileSync(resolve(out, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  record('probe-complete', { probeComplete: summary.probeComplete, runtimeVerdict: summary.runtimeVerdict }); closeSync(events);
  console.log(JSON.stringify({ output: out, probeComplete: summary.probeComplete, runtimeVerdict: summary.runtimeVerdict, rendererPassed: false, releaseAccepted: false }));
  process.exitCode = summary.probeComplete ? 0 : 1;
}
