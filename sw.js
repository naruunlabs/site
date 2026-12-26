self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(a=>Promise.all(a.map(k=>caches.delete(k)))).then(()=>self.registration.unregister())));
