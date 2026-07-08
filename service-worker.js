/* Signal Rouge / Vert — service worker (web push)
   Reçoit un push (sans payload), récupère la couleur auprès du relais,
   puis affiche une notification. iOS déclenche la vibration/son du système. */
"use strict";

// ⚠️ Remplace par l'URL de ton Worker Cloudflare (sans slash final)
var PUSH_RELAY = "https://rec-push2.canal7-electros.workers.dev";

self.addEventListener("install", function(e){ self.skipWaiting(); });
self.addEventListener("activate", function(e){ e.waitUntil(self.clients.claim()); });

function withTimeout(promise, ms){
  return Promise.race([ promise, new Promise(function(_,rej){ setTimeout(function(){ rej(new Error("timeout")); }, ms); }) ]);
}

async function fetchColor(){
  try {
    var sub = await self.registration.pushManager.getSubscription();
    if(!sub) return null;
    var url = PUSH_RELAY + "/color?e=" + encodeURIComponent(sub.endpoint);
    for(var i=0;i<2;i++){                 // 1 petit retry (cohérence KV)
      try {
        var r = await withTimeout(fetch(url, { cache:"no-store" }), 2500);
        if(r.ok){ var t = (await r.text()).trim(); if(t) return t; }
      } catch(e){}
      await new Promise(function(res){ setTimeout(res, 300); });
    }
  } catch(e){}
  return null;
}

// Préférence « son coupé » écrite par la page (via Cache Storage, lisible même app fermée)
async function isSilent(){
  try {
    var c = await caches.open("rv-prefs");
    var r = await c.match("silent-pref");
    if(r){ return (await r.text()) === "1"; }
  } catch(e){}
  return false;
}

self.addEventListener("push", function(event){
  event.waitUntil((async function(){
    var color = await fetchColor();
    // repli éventuel si un jour le push transporte un payload
    if(!color && event.data){ try { color = event.data.text().trim(); } catch(e){} }

    var red = color === "red", green = color === "green";
    // Icône pleine rouge/verte + message dans le titre (pas de carré, pas de corps de texte).
    var title = red ? "🟥 ÇA TOURNE" : green ? "🟩 C'EST COUPÉ" : "Signal";
    var iconName = red ? "icon-red.png" : green ? "icon-green.png" : "icon-192.png";
    var icon  = self.registration.scope + iconName;
    var silent = await isSilent();

    await self.registration.showNotification(title, {
      body: "",
      icon: icon,
      badge: icon,
      silent: silent,            // « Son des notifs » coupé côté écran -> notification muette
      tag: "rv-" + Date.now(),   // identifiant unique -> re-sonne/vibre à chaque signal
      data: { color: color, url: self.registration.scope }
    });
  })());
});

self.addEventListener("notificationclick", function(event){
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async function(){
    var all = await self.clients.matchAll({ type:"window", includeUncontrolled:true });
    for(var i=0;i<all.length;i++){ if("focus" in all[i]) return all[i].focus(); }
    if(self.clients.openWindow) return self.clients.openWindow(target);
  })());
});
