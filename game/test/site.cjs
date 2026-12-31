// Development only: a few made-up pages, so that the tests of the browser do not open a real website. Run: node site.cjs <port>
const page = (title, body) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:30px sans-serif;padding:40px;background:#f4efe4">${body}`;
const pages = {
  '/one': page('Page one', '<h1>Page one</h1><p>A made-up page.</p>'),
  '/two': page('Page two', '<h1>Page two</h1><p>Another made-up page.</p>'),
  '/in': page('Signing in', '<h1>Signed in</h1>'),
  '/pop': page('Page three', '<h1>Page three</h1><script>open("/two")</script>'),
  '/form': page('Form', '<h1>Form</h1><textarea rows="3" cols="40"></textarea><div style="height:3000px"></div>'),
  '/video': page('Video', `<button style="position:absolute;left:1000px;top:20px;width:200px;height:80px" onclick="document.title = 'Clicked'; document.querySelector('video').requestFullscreen().catch(e => { document.title = 'Refused: ' + [e.message, document.visibilityState, document.hasFocus(), screenX, screen.width].join() })">Full</button><h1>Video</h1><video width="800" height="450" muted autoplay></video><script>
    const c = Object.assign(document.createElement('canvas'), { width: 800, height: 450 }), p = c.getContext('2d'), v = document.querySelector('video');
    setInterval(() => { const t = performance.now() / 1000; p.fillStyle = 'hsl(' + t * 40 % 360 + ' 60% 45%)'; p.fillRect(0, 0, 800, 450); p.fillStyle = '#fff'; p.font = '90px sans-serif'; p.fillText(t.toFixed(1), 300 + Math.sin(t) * 200, 250) }, 33); v.srcObject = c.captureStream(30); v.play()</script>`),
};
// A sign-in that lives only until the browser closes, and one that lives a day.
require('http').createServer((q, a) => { if (q.url === '/in') a.setHeader('Set-Cookie', ['short=yes; Path=/; HttpOnly; SameSite=Lax', 'long=yes; Path=/; Max-Age=86400']); if (q.url === '/me') { a.writeHead(200, { 'Content-Type': 'text/html' }); return a.end(page('Signed in: ' + ['short', 'long'].filter(k => (q.headers.cookie ?? '').includes(k + '=yes')).join(' and '), '')) } const body = pages[q.url]; a.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' }); a.end(body ?? '') }).listen(+process.argv[2] || 8123, '127.0.0.1');
