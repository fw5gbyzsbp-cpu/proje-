/* Kalibre servis çalışanı
 * - /_next/static: önce önbellek (sürümlü dosyalar)
 * - Sayfalar (HTML ve RSC): önce ağ, ağ yoksa son kaydedilen hali, o da yoksa /cevrimdisi
 * - /api ve POST istekleri (kayıtlar) önbelleğe ALINMAZ; çevrimdışı kayıtlar uygulamadaki kuyrukta bekler
 */
const SURUM = "v4";
const STATIK = `erp-statik-${SURUM}`;
const SAYFA = `erp-sayfalar-${SURUM}`;
const CEVRIMDISI = "/cevrimdisi";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SAYFA).then((c) => c.addAll([CEVRIMDISI, "/manifest.webmanifest", "/icons/ikon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("erp-") && ![STATIK, SAYFA].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

/** Çıkışta önceki kullanıcının sayfalarını sil ("internet yok" sayfası kalır) */
async function sayfalariTemizle() {
  const c = await caches.open(SAYFA);
  for (const r of await c.keys()) if (new URL(r.url).pathname !== CEVRIMDISI) await c.delete(r);
}

self.addEventListener("message", (e) => {
  if (e.data === "onbellek-temizle") e.waitUntil(sayfalariTemizle());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/giris")) return;

  // Yalnızca adında sürüm parmak izi olan dosyalar (üretim derlemesi) "önce önbellek":
  // geliştirme modunda dosya adları değişmez, eski kodu vermemek için onlara hiç dokunulmaz.
  const parmakIzli = /[-./][0-9a-f]{8,}\.(js|css|woff2?)$/.test(url.pathname) || url.pathname.startsWith("/_next/static/media/");
  if ((url.pathname.startsWith("/_next/static/") && parmakIzli) || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/marka/")) {
    e.respondWith(caches.open(STATIK).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) { const kopya = r.clone(); e.waitUntil(c.put(req, kopya)); } return r; })));
    return;
  }
  if (url.pathname.startsWith("/_next/")) return; // geliştirme dosyaları, HMR: doğrudan ağ

  const sayfaMi = req.mode === "navigate" || req.headers.get("RSC") === "1" || (req.headers.get("accept") || "").includes("text/html");
  if (!sayfaMi) return;
  e.respondWith(
    fetch(req)
      .then((r) => {
        // Yalnızca başarılı ve yönlendirme olmayan yanıtları sakla.
        // Kopya HEMEN alınmalı: yanıt tarayıcıya verildikten sonra gövdesi okunmuş olur.
        if (r.ok && !r.redirected && r.type === "basic") {
          const kopya = r.clone();
          e.waitUntil(caches.open(SAYFA).then((c) => c.put(req, kopya)));
        }
        return r;
      })
      .catch(async () => {
        const c = await caches.open(SAYFA);
        const kayitli = await c.match(req, { ignoreVary: true });
        if (kayitli) return kayitli;
        if (req.mode === "navigate") return (await c.match(CEVRIMDISI)) || Response.error();
        return Response.error();
      }),
  );
});
