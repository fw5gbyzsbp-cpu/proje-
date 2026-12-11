import Link from "next/link";
import { Check, X } from "lucide-react";
import type { BelgeDurumu } from "@prisma/client";
import { belgeEkle, izinEkle, izinKarar } from "@/modules/ik/actions";
import { BELGE_TURU, IZIN_TURU } from "@/modules/ik/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, Girdi, SayiGirdi, Secim, clsx } from "@/components/ui";

export function IkSekmeleri({ aktif }: { aktif: string }) {
  const s = [{ href: "/ik", ad: "Özet" }, { href: "/ik/izinler", ad: "İzinler" }, { href: "/ik/belgeler", ad: "Belgeler" }, { href: "/ik/organizasyon", ad: "Organizasyon" }, { href: "/ik/bordro", ad: "Bordro" }, { href: "/personel", ad: "Personel listesi" }];
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 print:hidden">
      {s.map((x) => (
        <Link key={x.href} href={x.href} className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm", aktif === x.href ? "border-marka-500 font-semibold text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800")}>{x.ad}</Link>
      ))}
    </nav>
  );
}

export function IzinKararButonu({ id, karar, etiket }: { id: string; karar: "ONAYLA" | "REDDET" | "IPTAL" | "SIL"; etiket?: string }) {
  const stil = karar === "ONAYLA" ? "bg-emerald-600 text-white hover:bg-emerald-700" : "border border-slate-300 text-slate-700 hover:bg-slate-50";
  const onay = karar === "IPTAL" ? "Onaylı izin iptal edilsin mi?" : karar === "SIL" ? "İzin talebi silinsin mi?" : undefined;
  return (
    <EylemFormu eylem={izinKarar} mesajGizle onay={onay} className="inline">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="karar" value={karar} />
      <button className={clsx("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium", stil)} data-karar={karar}>
        {karar === "ONAYLA" ? <Check className="size-3.5" /> : karar === "REDDET" ? <X className="size-3.5" /> : null}
        {etiket ?? { ONAYLA: "Onayla", REDDET: "Reddet", IPTAL: "İptal et", SIL: "Sil" }[karar]}
      </button>
    </EylemFormu>
  );
}

export function IzinIslemleri({ id, durum }: { id: string; durum: BelgeDurumu }) {
  return (
    <div className="flex justify-end gap-1">
      {(durum === "ONAYDA" || durum === "TASLAK") && <><IzinKararButonu id={id} karar="ONAYLA" /><IzinKararButonu id={id} karar="REDDET" /><IzinKararButonu id={id} karar="SIL" /></>}
      {durum === "ONAYLANDI" && <IzinKararButonu id={id} karar="IPTAL" />}
    </div>
  );
}

export function IzinFormu({ personeller, personelId }: { personeller?: { id: string; adSoyad: string }[]; personelId?: string }) {
  return (
    <EylemFormu eylem={izinEkle} sifirla className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {personelId ? <input type="hidden" name="personelId" value={personelId} /> : (
        <Alan etiket="Personel" zorunlu><Secim name="personelId" required><option value="">—</option>{personeller?.map((p) => <option key={p.id} value={p.id}>{p.adSoyad}</option>)}</Secim></Alan>
      )}
      <Alan etiket="İzin türü"><Secim name="tur">{Object.entries(IZIN_TURU).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
      <Alan etiket="Başlangıç" zorunlu><Girdi type="date" name="baslangic" required /></Alan>
      <Alan etiket="Bitiş (dahil)" zorunlu><Girdi type="date" name="bitis" required /></Alan>
      <Alan etiket="Gün" ipucu="Boş = otomatik (pazar hariç)"><SayiGirdi name="gun" /></Alan>
      <Alan etiket="Açıklama" className="sm:col-span-2"><Girdi name="aciklama" /></Alan>
      <div className="flex items-end"><GonderButonu>Talep oluştur</GonderButonu></div>
    </EylemFormu>
  );
}

export function BelgeFormu({ personeller, personelId }: { personeller?: { id: string; adSoyad: string }[]; personelId?: string }) {
  return (
    <EylemFormu eylem={belgeEkle} sifirla className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {personelId ? <input type="hidden" name="personelId" value={personelId} /> : (
        <Alan etiket="Personel" zorunlu><Secim name="personelId" required><option value="">—</option>{personeller?.map((p) => <option key={p.id} value={p.id}>{p.adSoyad}</option>)}</Secim></Alan>
      )}
      <Alan etiket="Belge türü"><Secim name="tur">{Object.entries(BELGE_TURU).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
      <Alan etiket="Belge adı" zorunlu><Girdi name="ad" placeholder="Örn. Temel İSG eğitimi (16 saat)" required /></Alan>
      <Alan etiket="Belge no"><Girdi name="belgeNo" /></Alan>
      <Alan etiket="Veriliş"><Girdi type="date" name="verilisTarihi" /></Alan>
      <Alan etiket="Geçerlilik bitişi" ipucu="Boş = süresiz"><Girdi type="date" name="gecerlilikBitis" /></Alan>
      <div className="flex items-end"><GonderButonu>Belge ekle</GonderButonu></div>
    </EylemFormu>
  );
}
