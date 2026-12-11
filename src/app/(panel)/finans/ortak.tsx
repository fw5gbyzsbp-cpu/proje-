import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { clsx } from "@/components/ui";
import { formatPara, type Decimal } from "@/lib/para";

const SEKMELER = [
  ["/finans", "Özet & nakit akışı"], ["/finans/hesaplar", "Banka & kasa"], ["/finans/hareketler", "Ödeme / tahsilat"], ["/finans/faturalar", "Faturalar"],
  ["/finans/cek-senet", "Çek & senet"], ["/finans/teminat", "Teminat mektupları"], ["/finans/cariler", "Cari bakiyeler"], ["/finans/muhasebe", "Muhasebe aktarımı"],
] as const;

export function FinansSekmeleri({ aktif }: { aktif: (typeof SEKMELER)[number][0] }) {
  return (
    <nav className="-mx-1 mb-5 flex gap-1 overflow-x-auto pb-1 print:hidden" aria-label="Finans">
      {SEKMELER.map(([h, ad]) => (
        <Link key={h} href={h} className={clsx("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-inset", h === aktif ? "bg-grafit-900 text-marka-300 ring-grafit-900" : "bg-white text-slate-700 ring-slate-200 hover:ring-marka-500")}>{ad}</Link>
      ))}
    </nav>
  );
}

/** Formlarda banka/kasa seçimi: değer "B:<id>" / "K:<id>" */
export async function hesapSecenekleri() {
  const [b, k] = await Promise.all([
    prisma.bankaHesabi.findMany({ where: { aktif: true }, orderBy: { ad: "asc" } }),
    prisma.kasa.findMany({ where: { aktif: true }, orderBy: { ad: "asc" } }),
  ]);
  return [...b.map((x) => ({ deger: `B:${x.id}`, ad: `🏦 ${x.ad}` })), ...k.map((x) => ({ deger: `K:${x.id}`, ad: `💵 ${x.ad}` }))];
}

export function Tutar({ v, renkli }: { v: Decimal; renkli?: boolean }) {
  return <span className={clsx("whitespace-nowrap", renkli && (v.isNegative() ? "text-red-600" : v.isZero() ? "" : "text-emerald-700"))}>{formatPara(v)}</span>;
}
