"use client";
import { butonSinifi } from "./ui";

/** Puantaj ızgarasında boş satırları tek tıkla doldurur */
export function TopluDoldur({ formId }: { formId: string }) {
  const doldur = (kod: string, yalnizBos: boolean) => {
    const form = document.getElementById(formId);
    form?.querySelectorAll<HTMLSelectElement>("select[data-kod]").forEach((s) => {
      if (!yalnizBos || !s.value) s.value = kod;
    });
  };
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => doldur("CALISTI", true)} className={butonSinifi("ikincil", true)}>Boşlara “Çalıştı”</button>
      <button type="button" onClick={() => doldur("HAFTA_TATILI", true)} className={butonSinifi("ikincil", true)}>Boşlara “Hafta tatili”</button>
      <button type="button" onClick={() => doldur("", false)} className={butonSinifi("hayalet", true)}>Hepsini temizle</button>
    </div>
  );
}
