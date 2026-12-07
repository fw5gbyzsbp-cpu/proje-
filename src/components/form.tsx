"use client";
import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import clsx from "clsx";
import type { EylemSonucu } from "@/lib/eylem";
import { butonSinifi, type ButonTuru } from "./ui";
import { kuyrugaEkle } from "@/offline/kuyruk";

type Eylem = (onceki: EylemSonucu, fd: FormData) => Promise<EylemSonucu>;

const BeklemeBaglami = createContext(false);

/**
 * Server action formu: bekleme durumu, hata/başarı mesajı ve alan hataları.
 * React 19 <form action> gönderimden sonra alanları kendiliğinden temizler; hata
 * durumunda kullanıcının yazdıkları kaybolmasın diye gönderimi kendimiz yapıyoruz.
 * sifirla=true → yalnızca BAŞARILI kayıttan sonra form temizlenir.
 */
export function EylemFormu({
  eylem, children, className, sifirla, temizle, onay, mesajGizle, kapatDetails, cevrimdisi,
}: {
  eylem: Eylem; children: ReactNode; className?: string; sifirla?: boolean; onay?: string; mesajGizle?: boolean; kapatDetails?: boolean;
  /** Başarılı kayıttan sonra yalnızca bu alanları temizle (ör. art arda mikser girişi) */
  temizle?: string[];
  /** İnternet yokken kaydı telefonda sakla, internet gelince gönder (yalnızca saha formları) */
  cevrimdisi?: { eylem: string; etiket: string };
}) {
  // Bildirim, sonuç döner dönmez gönderilir: başarıdan sonra sayfa yenilenip
  // form ekrandan kalksa bile (ör. "Onayla" butonu kaybolunca) mesaj görünür.
  const sarili = useCallback(async (onceki: EylemSonucu, fd: FormData) => {
    const kuyruga = async (): Promise<EylemSonucu> => {
      await kuyrugaEkle(cevrimdisi!.eylem, cevrimdisi!.etiket, fd);
      const r = { ok: true, mesaj: "İnternet yok: kayıt telefonda saklandı, bağlantı gelince otomatik gönderilecek.", zaman: Date.now() };
      window.dispatchEvent(new CustomEvent("erp-bildirim", { detail: { mesaj: r.mesaj, zaman: r.zaman } }));
      return r;
    };
    if (cevrimdisi && typeof navigator !== "undefined" && !navigator.onLine) return kuyruga();
    let r: EylemSonucu;
    try {
      r = await eylem(onceki, fd);
    } catch (e) {
      // Bağlantı istek sırasında koptuysa kuyruğa al; diğer hatalar olduğu gibi
      if (cevrimdisi && (!navigator.onLine || e instanceof TypeError)) return kuyruga();
      throw e;
    }
    if (r?.ok && r.mesaj) window.dispatchEvent(new CustomEvent("erp-bildirim", { detail: { mesaj: r.mesaj, zaman: r.zaman ?? Date.now() } }));
    return r;
  }, [eylem, cevrimdisi]);
  const [durum, formEylemi, bekliyor] = useActionState(sarili, { ok: false });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!durum.ok || !durum.zaman) return;
    if (sifirla) ref.current?.reset();
    if (temizle && ref.current) {
      for (const ad of temizle) ref.current.querySelectorAll<HTMLInputElement>(`[name="${ad}"]`).forEach((el) => { el.value = ""; });
      ref.current.querySelector<HTMLInputElement>(`[name="${temizle[0]}"]`)?.focus();
    }
    if (kapatDetails) ref.current?.closest("details")?.removeAttribute("open");
  }, [durum, sifirla, temizle, kapatDetails]);

  const gonder = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (bekliyor) return;
    if (onay && !window.confirm(onay)) return;
    const gonderen = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, gonderen && gonderen.getAttribute("name") ? gonderen : undefined);
    startTransition(() => formEylemi(fd));
  };

  return (
    <BeklemeBaglami.Provider value={bekliyor}>
      <form ref={ref} onSubmit={gonder} className={className}>
        {children}
        {!mesajGizle && durum.mesaj && (
          <div role="status" data-sonuc-zaman={durum.zaman} className={clsx("mt-3 rounded-lg px-3 py-2 text-sm ring-1 ring-inset", durum.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-red-50 text-red-800 ring-red-200")}>
            {durum.mesaj}
            {durum.hatalar && (
              <ul className="mt-1 list-disc pl-5 text-xs">
                {Object.entries(durum.hatalar).map(([k, v]) => <li key={k}><b>{k}</b>: {v}</li>)}
              </ul>
            )}
          </div>
        )}
        {mesajGizle && !durum.ok && durum.mesaj && (
          <span role="status" data-sonuc-zaman={durum.zaman} className="ml-1 text-xs text-red-700">{durum.mesaj}</span>
        )}
      </form>
    </BeklemeBaglami.Provider>
  );
}

export function GonderButonu({ children, tur = "birincil", kucuk, className, name, value }: { children: ReactNode; tur?: ButonTuru; kucuk?: boolean; className?: string; name?: string; value?: string }) {
  const bekliyor = useContext(BeklemeBaglami);
  return (
    <button type="submit" name={name} value={value} disabled={bekliyor} className={clsx(butonSinifi(tur, kucuk), className)}>
      {bekliyor ? "Bekleyin…" : children}
    </button>
  );
}
