"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { eylem, type EylemSonucu } from "@/lib/eylem";
import { normalizeSayi } from "@/lib/para";
import { tarih as tarihSema, tarihDate, uuid } from "@/lib/sema";
import { islemYetkisi, IslemHatasi } from "@/modules/yetki/guard";
import { maliyetSil, maliyetYaz, sahaAyarlari, sahaTarihKontrol } from "@/modules/saha/service";
import { puantajHesapla, PUANTAJ_KODU, type PuantajKodu } from "@/modules/saha/hesap";

type Satir = { personelId: string; kod: PuantajKodu | ""; gun: string; mesai: string; aciklama: string };

function satirlariOku(fd: FormData): Satir[] {
  return fd.getAll("pid").map(String).map((personelId) => ({
    personelId,
    kod: (fd.get(`kod_${personelId}`)?.toString() ?? "") as Satir["kod"],
    gun: normalizeSayi(fd.get(`gun_${personelId}`)?.toString() || "1"),
    mesai: normalizeSayi(fd.get(`mesai_${personelId}`)?.toString() || "0"),
    aciklama: fd.get(`not_${personelId}`)?.toString().trim() ?? "",
  }));
}

async function gunuYaz(projeId: string, tarih: Date, satirlar: Satir[], userId: string) {
  const ayar = await sahaAyarlari();
  const personeller = await prisma.personel.findMany({ where: { id: { in: satirlar.map((s) => s.personelId) } }, include: { meslek: true } });
  const pmap = new Map(personeller.map((p) => [p.id, p]));
  const mevcut = await prisma.puantaj.findMany({ where: { projeId, tarih, personelId: { in: satirlar.map((s) => s.personelId) } } });
  const mmap = new Map(mevcut.map((m) => [m.personelId, m]));
  let yazilan = 0, silinen = 0;
  await prisma.$transaction(async (tx) => {
    for (const s of satirlar) {
      const p = pmap.get(s.personelId);
      if (!p) continue;
      const eski = mmap.get(s.personelId);
      if (!s.kod) {
        if (eski && !eski.deletedAt) {
          await tx.puantaj.update({ where: { id: eski.id }, data: { deletedAt: new Date(), version: { increment: 1 } } });
          await maliyetSil(tx, "PUANTAJ", eski.id);
          silinen++;
        }
        continue;
      }
      if (!(s.kod in PUANTAJ_KODU)) throw new IslemHatasi("Geçersiz puantaj kodu.");
      const gun = Number(s.gun), mesai = Number(s.mesai);
      if (s.kod === "CALISTI" && !(gun > 0 && gun <= 1)) throw new IslemHatasi(`${p.adSoyad}: gün değeri 0'dan büyük, en fazla 1 olmalı (yarım gün = 0,5).`);
      if (!(mesai >= 0 && mesai <= 16)) throw new IslemHatasi(`${p.adSoyad}: fazla mesai 0–16 saat arasında olmalı.`);
      const h = puantajHesapla({ kod: s.kod, gun: s.gun, mesaiSaat: s.mesai }, { ucretTipi: p.ucretTipi, gunlukUcret: p.gunlukUcret, saatlikUcret: p.saatlikUcret, aylikUcret: p.aylikUcret, fazlaMesaiSaatUcreti: p.fazlaMesaiSaatUcreti }, ayar);
      const data = {
        durum: s.kod, gunDegeri: h.gunDegeri, fazlaMesaiSaat: h.fazlaMesaiSaat, yevmiye: h.yevmiye, fazlaMesaiSaatUcreti: h.fazlaMesaiSaatUcreti,
        tutar: h.tutar, aciklama: s.aciklama || null, deletedAt: null, olusturanId: userId,
      };
      const kayit = eski
        ? await tx.puantaj.update({ where: { id: eski.id }, data: { ...data, version: { increment: 1 } } })
        : await tx.puantaj.create({ data: { ...data, projeId, personelId: p.id, tarih } });
      await maliyetYaz(tx, {
        projeId, kaynakTipi: "PUANTAJ", kaynakId: kayit.id, tarih, tutar: h.tutar, kesifKalemiId: kayit.kesifKalemiId,
        bilesen: p.taseronCariId ? "TASERON" : p.meslek.varsayilanBilesen, aciklama: `${p.adSoyad} puantaj`,
      });
      yazilan++;
    }
  });
  return { yazilan, silinen };
}

export async function puantajKaydet(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("saha:giris", { projeId });
    const tarih = tarihDate(tarihSema.parse(fd.get("tarih")));
    await sahaTarihKontrol(u, projeId, tarih, { puantaj: true });
    const r = await gunuYaz(projeId, tarih, satirlariOku(fd), u.id);
    await auditLog({ userId: u.id, varlik: "Puantaj", varlikId: projeId, islem: "GUN_KAYDET", sonraki: { tarih, ...r } });
    revalidatePath(`/projeler/${projeId}/puantaj`);
    return `${r.yazilan} kişinin puantajı kaydedildi${r.silinen ? `, ${r.silinen} kayıt kaldırıldı` : ""}.`;
  });
}

/** Son puantaj girilen günü bu güne kopyalar (yalnızca boş olan kişiler için) */
export async function dunuKopyala(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("saha:giris", { projeId });
    const tarih = tarihDate(tarihSema.parse(fd.get("tarih")));
    await sahaTarihKontrol(u, projeId, tarih, { puantaj: true });
    const onceki = await prisma.puantaj.findFirst({ where: { projeId, tarih: { lt: tarih }, deletedAt: null }, orderBy: { tarih: "desc" } });
    if (!onceki) throw new IslemHatasi("Kopyalanacak önceki puantaj bulunamadı.");
    const [kaynak, bugun] = await Promise.all([
      prisma.puantaj.findMany({ where: { projeId, tarih: onceki.tarih, deletedAt: null }, include: { personel: true } }),
      prisma.puantaj.findMany({ where: { projeId, tarih, deletedAt: null }, select: { personelId: true } }),
    ]);
    const dolu = new Set(bugun.map((b) => b.personelId));
    const satirlar: Satir[] = kaynak
      .filter((k) => !dolu.has(k.personelId) && k.personel.aktif && (!k.personel.istenCikis || k.personel.istenCikis >= tarih))
      .map((k) => ({ personelId: k.personelId, kod: k.durum, gun: k.durum === "CALISTI" ? k.gunDegeri.toString() : "1", mesai: "0", aciklama: "" }));
    if (satirlar.length === 0) return "Kopyalanacak yeni kişi yok (herkesin bugünkü puantajı girilmiş).";
    const r = await gunuYaz(projeId, tarih, satirlar, u.id);
    await auditLog({ userId: u.id, varlik: "Puantaj", varlikId: projeId, islem: "GUN_KOPYALA", sonraki: { kaynak: onceki.tarih, tarih, ...r } });
    revalidatePath(`/projeler/${projeId}/puantaj`);
    return `${onceki.tarih.toLocaleDateString("tr-TR", { timeZone: "UTC" })} puantajından ${r.yazilan} kişi kopyalandı (fazla mesailer sıfırlandı).`;
  });
}

export async function ayKapat(_: EylemSonucu, fd: FormData) {
  return eylem(async () => {
    const projeId = uuid.parse(fd.get("projeId"));
    const u = await islemYetkisi("personel:yonet", { projeId });
    const [yil, ay] = String(fd.get("ay")).split("-").map(Number);
    if (!yil || !ay) throw new IslemHatasi("Ay seçin.");
    const ac = fd.get("islem") === "ac";
    if (ac) {
      await prisma.aylikPuantajKapanisi.delete({ where: { projeId_yil_ay: { projeId, yil, ay } } });
    } else {
      await prisma.aylikPuantajKapanisi.create({ data: { projeId, yil, ay, kapatanId: u.id } });
    }
    await auditLog({ userId: u.id, varlik: "AylikPuantajKapanisi", varlikId: projeId, islem: ac ? "AY_AC" : "AY_KAPAT", sonraki: { yil, ay } });
    revalidatePath(`/projeler/${projeId}/puantaj`, "layout");
    return ac ? `${ay}/${yil} puantajı tekrar açıldı.` : `${ay}/${yil} puantajı kapatıldı; artık değiştirilemez. Bordro aktarım dosyasını indirebilirsiniz.`;
  });
}
