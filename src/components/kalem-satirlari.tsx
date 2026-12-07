"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

type Secenek = { deger: string; ad: string };

/** Satın alma talebinde dinamik kalem satırları (k_tanim, k_birim, k_miktar, k_aciklama) */
export function KalemSatirlari({ birimler, malzemeler }: { birimler: Secenek[]; malzemeler: string[] }) {
  const [satirlar, setSatirlar] = useState(() => [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]);
  const girdi = "min-h-11 w-full rounded-lg px-2 text-sm ring-1 ring-slate-300";
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[minmax(0,1fr)_7rem_7rem_minmax(0,14rem)_2.5rem] gap-2 px-1 text-xs font-medium text-slate-500 md:grid">
        <span>Malzeme / hizmet</span><span>Miktar</span><span>Birim</span><span>Not (marka, ölçü…)</span><span />
      </div>
      {satirlar.map((id, i) => (
        <div key={id} className="grid grid-cols-[minmax(0,1fr)_2.5rem] gap-2 rounded-lg bg-slate-50 p-2 md:grid-cols-[minmax(0,1fr)_7rem_7rem_minmax(0,14rem)_2.5rem] md:bg-transparent md:p-0">
          <input name="k_tanim" list="malzeme-adlari" placeholder={`${i + 1}. kalem (ör. Ø12 nervürlü demir)`} className={`${girdi} md:col-span-1`} aria-label={`${i + 1}. kalem tanımı`} />
          <button type="button" onClick={() => setSatirlar((s) => (s.length > 1 ? s.filter((x) => x !== id) : s))} className="row-span-1 grid place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 md:order-last" aria-label="Satırı sil"><Trash2 className="size-4" /></button>
          <div className="col-span-2 grid grid-cols-2 gap-2 md:col-span-1 md:contents">
            <input name="k_miktar" inputMode="decimal" placeholder="Miktar" className={`${girdi} rakam text-right`} aria-label={`${i + 1}. kalem miktarı`} />
            <select name="k_birim" defaultValue="ADET" className={girdi} aria-label={`${i + 1}. kalem birimi`}>{birimler.map((b) => <option key={b.deger} value={b.deger}>{b.ad}</option>)}</select>
          </div>
          <input name="k_aciklama" placeholder="Not" className={`${girdi} col-span-2 md:col-span-1`} aria-label={`${i + 1}. kalem notu`} />
        </div>
      ))}
      <button type="button" onClick={() => setSatirlar((s) => [...s, crypto.randomUUID()])} className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-marka-700 hover:bg-marka-50"><Plus className="size-4" /> Satır ekle</button>
      <datalist id="malzeme-adlari">{malzemeler.map((m) => <option key={m} value={m} />)}</datalist>
    </div>
  );
}
