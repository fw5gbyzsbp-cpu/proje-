"use client";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";

type Bildirim = { mesaj: string; zaman: number };

/** Başarılı işlemlerin kısa süreli bildirimi (sağ alt köşe) */
export function Bildirimler() {
  const [liste, setListe] = useState<Bildirim[]>([]);
  useEffect(() => {
    const dinle = (e: Event) => {
      const b = (e as CustomEvent<Bildirim>).detail;
      if (!b?.mesaj) return;
      setListe((l) => [...l.slice(-2), b]);
      setTimeout(() => setListe((l) => l.filter((x) => x.zaman !== b.zaman)), 4500);
    };
    window.addEventListener("erp-bildirim", dinle);
    return () => window.removeEventListener("erp-bildirim", dinle);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 print:hidden z-[60] flex flex-col items-end gap-2 sm:left-auto sm:right-6 sm:w-96">
      {liste.map((b) => (
        <div key={b.zaman} data-bildirim-zaman={b.zaman} className="pointer-events-auto flex w-full items-start gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" /> {b.mesaj}
        </div>
      ))}
    </div>
  );
}
