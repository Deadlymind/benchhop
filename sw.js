const version='benchhop-v5';
const files=[
  './','./index.html','./404.html','./style.css','./icon.svg','./park.webp','./garden.svg',
  './src/frame.mjs','./src/walk.mjs','./src/words.mjs','./app.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png','./src/app.mjs','./src/examples.mjs','./src/en.mjs','./src/paths.mjs',
  './src/route.mjs','./src/services.mjs','./src/map.mjs','./src/paint.mjs','./src/worker.mjs',
  './data/monceau.json','./data/stadtpark.json','./data/oosterpark.json'
];
self.addEventListener('install',event=>event.waitUntil(
  caches.open(version).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for (const key of await caches.keys()) if (key.startsWith('benchhop-v') && key!==version) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if (event.request.method!=='GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    return (await cache.match(event.request,{ignoreSearch:true})) || fetch(event.request);
  })());
});

