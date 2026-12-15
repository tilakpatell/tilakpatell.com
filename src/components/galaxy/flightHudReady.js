// Both faces first appear with the flight instruments. Use the page’s
// actual font set so showing the HUD reuses the decoded faces.
export function flightHudReady(fonts = globalThis.document?.fonts) {
  return Promise.allSettled([400, 500].map((weight) => fonts?.load(`${weight} 16px "BF Univers Condensed"`)));
}
