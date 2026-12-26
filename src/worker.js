// azyz.dev shows the under-construction page; every other host gets the editor.
const HOME = 'azyz.dev';

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== HOME) return env.ASSETS.fetch(request);
    if (url.pathname !== '/') return Response.redirect(new URL('/', url).href, 302);
    return env.ASSETS.fetch(new Request(new URL('/soon/', url), request));
  },
};
