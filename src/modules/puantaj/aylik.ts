import "server-only";
import { prisma } from "@/lib/prisma";
import { d, Decimal } from "@/lib/para";
import type { PuantajKodu } from "@/modules/saha/hesap";

export function ayCoz(ay?: string) {
  const m = /^(\d{4})-(\d{2})$/.exec(ay ?? "");
  const simdi = new Date();
  const yil = m ? Number(m[1]) : simdi.getUTCFullYear();
  const no = m ? Number(m[2]) : simdi.getUTCMonth() + 1;
  const bas = new Date(Date.UTC(yil, no - 1, 1));
  const bit = new Date(Date.UTC(yil, no, 0));
  return { yil, ay: no, bas, bit, gunSayisi: bit.getUTCDate(), anahtar: `${yil}-${String(no).padStart(2, "0")}` };
}

export interface AylikSatir {
  personelId: string; adSoyad: string; tcKimlikNo: string | null; meslek: string; taseron: string | null; ucretTipi: string;
  gunler: (PuantajKodu | null)[]; gunDegerleri: number[];
  calisilanGun: Decimal; ucretliIzin: Decimal; raporlu: number; devamsiz: number; ucretsizIzin: number; mesaiSaat: Decimal; tutar: Decimal;
}

/** Projenin aylık puantaj matrisi (kişi × gün) ve toplamları */
export async function aylikPuantaj(projeId: string, ay?: string) {
  const a = ayCoz(ay);
  const kayitlar = await prisma.puantaj.findMany({
    where: { projeId, deletedAt: null, tarih: { gte: a.bas, lte: a.bit } },
    include: { personel: { include: { meslek: true, taseron: { select: { unvan: true } } } } },
    orderBy: { tarih: "asc" },
  });
  const satirlar = new Map<string, AylikSatir>();
  for (const k of kayitlar) {
    let s = satirlar.get(k.personelId);
    if (!s) {
      s = {
        personelId: k.personelId, adSoyad: k.personel.adSoyad, tcKimlikNo: k.personel.tcKimlikNo, meslek: k.personel.meslek.ad,
        taseron: k.personel.taseron?.unvan ?? null, ucretTipi: k.personel.ucretTipi,
        gunler: Array(a.gunSayisi).fill(null), gunDegerleri: Array(a.gunSayisi).fill(0),
        calisilanGun: d(0), ucretliIzin: d(0), raporlu: 0, devamsiz: 0, ucretsizIzin: 0, mesaiSaat: d(0), tutar: d(0),
      };
      satirlar.set(k.personelId, s);
    }
    const i = k.tarih.getUTCDate() - 1;
    s.gunler[i] = k.durum;
    s.gunDegerleri[i] = Number(k.gunDegeri);
    if (k.durum === "CALISTI") s.calisilanGun = s.calisilanGun.add(k.gunDegeri);
    if (["IZIN_UCRETLI", "YILLIK_IZIN", "RESMI_TATIL"].includes(k.durum)) s.ucretliIzin = s.ucretliIzin.add(1);
    if (k.durum === "RAPORLU") s.raporlu++;
    if (k.durum === "DEVAMSIZ") s.devamsiz++;
    if (k.durum === "IZIN_UCRETSIZ") s.ucretsizIzin++;
    s.mesaiSaat = s.mesaiSaat.add(k.fazlaMesaiSaat);
    s.tutar = s.tutar.add(k.tutar);
  }
  const liste = [...satirlar.values()].sort((x, y) => (x.taseron ?? "").localeCompare(y.taseron ?? "", "tr") || x.adSoyad.localeCompare(y.adSoyad, "tr"));
  const kapanis = await prisma.aylikPuantajKapanisi.findUnique({ where: { projeId_yil_ay: { projeId, yil: a.yil, ay: a.ay } } });
  return { ...a, satirlar: liste, kapanis };
}
