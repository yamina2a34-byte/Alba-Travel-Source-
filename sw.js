const CACHE_NAME = 'alba-travel-shell-v29';
const SHELL = ['./index.html', './assets/alba.css?v=29', './assets/alba.js?v=29', './assets/alba-assistant.js?v=29', './assets/alba-finish.js?v=29', './manifest.webmanifest', './icon-192.png', './icon-512.png', './assets/vendor/tailwind.css?v=26', './assets/vendor/fonts.css?v=26', './assets/vendor/leaflet.css?v=26', './assets/vendor/leaflet.js?v=26', './assets/vendor/supabase.js?v=26', './assets/vendor/lucide.js?v=26', './assets/vendor/fonts/bodoni-moda-latin-400-normal.woff2', './assets/vendor/fonts/inter-latin-400-normal.woff2', './assets/vendor/fonts/bodoni-moda-latin-500-normal.woff2', './assets/vendor/fonts/inter-latin-700-normal.woff2', './assets/vendor/fonts/inter-latin-500-normal.woff2', './assets/vendor/fonts/bodoni-moda-latin-600-normal.woff2', './assets/vendor/fonts/inter-latin-600-normal.woff2', './assets/vendor/images/marker-icon-2x.png', './assets/vendor/images/marker-icon.png', './assets/vendor/images/layers-2x.png', './assets/vendor/images/layers.png', './assets/vendor/images/marker-shadow.png'];

self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    // Delete only prior ALBA app-shell caches; never touch storage, other caches or databases.
    await Promise.all(keys.filter(key=>key.startsWith('alba-travel-shell-')&&key!==CACHE_NAME).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  const shellUrl=new URL('./index.html',self.registration.scope);
  if(req.mode==='navigate' && url.origin===self.location.origin){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE_NAME);
      try {
        const response=await fetch(req);
        if(response.ok && response.headers.get('content-type')?.includes('text/html')){
          // Avoid saving invitation/auth callbacks or a different route as the app's home.
          if(url.pathname===shellUrl.pathname || url.pathname===new URL('./',self.registration.scope).pathname) await cache.put(shellUrl,response.clone());
          return response;
        }
        return (await cache.match(shellUrl))||response;
      }catch(e){return (await cache.match(shellUrl))||Response.error();}
    })());
    return;
  }
  const isAppAsset = url.origin===self.location.origin && /\/(assets\/|icon-\d+\.png$|manifest\.webmanifest$)/.test(url.pathname);
  const isDependency = ['cdn.tailwindcss.com','cdn.jsdelivr.net','unpkg.com','fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname);
  // Do not cache Supabase responses, uploads, private documents, map tiles or routing requests.
  if(!isAppAsset&&!isDependency)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const cached=await cache.match(req);
    if(cached)return cached;
    try{
      const response=await fetch(req);
      if(response.ok||response.type==='opaque')await cache.put(req,response.clone());
      return response;
    }catch(e){return Response.error();}
  })());
});
self.addEventListener('push', event => {
  let data={};
  try { data=event.data?event.data.json():{}; }catch(_){}
  event.waitUntil(self.registration.showNotification(data.title||'ALBA · Rappel de voyage',{
    body:data.body||'Un rappel pour ton voyage est arrivé.',
    icon:'./icon-192.png',badge:'./icon-192.png',tag:data.tag||'alba-trip-reminder',
    data:{url:data.url||'./'}
  }));
});
self.addEventListener('notificationclick', event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const existing=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(client=>'focus' in client);
    if(existing)return existing.focus();
    let url=new URL(event.notification.data?.url||'./',self.registration.scope);
    if(url.origin!==self.location.origin)url=new URL('./',self.registration.scope);
    return self.clients.openWindow(url.href);
  })());
});
