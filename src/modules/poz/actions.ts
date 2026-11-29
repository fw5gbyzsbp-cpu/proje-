"use server";
import { z } from "zod";
import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { Birim, ParaBirimi } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, formNesnesi, type EylemSonucu } from "@/lib/eylem";
import { metin, onayKutusu, opsMetin, opsSayi, uuid } from "@/lib/sema";
import { birimCoz } from "@/lib/birim";
import { normalizeSayi } from "@/lib/para";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { birimFiyatCoz } from "./hesap";

export async function kutuphaneKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("poz:yonet");
    const o = formNesnesi(fd);
    const v = z.object({ ad: metin("Kütüphane adı"), yil: opsSayi().transform((x) => (x ? Number(x) : null)), aciklama: opsMetin }).parse(o);
    const data = { ad: v.ad, yil: v.yil, aciklama: v.aciklama ?? null };
    const k = o.id ? await prisma.pozKutuphanesi.update({ where: { id: o.id }, data }) : await prisma.pozKutuphanesi.create({ data });
    await auditLog({ userId: u.id, varlik: "PozKutuphanesi", varlikId: k.id, islem: o.id ? "UPDATE" : "CREATE", sonraki: k });
    revalidatePath("/poz-kutuphanesi");
    return "Kütüphane kaydedildi.";
  });
}

const pozSema = z.object({
  kutuphaneId: uuid,
  pozNo: metin("Poz no"),
  tanim: metin("Tanım"),
  uzunTanim: opsMetin,
  birim: z.nativeEnum(Birim, { errorMap: () => ({ message: "Birim seçin." }) }),
  birimFiyat: opsSayi({ min: 0 }),
  paraBirimi: z.nativeEnum(ParaBirimi).default("TRY"),
  malzemeFiyat: opsSayi({ min: 0 }),
  iscilikFiyat: opsSayi({ min: 0 }),
  taseronFiyat: opsSayi({ min: 0 }),
  makineFiyat: opsSayi({ min: 0 }),
  aktif: onayKutusu,
});

export async function pozKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("poz:yonet");
    const o = formNesnesi(fd);
    const v = pozSema.parse({ ...o, aktif: o.id ? o.aktif : "on" });
    const f = birimFiyatCoz({ birimFiyat: v.birimFiyat, malzeme: v.malzemeFiyat, iscilik: v.iscilikFiyat, taseron: v.taseronFiyat, makine: v.makineFiyat });
    if (f.birimFiyat.isZero()) throw new IslemHatasi("Birim fiyat veya en az bir bileşen fiyatı girin.");
    const data = {
      kutuphaneId: v.kutuphaneId, pozNo: v.pozNo, tanim: v.tanim, uzunTanim: v.uzunTanim ?? null, birim: v.birim,
      paraBirimi: v.paraBirimi, aktif: v.aktif,
      birimFiyat: f.birimFiyat, malzemeFiyat: f.malzeme, iscilikFiyat: f.iscilik, taseronFiyat: f.taseron, makineFiyat: f.makine,
    };
    const onceki = o.id ? await prisma.poz.findUnique({ where: { id: o.id } }) : null;
    const p = o.id ? await prisma.poz.update({ where: { id: o.id }, data }) : await prisma.poz.create({ data });
    await auditLog({ userId: u.id, varlik: "Poz", varlikId: p.id, islem: o.id ? "UPDATE" : "CREATE", onceki, sonraki: p });
    revalidatePath(`/poz-kutuphanesi/${v.kutuphaneId}`);
    return f.uyari ?? `${p.pozNo} kaydedildi.`;
  });
}

/** Excel'den toplu poz aktarımı. Aynı poz no varsa günceller. */
export async function pozIceAktar(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const u = await islemYetkisi("poz:yonet");
    const kutuphaneId = uuid.parse(fd.get("kutuphaneId"));
    const dosya = fd.get("dosya");
    if (!(dosya instanceof File) || dosya.size === 0) throw new IslemHatasi("Excel dosyası seçin (.xlsx).");
    if (dosya.size > 10 * 1024 * 1024) throw new IslemHatasi("Dosya 10 MB'den büyük olamaz.");

    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(Buffer.from(await dosya.arrayBuffer()) as unknown as ArrayBuffer);
    } catch {
      throw new IslemHatasi("Dosya okunamadı. Lütfen .xlsx formatında kaydedin.");
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new IslemHatasi("Dosyada sayfa bulunamadı.");

    const hucre = (v: ExcelJS.CellValue): string => {
      if (v === null || v === undefined) return "";
      if (typeof v === "object") {
        if ("result" in v) return String(v.result ?? "");
        if ("richText" in v) return v.richText.map((r) => r.text).join("");
        if ("text" in v) return String(v.text);
      }
      return String(v);
    };

    // Başlık satırını bul (ilk 15 satırda "poz" geçen)
    let baslikSatiri = 0;
    const kolon: Record<string, number> = {};
    for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
      const satir = ws.getRow(r);
      const basliklar: [number, string][] = [];
      satir.eachCell((c, i) => basliklar.push([i, hucre(c.value).toLocaleLowerCase("tr-TR")]));
      if (!basliklar.some(([, t]) => t.includes("poz"))) continue;
      baslikSatiri = r;
      for (const [i, t] of basliklar) {
        if (t.includes("poz") && kolon.pozNo === undefined) kolon.pozNo = i;
        else if (/tanım|tanim|açıklama|aciklama|imalat/.test(t) && kolon.tanim === undefined) kolon.tanim = i;
        else if (t.includes("birim") && !t.includes("fiyat")) kolon.birim = i;
        else if (t.includes("malzeme")) kolon.malzeme = i;
        else if (/işçilik|iscilik/.test(t)) kolon.iscilik = i;
        else if (/taşeron|taseron/.test(t)) kolon.taseron = i;
        else if (t.includes("makine") || t.includes("ekipman")) kolon.makine = i;
        else if (t.includes("fiyat")) kolon.birimFiyat = i;
      }
      break;
    }
    if (!baslikSatiri || kolon.pozNo === undefined || kolon.tanim === undefined || kolon.birim === undefined)
      throw new IslemHatasi('Başlık satırı bulunamadı. Şablonu kullanın: "Poz No", "Tanım", "Birim", "Birim Fiyat" (+ isteğe bağlı Malzeme, İşçilik, Taşeron, Makine).');

    const hatalar: string[] = [];
    const kayitlar: Parameters<typeof prisma.poz.create>[0]["data"][] = [];
    for (let r = baslikSatiri + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const al = (k: string) => (kolon[k] ? hucre(row.getCell(kolon[k]).value).trim() : "");
      const pozNo = al("pozNo");
      if (!pozNo) continue;
      const birim = birimCoz(al("birim"));
      if (!birim) { hatalar.push(`Satır ${r}: birim tanınmadı ("${al("birim")}")`); continue; }
      const sayiAl = (k: string) => {
        if (!kolon[k]) return undefined;
        const ham = row.getCell(kolon[k]).value;
        const deger = ham && typeof ham === "object" && "result" in ham ? ham.result : ham;
        if (typeof deger === "number") return String(deger); // Excel sayısı: olduğu gibi
        const s = hucre(ham).trim();
        return s ? normalizeSayi(s) : undefined; // metin: "1.250,50" → "1250.50"
      };
      const f = birimFiyatCoz({ birimFiyat: sayiAl("birimFiyat"), malzeme: sayiAl("malzeme"), iscilik: sayiAl("iscilik"), taseron: sayiAl("taseron"), makine: sayiAl("makine") });
      if (f.birimFiyat.isNaN() || f.birimFiyat.isZero()) { hatalar.push(`Satır ${r}: fiyat yok`); continue; }
      kayitlar.push({
        kutuphaneId, pozNo, tanim: al("tanim") || pozNo, birim,
        birimFiyat: f.birimFiyat, malzemeFiyat: f.malzeme, iscilikFiyat: f.iscilik, taseronFiyat: f.taseron, makineFiyat: f.makine,
      });
    }
    if (kayitlar.length === 0) throw new IslemHatasi(`Aktarılacak geçerli satır yok. ${hatalar.slice(0, 5).join("; ")}`);

    await prisma.$transaction(
      kayitlar.map((k) =>
        prisma.poz.upsert({
          where: { kutuphaneId_pozNo: { kutuphaneId, pozNo: k.pozNo } },
          create: k,
          update: { tanim: k.tanim, birim: k.birim, birimFiyat: k.birimFiyat, malzemeFiyat: k.malzemeFiyat, iscilikFiyat: k.iscilikFiyat, taseronFiyat: k.taseronFiyat, makineFiyat: k.makineFiyat },
        }),
      ),
    );
    await auditLog({ userId: u.id, varlik: "PozKutuphanesi", varlikId: kutuphaneId, islem: "EXCEL_ICE_AKTAR", sonraki: { adet: kayitlar.length, hatalar } });
    revalidatePath(`/poz-kutuphanesi/${kutuphaneId}`);
    return `${kayitlar.length} poz aktarıldı.${hatalar.length ? ` ${hatalar.length} satır atlandı: ${hatalar.slice(0, 3).join("; ")}${hatalar.length > 3 ? "…" : ""}` : ""}`;
  });
}
