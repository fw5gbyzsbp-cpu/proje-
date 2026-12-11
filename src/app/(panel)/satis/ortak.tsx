import Link from "next/link";
import { clsx } from "@/components/ui";
import { BIRIM_ETIKET } from "@/lib/birim";

export function SatisSekmeleri({ aktif, proje }: { aktif: string; proje?: string }) {
  const q = proje ? `?proje=${proje}` : "";
  const s = [{ href: "/satis", ad: "Satış tablosu" }, { href: "/satis/alacaklar", ad: "Alacaklar ve tahsilat" }];
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 print:hidden">
      {s.map((x) => <Link key={x.href} href={x.href + q} className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm", aktif === x.href ? "border-marka-500 font-semibold text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800")}>{x.ad}</Link>)}
    </nav>
  );
}

export const m2 = (v: { toString(): string } | null | undefined) => (v === null || v === undefined ? "—" : `${Number(v.toString()).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} ${BIRIM_ETIKET.M2}`);
