"use client";
import { useCallback, useEffect, useState } from "react";
import { CloudOff, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { kuyrukListesi, kuyrukOlayi, kuyruguGonder, kuyruktanSil, type KuyrukKaydi } from "./kuyruk";

/** Üst bant: çevrimdışı uyarısı, bekleyen kayıt sayısı, reddedilen kayıtlar */
export function CevrimdisiDurum() {
  const [cevrimici, setCevrimici] = useState(true);
  const [kuyruk, setKuyruk] = useState<KuyrukKaydi[]>([]);
  const [gonderiliyor, setGonderiliyor] = useState(false);
  const [acik, setAcik] = useState(false);

  const yenile = useCallback(() => { kuyrukListesi().then(setKuyruk).catch(() => {}); }, []);
  const gonder = useCallback(async () => {
    setGonderiliyor(true);
    try {
      const r = await kuyruguGonder();
      if (r.gonderilen) window.dispatchEvent(new CustomEvent("erp-bildirim", { detail: { mesaj: `${r.gonderilen} çevrimdışı kayıt sunucuya gönderildi.`, zaman: Date.now() } }));
    } finally { setGonderiliyor(false); yenile(); }
  }, [yenile]);

  useEffect(() => {
    setCevrimici(navigator.onLine);
    yenile();
    const on = () => { setCevrimici(true); gonder(); };
    const off = () => setCevrimici(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener(kuyrukOlayi, yenile);
    const t = setInterval(() => { if (navigator.onLine) gonder(); }, 30_000);
    if (navigator.onLine) gonder();
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener(kuyrukOlayi, yenile); clearInterval(t); };
  }, [gonder, yenile]);

  const bekleyen = kuyruk.filter((k) => !k.hata);
  const reddedilen = kuyruk.filter((k) => k.hata);
  if (cevrimici && kuyruk.length === 0) return null;

  return (
    <div data-cevrimdisi-durum className={`sticky top-14 z-20 px-4 py-2 text-sm shadow-sm lg:top-0 print:hidden ${!cevrimici ? "bg-slate-800 text-white" : reddedilen.length ? "bg-red-50 text-red-900" : "bg-sky-50 text-sky-900"}`}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
        {!cevrimici && <span className="inline-flex items-center gap-2 font-medium"><CloudOff className="size-4" /> Çevrimdışı — saha kayıtlarınız telefonda saklanıyor</span>}
        {bekleyen.length > 0 && <span data-bekleyen={bekleyen.length} className="inline-flex items-center gap-2"><UploadCloud className="size-4" /> {bekleyen.length} kayıt gönderilmeyi bekliyor</span>}
        {reddedilen.length > 0 && <button onClick={() => setAcik(!acik)} className="font-medium underline">{reddedilen.length} kayıt sunucu tarafından reddedildi</button>}
        {cevrimici && bekleyen.length > 0 && (
          <button onClick={gonder} disabled={gonderiliyor} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-xs ring-1 ring-current/20">
            <RefreshCw className={`size-3.5 ${gonderiliyor ? "animate-spin" : ""}`} /> Şimdi gönder
          </button>
        )}
      </div>
      {acik && reddedilen.length > 0 && (
        <ul className="mx-auto mt-2 max-w-7xl space-y-1">
          {reddedilen.map((k) => (
            <li key={k.id} className="flex items-start gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-red-200">
              <div className="flex-1"><b>{k.etiket}</b> · {new Date(k.zaman).toLocaleString("tr-TR")}<div className="text-red-700">{k.hata}</div></div>
              <button onClick={() => kuyruktanSil(k.id)} className="rounded p-1 hover:bg-red-50" aria-label="Kaydı at"><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
