"use client";
import { useEffect } from "react";

/** Servis çalışanını kaydeder; temizle=true ise (giriş sayfası) önceki kullanıcının sakladığı sayfaları siler */
export function SwKayit({ temizle }: { temizle?: boolean }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Geliştirme modu: servis çalışanı kullanılmaz; eskisi varsa kaldır ve önbelleği sil (eski kod gelmesin)
      navigator.serviceWorker.getRegistrations().then((l) => l.forEach((r) => r.unregister())).catch(() => {});
      if ("caches" in window) caches.keys().then((ks) => ks.filter((k) => k.startsWith("erp-")).forEach((k) => caches.delete(k))).catch(() => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js").then((r) => {
      if (temizle) (r.active ?? r.waiting ?? r.installing)?.postMessage("onbellek-temizle");
    }).catch(() => {});
    if (temizle && "caches" in window) {
      // Önceki kullanıcının sayfalarını sil; "internet yok" sayfası kalsın
      caches.keys().then(async (ks) => {
        for (const k of ks.filter((x) => x.startsWith("erp-sayfalar"))) {
          const c = await caches.open(k);
          for (const r of await c.keys()) if (new URL(r.url).pathname !== "/cevrimdisi") await c.delete(r);
        }
      }).catch(() => {});
    }
  }, [temizle]);
  return null;
}
