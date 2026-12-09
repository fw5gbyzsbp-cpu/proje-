"use client";
import { useActionState, useState } from "react";
import { Copy } from "lucide-react";
import { apiAnahtariOlustur } from "@/modules/api/actions";
import { Alan, Girdi, butonSinifi } from "@/components/ui";

export function AnahtarFormu({ kapsamlar }: { kapsamlar: [string, string][] }) {
  const [durum, eylem, bekliyor] = useActionState(apiAnahtariOlustur, { ok: false });
  const [kopyalandi, setKopyalandi] = useState(false);
  return (
    <form action={eylem} className="space-y-3">
      <Alan etiket="Anahtar adı" zorunlu><Girdi name="ad" placeholder="Örn. Logo muhasebe aktarımı" required /></Alan>
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Erişebileceği veriler (salt okunur)</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {kapsamlar.map(([k, ad]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name="yetki" value={k} className="size-4" /> {ad} <code className="text-xs text-slate-400">{k}</code></label>)}
        </div>
      </fieldset>
      <button className={butonSinifi("birincil")} disabled={bekliyor}>{bekliyor ? "Oluşturuluyor…" : "Anahtar oluştur"}</button>
      {durum.mesaj && <div role="status" className={durum.ok ? "rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200" : "rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200"}>{durum.mesaj}</div>}
      {durum.anahtar && (
        <div className="flex items-center gap-2 rounded-lg bg-grafit-900 p-3">
          <code data-yeni-anahtar className="min-w-0 flex-1 break-all text-sm text-marka-300">{durum.anahtar}</code>
          <button type="button" className={butonSinifi("ikincil", true)} onClick={() => { navigator.clipboard?.writeText(durum.anahtar!); setKopyalandi(true); }}><Copy className="size-3.5" /> {kopyalandi ? "Kopyalandı" : "Kopyala"}</button>
        </div>
      )}
    </form>
  );
}
