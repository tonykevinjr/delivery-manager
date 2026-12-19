const CACHE='delivery-manager-v0.25.6';
const ASSETS=['./counter-history.js?v=0.25.6','./dispatch.css?v=0.25.6','./scan-enhance.js?v=0.25.6','./dispatch-tools.js?v=0.25.6','./ticket-tips.js?v=0.25.6','./counter-tools.js?v=0.25.6','./admin.js?v=0.25.6','./admin.html','./order-care.js?v=0.25.6','./driver-schedule.js?v=0.25.6','./manager-drivers.js?v=0.25.6','./dispatch.js?v=0.25.6','./manager.js?v=0.25.6','./manager.html','./shift-tools.js?v=0.25.6','./oil.js?v=0.25.6','./batch-priority.js?v=0.25.6','./workflow.js?v=0.25.6','./local-route.js?v=0.25.6','./catering-share.js?v=0.25.6','./cloud-scan.js?v=0.25.6','./field-tools.js?v=0.25.6','./photo-tools.js?v=0.25.6','./scanner-ui.js?v=0.25.6','./business-model.js?v=0.25.6','./business-report.js?v=0.25.6','./cost-model.js?v=0.25.6','./cost-lab.js?v=0.25.6','./','./index.html','./style.css?v=0.25.6','./app.js?v=0.25.6','./domain.js?v=0.25.6','./demo.js?v=0.25.6','./storage.js?v=0.25.6','./updates.js?v=0.25.6','./config.js?v=0.25.6','./icon.svg','./bag-icon-180-v2.png','./bag-icon-192-v2.png','./bag-icon-512-v2.png','./manifest.webmanifest','./scan.js?v=0.25.6','./push.js?v=0.25.6','./analytics.js?v=0.25.6','./report-charts.js?v=0.25.6'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 for(const path of ASSETS){const request=new Request(new URL(path,self.registration.scope),{cache:'reload'}),response=await fetch(request);if(!response.ok)throw Error('App download failed');await cache.put(request,response);}
 // All app data is persisted independently. Take over requests without reloading any open form.
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Retain the previous app caches for older open pages. Never touch IndexedDB.
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
 event.respondWith((async()=>{
  if((url.pathname.includes('/vendor/ocr/')||url.pathname.endsWith('/data/seattle-addresses.json'))){const cached=await caches.match(request);if(cached)return cached;}
  try{const response=await fetch(request,{cache:'no-store'});if(response.ok){if((url.pathname.includes('/vendor/ocr/')||url.pathname.endsWith('/data/seattle-addresses.json'))){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}return response;}}catch{}
  const cache=await caches.open(CACHE),cached=await cache.match(request);
  if(cached)return cached;
  if(request.mode==='navigate')return await cache.match(new URL('index.html',self.registration.scope));
  const previous=await caches.match(request);return previous||Response.error();
 })());
});

self.addEventListener('push',event=>event.waitUntil((async()=>{
 let data;try{data=event.data?.json()||{};}catch{data={};}
 const test=!!data.test,run=data.kind==='run',dispatch=data.kind==='dispatch',mode=dispatch&&data.url?.includes('demo=1')?'test':'live';
 await self.registration.showNotification(dispatch?(data.title==='An order is ready'?'An order is ready':mode==='test'?'Test dispatch update from Mike':'Dispatch update from Mike'):test?'Convey test':run?'Back at the restaurant?':'Remember to finish your shift',{
 body:dispatch?(data.title==='An order is ready'?'An order has been marked ready. Open Convey to check it.':'Open Convey to receive Mike’s update.'):test?'Lock-screen reminders are connected.':run?'Your deliveries are complete. When you’re back, open Convey and tap End Run.':'Record your ending mileage and prepare Mike’s report. Still working? Open the app to snooze.',
 icon:new URL('bag-icon-192-v2.png',self.registration.scope).href,badge:new URL('bag-icon-192-v2.png',self.registration.scope).href,
 tag:dispatch?'delivery-manager-dispatch-'+mode+(data.noticeId?'-ready-'+data.noticeId:''):test?'delivery-manager-test':run?'delivery-manager-run':'delivery-manager-eos',
 data:{url:new URL(dispatch?(mode==='test'?'?demo=1&notification=dispatch':'?notification=dispatch'):run?'?notification=run':'?notification=eos',self.registration.scope).href,kind:dispatch?'dispatch':run?'run':'eos',mode}});
})()));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{
 const data=event.notification.data||{},windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 for(const client of windows)if(client.url.startsWith(self.registration.scope)){if(data.kind==='dispatch'&&(new URL(client.url).searchParams.get('demo')==='1')!==(data.mode==='test'))continue;await client.focus();client.postMessage({type:data.kind==='dispatch'?'open-dispatch':data.kind==='run'?'open-run':'open-eos',mode:data.mode});return;}
 await self.clients.openWindow(data.url||new URL('?notification=eos',self.registration.scope).href);
})());});
