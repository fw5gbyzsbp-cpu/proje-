"use client";
import { useRef, useState, useTransition } from "react";
import { MessageCircle, Printer, Send, X } from "lucide-react";
import { aliciListesi, raporGonder, type Alici } from "@/modules/rapor/gonderim";
import { butonSinifi, clsx } from "./ui";

interface Icerik { href: string; baslik: string; altBaslik: string; ozet: string[] }

const temiz = (s?: string | null) => (s ?? "").replace(/\s+/g, " ").trim();

/** Sayfadaki başlık ve [data-ozet] kutularından paylaşılacak içeriği toplar */
function icerikTopla(): Icerik {
  const main = document.querySelector("main") ?? document.body;
  const h1 = main.querySelector("h1");
  const ust = h1?.previousElementSibling;
  const ozet = [...main.querySelectorAll<HTMLElement>("[data-ozet]")]
    .filter((el) => el.offsetParent !== null || el.closest("[data-ozet-hep]"))
    .map((el) => {
      const etiket = el.dataset.ozet ?? "";
      const tum = temiz(el.textContent);
      const deger = temiz(el.querySelector("[data-ozet-deger]")?.textContent ?? (tum.startsWith(etiket) ? tum.slice(etiket.length).replace(/^\s*:/, "") : tum));
      const alt = temiz(el.querySelector("[data-ozet-alt]")?.textContent);
      return deger ? `${etiket}: ${deger}${alt ? ` (${alt})` : ""}`.slice(0, 200) : "";
    })
    .filter(Boolean)
    .slice(0, 12);
  return { href: location.pathname + location.search, baslik: temiz(h1?.textContent) || temiz(document.title), altBaslik: temiz(ust?.textContent), ozet };
}

const yerelMi = () => /^(localhost|127\.|0\.0\.0\.0|\[::1\]|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

export function RaporGonder() {
  const ref = useRef<HTMLDialogElement>(null);
  const [icerik, setIcerik] = useState<Icerik | null>(null);
  const [alicilar, setAlicilar] = useState<Alici[] | null>(null);
  const [secili, setSecili] = useState<string[]>([]);
  const [not, setNot] = useState("");
  const [sonuc, setSonuc] = useState<{ ok: boolean; mesaj?: string; zaman?: number } | null>(null);
  const [bekliyor, basla] = useTransition();

  const ac = () => {
    setIcerik(icerikTopla());
    setSonuc(null);
    ref.current?.showModal();
    if (!alicilar) aliciListesi().then(setAlicilar).catch(() => setAlicilar([]));
  };
  const gonder = () => basla(async () => {
    if (!icerik) return;
    const r = await raporGonder({ ...icerik, altBaslik: icerik.altBaslik || undefined, not: not || undefined, alicilar: secili });
    setSonuc(r);
    if (r.ok) { setSecili([]); setNot(""); }
  });
  const wa = icerik ? `https://wa.me/?text=${encodeURIComponent([
    `*${icerik.baslik}*`, icerik.altBaslik, ...icerik.ozet.map((o) => `• ${o}`), not && `\nNot: ${not}`, `\n${location.origin}${icerik.href}`,
  ].filter(Boolean).join("\n"))}` : "#";

  return (
    <>
      <button type="button" onClick={ac} className={clsx(butonSinifi("ikincil"), "print:hidden")} data-rapor-gonder><Send className="size-4" /> Gönder</button>
      <dialog ref={ref} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl p-0 shadow-xl backdrop:bg-black/40" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        {icerik && (
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-slate-500">Yöneticiye gönder</div>
                <div className="font-semibold">{icerik.baslik}</div>
                {icerik.altBaslik && <div className="truncate text-xs text-slate-500">{icerik.altBaslik}</div>}
              </div>
              <button type="button" onClick={() => ref.current?.close()} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Kapat"><X className="size-4" /></button>
            </div>
            {icerik.ozet.length > 0 && (
              <ul className="mt-3 space-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 ring-1 ring-slate-200">
                {icerik.ozet.map((o) => <li key={o}>• {o}</li>)}
              </ul>
            )}
            <div className="mt-4 text-sm font-medium">Kime</div>
            <div className="mt-1 max-h-48 overflow-y-auto rounded-lg ring-1 ring-slate-200">
              {alicilar === null ? <div className="p-3 text-sm text-slate-500">Yükleniyor…</div> : alicilar.length === 0 ? <div className="p-3 text-sm text-slate-500">Gönderilecek başka kullanıcı yok.</div> : alicilar.map((a) => (
                <label key={a.id} className="flex min-h-10 cursor-pointer items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-sm last:border-0 hover:bg-slate-50">
                  <input type="checkbox" name="alici" value={a.id} checked={secili.includes(a.id)} onChange={(e) => setSecili((s) => (e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id)))} className="size-4 rounded border-slate-300 text-marka-600" />
                  <span className="min-w-0 flex-1 truncate">{a.adSoyad}</span>
                  <span className={clsx("shrink-0 text-xs", a.yonetici ? "font-medium text-marka-700" : "text-slate-500")}>{a.rol}</span>
                </label>
              ))}
            </div>
            <label className="mt-3 block text-sm font-medium">Not <span className="font-normal text-slate-500">(isteğe bağlı)</span>
              <textarea name="not" rows={2} maxLength={2000} value={not} onChange={(e) => setNot(e.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-base sm:text-sm" placeholder="Örn. Bu haftaki beton dökümleri, kontrol eder misiniz?" />
            </label>
            {sonuc?.mesaj && <div data-sonuc-zaman={sonuc.zaman} className={clsx("mt-3 rounded-lg px-3 py-2 text-sm", sonuc.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700")}>{sonuc.mesaj}</div>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={gonder} disabled={bekliyor || secili.length === 0} className={butonSinifi("birincil")}><Send className="size-4" /> {bekliyor ? "Gönderiliyor…" : "Kalibre'de gönder"}</button>
              <a href={wa} target="_blank" rel="noopener noreferrer" className={butonSinifi("ikincil")}><MessageCircle className="size-4" /> WhatsApp</a>
              <button type="button" onClick={() => { ref.current?.close(); setTimeout(() => window.print(), 100); }} className={butonSinifi("ikincil")}><Printer className="size-4" /> PDF / Yazdır</button>
            </div>
            {yerelMi() && <p className="mt-3 text-xs text-slate-500">WhatsApp mesajındaki link yalnızca bu bilgisayarda/ağda açılır. Dışarıdan açılması için Kalibre’yi sunucudan ya da paylaşım adresinden kullanın; özet yine de mesajda gider.</p>}
          </div>
        )}
      </dialog>
    </>
  );
}
