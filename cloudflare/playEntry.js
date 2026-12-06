// Hash routes pass through the site's phone gate. A direct Battlefront address
// lands at the Worker instead. Read the actual screen before fetching the
// exported engine HTML, which contains executable code and asset references.
export const PLAY_ENTRY = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Battlefront</title></head><body>
<p id="status">Opening Battlefront…</p><a href="/#/home">Back to the site</a>
<script type="module">
  import { handheld } from '/phone.js';
  function redirectPhone() {
    if (!handheld()) return false;
    location.replace('/#/battlefront');
    return true;
  }
  async function openEngine() {
    if (redirectPhone()) return;
    try {
      const response = await fetch(location.href, { headers: { Accept: 'text/plain' } });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('text/plain')) throw new Error();
      const html = await response.text();
      if (redirectPhone()) return;
      document.open();
      document.write(html);
      document.close();
      window.addEventListener('resize', redirectPhone);
    } catch {
      document.getElementById('status').textContent = 'Battlefront could not open. Reload to try again.';
    }
  }
  openEngine();
</script></body></html>`;
