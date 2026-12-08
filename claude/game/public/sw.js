// 离线缓存（Service Worker）：图片下载过一次就存在手机里，第二次打开不用再下。
// - 图片 / 音频：先用缓存（秒出），后台再问一次服务器有没有更新（没变时只回一个很小的 304），有更新下次生效
// - 网页、JS、CSS、剧本：先走网络，保证拿到最新版本、不会新旧代码混用；断网时才用缓存
// - /api/ 和别的网站（Render 上的 AI）不经过这里
// 想让所有人强制清掉旧缓存：把 VER 改一下（比如 v2）
const VER = 'v1';
const CODE = 'xd-code-' + VER, MEDIA = 'xd-media-' + VER;
const MEDIA_RE = /\.(webp|png|jpe?g|gif|svg|mp3|ogg|m4a|wav|woff2?)$/i;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('xd-') && k !== CODE && k !== MEDIA) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  if (MEDIA_RE.test(url.pathname)) e.respondWith(media(e, req));
  else e.respondWith(code(req, url));
});

// 同一次运行里每张图只回服务器确认一次，免得预加载时反复请求
const checked = new Set();
async function media(e, req) {
  const c = await caches.open(MEDIA);
  const hit = await c.match(req, { ignoreSearch: true });
  const refresh = () => fetch(req).then(r => { if (r.ok) c.put(req.url.split('?')[0], r.clone()); return r; });
  if (hit) {
    if (!checked.has(req.url)) { checked.add(req.url); e.waitUntil(refresh().catch(() => {})); }
    return hit;
  }
  checked.add(req.url);
  return refresh();
}

async function code(req, url) {
  const c = await caches.open(CODE);
  const key = url.origin + url.pathname;   // 剧本请求带 ?v=时间戳：按路径存，只留一份
  try {
    const r = await fetch(req);
    if (r.ok) c.put(key, r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(key) || (req.mode === 'navigate' && await c.match(new URL('./', self.location).href));
    if (hit) return hit;
    throw err;
  }
}
