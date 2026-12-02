// Deterministic frame renderer: serves ./ over http, loads src/index.html,
// calls window.renderFrame(t) per frame and pipes JPEG frames into ffmpeg.
const http = require('http'), fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');
const ROOT = __dirname;
const FPS = +(process.env.FPS || 30), DUR = +(process.env.DUR || 60);
const START = +(process.env.START || 0), END = +(process.env.END || DUR);
const OUT = process.env.OUT || 'build/video_noaudio.mp4';
const W = +(process.env.W || 1080), H = +(process.env.H || 1920);
const STILLS = process.env.STILLS; // comma list of times -> png stills
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => { console.log('[pageerror]', e.message, e.stack); process.exit(1); });
  await page.goto(`http://localhost:${port}/src/index.html?w=${W}&h=${H}${process.env.DBG ? '&dbg=' + process.env.DBG : ''}${process.env.QS || ''}`);
  await page.waitForFunction('window.ready === true', null, { timeout: 120000 });
  fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
  if (STILLS) {
    for (const t of STILLS.split(',').map(Number)) {
      const b64 = await page.evaluate(t => window.renderFrame(t, 'image/png'), t);
      fs.writeFileSync(path.join(ROOT, 'build', `still_${t.toFixed(2)}.png`), Buffer.from(b64, 'base64'));
      console.log('still', t);
    }
    await browser.close(); server.close(); return;
  }
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
  const f0 = Math.round(START * FPS), f1 = Math.round(END * FPS);
  const t0 = Date.now();
  for (let f = f0; f < f1; f++) {
    const b64 = await page.evaluate(t => window.renderFrame(t, 'image/jpeg'), f / FPS);
    if (!ff.stdin.write(Buffer.from(b64, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    if (f % 30 === 0) console.log(`frame ${f}/${f1} ${((Date.now() - t0) / (f - f0 + 1)).toFixed(0)}ms/f`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  await browser.close(); server.close();
});
