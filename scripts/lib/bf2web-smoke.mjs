// Only known optional frontend resources may be absent during the publication smoke check.
export const optionalPlayPath = (pathname) => /^\/profile\//.test(pathname) ||
  /^\/(?:battlefront\/engine\/[A-Za-z0-9._-]+\/)?ui-data\/backdrop\//.test(pathname);

// Observe the visitor's page until the caller deliberately closes its browser.
// Closing Chromium can reject outstanding GPU requests. Keep those diagnostics,
// separately from errors while the page was being checked. No error text is
// exempted: the same error before close always fails, as does close itself failing.
export function observeSmokePage(page, { now = Date.now } = {}) {
  const failures = [], diagnostics = [], started = now();
  let phase = 'observing';
  const record = (kind, message, stack, mustFail = false) => {
    diagnostics.push({ phase, elapsedMs: now() - started, kind, message, ...(stack ? { stack } : {}) });
    if (phase === 'observing' || mustFail) failures.push(message);
  };
  const response = (r) => {
    const path = new URL(r.url()).pathname;
    if (r.status() >= 400 && !optionalPlayPath(path)) record('response', `${r.status()} ${path}`);
  };
  const pageError = (error) => record('pageerror', `page error: ${error.message.slice(0, 200)}`, error.stack);
  page.on('response', response);
  page.on('pageerror', pageError);
  return {
    failures,
    diagnostics,
    async close(browser) {
      // No await between this boundary and the action causing teardown.
      phase = 'teardown';
      try {
        await browser.close();
      } catch (error) {
        record('closeerror', `browser close: ${String(error?.message ?? error).split('\n')[0]}`, error?.stack, true);
      } finally {
        page.off('response', response);
        page.off('pageerror', pageError);
      }
    },
  };
}
