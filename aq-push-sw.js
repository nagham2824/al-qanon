// Activate updates immediately so phones do not keep an old push handler.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

// Only display notifications pointing to the same site.
self.addEventListener('push',event=>{
 let data;try{data=event.data?.json()}catch{return}
 if(!data||typeof data.title!=='string'||typeof data.path!=='string')return;
 let url;try{url=new URL(data.path,self.location.origin)}catch{return}
 if(url.origin!==self.location.origin||!/^\/(?:articles\/[0-9]+\.html|\?lang=(?:ar|nl|tr|en)#articles\?article=[0-9]+)$/.test(data.path))return;
 event.waitUntil(self.registration.showNotification(data.title.slice(0,120),{data:{url:url.href},tag:url.href}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const url=event.notification.data?.url;
 if(url&&new URL(url).origin===self.location.origin)event.waitUntil(clients.openWindow(url));
});
