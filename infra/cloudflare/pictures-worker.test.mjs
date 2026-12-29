import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './pictures-worker.mjs';

test('only reads the two picture containers through the fixed origin', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (...args) => {
    calls.push(args);
    return new Response('image');
  };
  try {
    for (const path of ['/pictures/a.jpg', '/photograph/b.png']) {
      const response = await worker.fetch(new Request('https://images.example' + path));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Cache-Control'), 'public, max-age=3600');
      assert.equal(calls.at(-1)[0], 'https://stoweh.blob.core.windows.net' + path);
      assert.equal(calls.at(-1)[1].cf.cacheTtlByStatus['400-599'], -1);
    }
    assert.equal((await worker.fetch(new Request('https://images.example/other/a.jpg'))).status, 404);
    assert.equal((await worker.fetch(new Request('https://images.example/pictures/a.jpg?x=1'))).status, 404);
    assert.equal((await worker.fetch(new Request('https://images.example/pictures/a.jpg', { method: 'POST' }))).status, 405);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
