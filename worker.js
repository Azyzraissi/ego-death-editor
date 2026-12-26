// Shows the beta (branch `beta`, on its own Cloudflare preview) at /beta/, so it opens inside the Home Screen app.
// Only /beta requests come here (`run_worker_first` in wrangler.jsonc); every other page is a plain static file.
const BETA = 'https://beta-ego-death-editor.raissi-aziz.workers.dev';
export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/beta') return Response.redirect(url.origin + '/beta/', 302);
    if (!url.pathname.startsWith('/beta/')) return new Response('Not found', { status: 404 });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Not allowed', { status: 405 });
    const seen = req.headers.get('if-none-match'); // lets the browser keep files that have not changed
    try { return await fetch(BETA + url.pathname.slice(5), { method: req.method, headers: seen ? { 'if-none-match': seen } : {} }); }
    catch { return new Response('The beta is not available right now.', { status: 502 }); }
  },
};
