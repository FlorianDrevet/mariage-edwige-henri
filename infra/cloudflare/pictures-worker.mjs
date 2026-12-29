const origin = 'https://stoweh.blob.core.windows.net';
const types = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', heif: 'image/heif' };

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    if (url.search || !/^\/(pictures|photograph)\/.+/.test(url.pathname)) return new Response(null, { status: 404 });

    const response = await fetch(origin + url.pathname, {
      method: request.method,
      redirect: 'error',
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '400-599': -1 } }
    });
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    if (response.ok) {
      const type = types[url.pathname.split('.').pop().toLowerCase()];
      headers.set('Content-Type', type || 'application/octet-stream');
      if (!type) headers.set('Content-Disposition', 'attachment');
      headers.set('Cache-Control', 'public, max-age=3600');
    }
    return new Response(response.body, { status: response.status, headers });
  }
};
