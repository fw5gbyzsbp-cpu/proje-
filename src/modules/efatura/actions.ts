"use server";
import { revalidatePath } from "next/cache";
import { MaliyetBileseni, type Birim } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, type EylemSonucu } from "@/lib/eylem";
import { d, formatPara, kurus } from "@/lib/para";
import { opsUuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { ublOku, UblHatasi, type UblFatura } from "./ubl";

const MAKS_DOSYA = 50;
const MAKS_BOYUT = 5 * 1024 * 1024;

async function cariBul(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], t: UblFatura["satici"], tip: "TEDARIKCI" | "MUSTERI") {
  const no = t.vkn ?? t.tckn;
  const var_ = no ? await tx.cari.findFirst({ where: { deletedAt: null, OR: [{ vergiNo: no }, { tcKimlikNo: no }] } }) : null;
  if (var_) {
    if (!var_.tipler.includes(tip)) await tx.cari.update({ where: { id: var_.id }, data: { tipler: [...var_.tipler, tip] } });
    return { cari: var_, yeni: false };
  }
  const kod = `EF-${(no ?? Date.now().toString(36)).toUpperCase()}`;
  const cari = await tx.cari.create({
    data: { kod, unvan: t.unvan, tipler: [tip], vergiNo: t.vkn, tcKimlikNo: t.tckn, vergiDairesi: t.vergiDairesi, adres: t.adres, eposta: t.eposta, telefon: t.telefon },
  });
  return { cari, yeni: true };
}

/**
 * GİB / entegratör portalından indirilen e-Fatura XML dosyalarını faturalara aktarır.
 * Yön: alıcı VKN'si şirketin VKN'si ise alış (gelen), satıcı VKN'si şirketinki ise satış (giden). Şirket VKN'si tanımlı değilse alış sayılır.
 * Aynı ETTN ikinci kez aktarılmaz. Cari VKN/TCKN ile eşleştirilir, yoksa açılır.
 */
export async function efaturaYukle(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("finans:yonet");
    const projeId = opsUuid.parse(fd.get("projeId") || undefined);
    const bilesenS = String(fd.get("bilesen") || "");
    const bilesen = bilesenS in MaliyetBileseni ? (bilesenS as MaliyetBileseni) : null;
    if (projeId) await islemYetkisi("finans:yonet", { projeId });
    const dosyalar = fd.getAll("dosya").filter((f): f is File => f instanceof File && f.size > 0);
    if (!dosyalar.length) throw new IslemHatasi("e-Fatura XML dosyası seçin.");
    if (dosyalar.length > MAKS_DOSYA) throw new IslemHatasi(`Bir seferde en fazla ${MAKS_DOSYA} dosya yüklenebilir.`);
    const sirketVkn = (await prisma.sirketAyarlari.findUnique({ where: { id: 1 } }))?.vergiNo?.trim() || null;

    const sonuc: string[] = [];
    let eklenen = 0, atlanan = 0, hatali = 0;
    for (const dosya of dosyalar) {
      try {
        if (!/\.xml$/i.test(dosya.name)) throw new UblHatasi("yalnız .xml okunur (zip ise önce açın)");
        if (dosya.size > MAKS_BOYUT) throw new UblHatasi("dosya 5 MB'tan büyük");
        const f = ublOku(await dosya.text());
        if (f.paraBirimi !== "TRY") throw new UblHatasi(`${f.paraBirimi} dövizli fatura; elle girin`);
        const satis = !!sirketVkn && f.satici.vkn === sirketVkn;
        if (sirketVkn && !satis && f.alici.vkn !== sirketVkn && f.alici.tckn !== sirketVkn) throw new UblHatasi(`fatura şirketinize (VKN ${sirketVkn}) kesilmemiş`);
        if (await prisma.fatura.findUnique({ where: { ettn: f.ettn } })) { atlanan++; sonuc.push(`${f.faturaNo}: zaten aktarılmış`); continue; }
        const karsi = satis ? f.alici : f.satici;
        await prisma.$transaction(async (tx) => {
          const { cari, yeni } = await cariBul(tx, karsi, satis ? "MUSTERI" : "TEDARIKCI");
          if (await tx.fatura.findFirst({ where: { cariId: cari.id, faturaNo: f.faturaNo } })) throw new UblHatasi(`${cari.unvan} carisinin aynı numaralı faturası elle girilmiş`);
          const kalemler = f.kalemler.map((k) => ({
            siraNo: k.siraNo, tanim: k.tanim.slice(0, 500), birim: k.birim as Birim, miktar: k.miktar, birimFiyat: k.birimFiyat, kdvOrani: k.kdvOrani,
            tevkifatOrani: k.tevkifatOrani, tutar: kurus(k.tutar), kdvTutari: kurus(k.kdvTutari), bilesen: satis ? null : bilesen,
          }));
          const tutar = kurus(f.tutar), kdv = kurus(f.kdvTutari);
          const yeniF = await tx.fatura.create({
            data: {
              faturaNo: f.faturaNo, yon: satis ? "SATIS" : "ALIS", ettn: f.ettn, tarih: new Date(`${f.tarih}T00:00:00Z`), vadeTarihi: f.vadeTarihi ? new Date(`${f.vadeTarihi}T00:00:00Z`) : null,
              cariId: cari.id, projeId: projeId ?? null, tutar, kdvTutari: kdv, tevkifatTutari: kurus(f.tevkifatTutari), toplamTutar: tutar.add(kdv), kalemler: { create: kalemler },
            },
          });
          if (!satis && projeId && bilesen) {
            await tx.maliyetHareketi.create({ data: { projeId, kaynakTipi: "FATURA", kaynakId: yeniF.id, bilesen, tarih: yeniF.tarih, tutar, tutarTry: tutar, aciklama: `e-Fatura ${f.faturaNo}` } });
          }
          await auditLog({ userId: u.id, varlik: "Fatura", varlikId: yeniF.id, islem: "EFATURA_AKTAR", sonraki: { ettn: f.ettn, faturaNo: f.faturaNo, dosya: dosya.name } }, tx);
          sonuc.push(`${f.faturaNo} · ${cari.unvan}${yeni ? " (yeni cari)" : ""} · ${formatPara(d(tutar).add(kdv))}`);
        });
        eklenen++;
      } catch (e) {
        if (!(e instanceof UblHatasi)) console.error("e-Fatura aktarım hatası", dosya.name, e);
        hatali++;
        sonuc.push(`${dosya.name}: ${e instanceof UblHatasi ? e.message : "okunamadı"}`);
      }
    }
    revalidatePath("/finans", "layout");
    if (!eklenen && !atlanan) throw new IslemHatasi(`Hiçbir fatura aktarılamadı. ${sonuc.join(" · ")}`);
    return `${eklenen} fatura aktarıldı${atlanan ? `, ${atlanan} zaten vardı` : ""}${hatali ? `, ${hatali} dosya okunamadı` : ""}. ${sonuc.join(" · ")}`;
  });
}
