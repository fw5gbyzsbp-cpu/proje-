import Link from "next/link";
import { Send } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { erisilebilirProjeIdleri, sayfaYetkisi } from "@/modules/yetki/guard";
import { talepOlustur } from "@/modules/satinalma/actions";
import { TALEP_TIPI } from "@/modules/satinalma/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { KalemSatirlari } from "@/components/kalem-satirlari";
import { Alan, Girdi, Kart, SayfaBasligi, Secim } from "@/components/ui";
import { BIRIM_ETIKET, BIRIMLER } from "@/lib/birim";

export const metadata = { title: "Yeni Satın Alma Talebi" };

export default async function YeniTalep({ searchParams }: { searchParams: Promise<{ projeId?: string }> }) {
  const { projeId } = await searchParams;
  const u = await sayfaYetkisi("satinalma:talep");
  const idler = erisilebilirProjeIdleri(u);
  const [projeler, malzemeler] = await Promise.all([
    prisma.proje.findMany({ where: { deletedAt: null, durum: { in: ["SOZLESME_ASAMASI", "DEVAM_EDIYOR", "DURDURULDU"] }, ...(idler === "TUMU" ? {} : { id: { in: idler } }) }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
    prisma.malzeme.findMany({ where: { aktif: true }, select: { ad: true }, orderBy: { ad: "asc" }, take: 2000 }),
  ]);
  return (
    <>
      <SayfaBasligi ust={<Link href="/satinalma" className="hover:underline">Satın Alma</Link>} baslik="Yeni satın alma talebi" aciklama="Şantiyenin ihtiyacını yazın; onay kuralına göre ilgili kişilere gider." />
      <Kart>
        <EylemFormu eylem={talepOlustur} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Alan etiket="Proje / şantiye" zorunlu><Secim name="projeId" defaultValue={projeId ?? ""} required><option value="">—</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
            <Alan etiket="Talep türü"><Secim name="tip">{Object.entries(TALEP_TIPI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Secim></Alan>
            <Alan etiket="İhtiyaç tarihi"><Girdi type="date" name="ihtiyacTarihi" /></Alan>
            <Alan etiket="Aciliyet"><Secim name="aciliyet" defaultValue="2"><option value="1">Acil</option><option value="2">Normal</option><option value="3">Düşük</option></Secim></Alan>
            <Alan etiket="Açıklama" className="sm:col-span-2 lg:col-span-4"><Girdi name="aciklama" placeholder="Örn. B Blok 4. kat döşeme için" /></Alan>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Kalemler</legend>
            <KalemSatirlari birimler={BIRIMLER.map((b) => ({ deger: b, ad: BIRIM_ETIKET[b] }))} malzemeler={malzemeler.map((m) => m.ad)} />
          </fieldset>
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <GonderButonu name="islem" value="onaya"><Send className="size-4" /> Onaya gönder</GonderButonu>
            <GonderButonu name="islem" value="taslak" tur="ikincil">Taslak kaydet</GonderButonu>
          </div>
        </EylemFormu>
      </Kart>
    </>
  );
}
