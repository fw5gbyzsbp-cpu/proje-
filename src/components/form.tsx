"use client";
import { useActionState, useCallback, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import clsx from "clsx";
import type { EylemSonucu } from "@/lib/eylem";
import { butonSinifi, type ButonTuru } from "./ui";

type Eylem = (onceki: EylemSonucu, fd: FormData) => Promise<EylemSonucu>;

/**
 * Server action formu: bekleme durumu, hata/başarı mesajı ve alan hataları.
 * sifirla=true → başarılı kayıttan sonra form temizlenir.
 */
export function EylemFormu({
  eylem, children, className, sifirla, onay, mesajGizle, kapatDetails,
}: {
  eylem: Eylem; children: ReactNode; className?: string; sifirla?: boolean; onay?: string; mesajGizle?: boolean; kapatDetails?: boolean;
}) {
  // Bildirim, sonuç döner dönmez gönderilir: başarıdan sonra sayfa yenilenip
  // form ekrandan kalksa bile (ör. "Onayla" butonu kaybolunca) mesaj görünür.
  const sarili = useCallback(async (onceki: EylemSonucu, fd: FormData) => {
    const r = await eylem(onceki, fd);
    if (r?.ok && r.mesaj) window.dispatchEvent(new CustomEvent("erp-bildirim", { detail: { mesaj: r.mesaj, zaman: r.zaman ?? Date.now() } }));
    return r;
  }, [eylem]);
  const [durum, formEylemi] = useActionState(sarili, { ok: false });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!durum.ok || !durum.zaman) return;
    if (sifirla) ref.current?.reset();
    if (kapatDetails) ref.current?.closest("details")?.removeAttribute("open");
  }, [durum, sifirla, kapatDetails]);
  return (
    <form
      ref={ref}
      action={formEylemi}
      className={className}
      onSubmit={(e) => { if (onay && !window.confirm(onay)) e.preventDefault(); }}
    >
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
    </form>
  );
}

export function GonderButonu({ children, tur = "birincil", kucuk, className, name, value }: { children: ReactNode; tur?: ButonTuru; kucuk?: boolean; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={clsx(butonSinifi(tur, kucuk), className)}>
      {pending ? "Bekleyin…" : children}
    </button>
  );
}
