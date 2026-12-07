"use client";
/**
 * Çevrimdışı kayıt kuyruğu (IndexedDB). İnternet yokken gönderilen saha formları
 * burada bekler; internet gelince /api/sync/push ile sırayla gönderilir.
 * Her kaydın istemciMutasyonId'si vardır → sunucu aynı kaydı iki kez uygulamaz.
 */
export interface KuyrukKaydi {
  id: string;            // istemciMutasyonId
  eylem: string;         // sunucu tarafı kayıt defterindeki ad (ör. "puantajKaydet")
  etiket: string;        // kullanıcıya gösterilecek açıklama
  girdiler: [string, string][];
  zaman: number;
  hata?: string;         // sunucu reddettiyse nedeni
}

const DB = "erp-cevrimdisi", DEPO = "kuyruk", OLAY = "erp-kuyruk-degisti";

function ac(): Promise<IDBDatabase> {
  return new Promise((coz, red) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(DEPO, { keyPath: "id" });
    r.onsuccess = () => coz(r.result);
    r.onerror = () => red(r.error);
  });
}

async function islem<T>(mod: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await ac();
  return new Promise((coz, red) => {
    const t = db.transaction(DEPO, mod);
    const r = fn(t.objectStore(DEPO));
    t.oncomplete = () => coz(r.result);
    t.onerror = () => red(t.error);
  });
}

const haberVer = () => window.dispatchEvent(new Event(OLAY));
export const kuyrukOlayi = OLAY;

export async function kuyrugaEkle(eylem: string, etiket: string, fd: FormData) {
  const girdiler: [string, string][] = [];
  for (const [k, v] of fd.entries()) if (typeof v === "string" && !k.startsWith("$ACTION")) girdiler.push([k, v]);
  const kayit: KuyrukKaydi = { id: crypto.randomUUID(), eylem, etiket, girdiler, zaman: Date.now() };
  await islem("readwrite", (s) => s.put(kayit));
  haberVer();
  return kayit;
}

export const kuyrukListesi = () => islem<KuyrukKaydi[]>("readonly", (s) => s.getAll() as IDBRequest<KuyrukKaydi[]>).then((l) => l.sort((a, b) => a.zaman - b.zaman));
export const kuyruktanSil = async (id: string) => { await islem("readwrite", (s) => s.delete(id)); haberVer(); };
export const kuyrukGuncelle = async (k: KuyrukKaydi) => { await islem("readwrite", (s) => s.put(k)); haberVer(); };

export function cihazId() {
  try {
    let id = localStorage.getItem("erp-cihaz");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("erp-cihaz", id); }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

let calisiyor = false;
/** Kuyruğu sırayla gönderir. Ağ hatasında durur (sonra yeniden denenir). */
export async function kuyruguGonder(): Promise<{ gonderilen: number; reddedilen: number }> {
  if (calisiyor || !navigator.onLine) return { gonderilen: 0, reddedilen: 0 };
  calisiyor = true;
  let gonderilen = 0, reddedilen = 0;
  try {
    for (const k of await kuyrukListesi()) {
      if (k.hata) continue; // reddedilenler kullanıcı silene kadar bekler
      let r: Response;
      try {
        r = await fetch("/api/sync/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ istemciMutasyonId: k.id, eylem: k.eylem, girdiler: k.girdiler, istemciZamani: k.zaman, cihazId: cihazId() }) });
      } catch {
        break; // ağ yine yok
      }
      if (r.status === 401) break; // oturum düşmüş: kullanıcı giriş yapınca devam
      const j = await r.json().catch(() => ({ ok: false, mesaj: "Sunucu yanıtı okunamadı." }));
      if (r.ok && j.ok) { await kuyruktanSil(k.id); gonderilen++; }
      else { await kuyrukGuncelle({ ...k, hata: j.mesaj ?? `Sunucu hatası (${r.status})` }); reddedilen++; }
    }
  } finally {
    calisiyor = false;
  }
  return { gonderilen, reddedilen };
}
