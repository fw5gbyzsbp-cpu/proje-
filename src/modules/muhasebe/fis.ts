/**
 * Muhasebe aktarımı: faturalar ve finans hareketlerinden yevmiye fişi satırları (Tek Düzen Hesap Planı).
 * Saf ve test edilebilir; her fiş borç = alacak dengelidir.
 *
 * Alış faturası:   B 170/153 (matrah)  B 191 KDV  /  A 320 cari (toplam − tevkifat)  A 360 tevkifat
 * Satış faturası:  B 120 cari (toplam − tevkifat)  /  A 600/350 (matrah)  A 391 KDV (KDV − tevkifat)
 * Tahsilat:        B 102/100  /  A 120 cari        Ödeme:  B 320 cari  /  A 102/100
 * Masraf:          B 780  /  A 102/100              Gelir:  B 102/100  /  A 642        Virman: B hedef / A kaynak
 */
import { d, type SayiGirdi } from "@/lib/para";

export type HesapKodlari = {
  kasa: string; banka: string; alicilar: string; saticilar: string; indirilecekKdv: string; hesaplananKdv: string; tevkifat: string;
  gider: string; gelir: string; finansmanGideri: string; faizGeliri: string; cariAltHesap: boolean;
};
export const VARSAYILAN_KODLAR: HesapKodlari = {
  kasa: "100", banka: "102", alicilar: "120", saticilar: "320", indirilecekKdv: "191", hesaplananKdv: "391", tevkifat: "360",
  gider: "170", gelir: "600", finansmanGideri: "780", faizGeliri: "642", cariAltHesap: true,
};

export type Cari = { kod: string; unvan: string } | null;
export type Hesap = { tur: "B" | "K"; ad: string; muhasebeKodu: string | null } | null;
export type FaturaGirdi = { tur: "FATURA"; id: string; yon: "ALIS" | "SATIS"; faturaNo: string; tarih: Date; cari: Cari; tutar: SayiGirdi; kdvTutari: SayiGirdi; tevkifatTutari: SayiGirdi; proje?: string | null };
export type HareketGirdi = { tur: "HAREKET"; id: string; tip: "ODEME" | "TAHSILAT" | "VIRMAN" | "MASRAF" | "GELIR"; tarih: Date; tutar: SayiGirdi; cari: Cari; hesap: Hesap; hedef: Hesap; belgeNo: string | null; aciklama: string | null; proje?: string | null };
export type FisSatiri = { fisNo: number; tarih: Date; hesapKodu: string; cariKodu: string; aciklama: string; borc: string; alacak: string; belgeNo: string; kaynakId: string };

const hesapKodu = (h: Hesap, k: HesapKodlari) => h?.muhasebeKodu?.trim() || (h?.tur === "K" ? k.kasa : k.banka);
/** Cari kodu zaten bir hesap koduysa (120.01.005 gibi) olduğu gibi; değilse ana hesap + "." + cari kodu */
const cariKodu = (ana: string, c: Cari, k: HesapKodlari) => {
  if (!c || !k.cariAltHesap) return ana;
  return /^\d{3}\./.test(c.kod) ? c.kod : `${ana}.${c.kod}`;
};

export function fisUret(kayitlar: (FaturaGirdi | HareketGirdi)[], kodlar: HesapKodlari = VARSAYILAN_KODLAR, ilkFisNo = 1): FisSatiri[] {
  const satirlar: FisSatiri[] = [];
  const sirali = [...kayitlar].sort((a, b) => a.tarih.getTime() - b.tarih.getTime() || a.id.localeCompare(b.id));
  let no = ilkFisNo;
  for (const x of sirali) {
    const fis: Omit<FisSatiri, "fisNo" | "tarih" | "kaynakId" | "belgeNo">[] = [];
    const ekle = (hesapKodu: string, cari: Cari, aciklama: string, borc: SayiGirdi, alacak: SayiGirdi) => {
      if (d(borc).isZero() && d(alacak).isZero()) return;
      fis.push({ hesapKodu, cariKodu: cari?.kod ?? "", aciklama, borc: d(borc).toFixed(2), alacak: d(alacak).toFixed(2) });
    };
    let belgeNo = "";
    if (x.tur === "FATURA") {
      belgeNo = x.faturaNo;
      const ack = `${x.yon === "ALIS" ? "Alış" : "Satış"} fatura ${x.faturaNo} ${x.cari?.unvan ?? ""}`.trim();
      const tev = d(x.tevkifatTutari ?? 0), kdv = d(x.kdvTutari), mat = d(x.tutar), net = mat.add(kdv).sub(tev);
      if (x.yon === "ALIS") {
        ekle(kodlar.gider, null, ack, mat, 0);
        ekle(kodlar.indirilecekKdv, null, ack, kdv, 0);
        ekle(cariKodu(kodlar.saticilar, x.cari, kodlar), x.cari, ack, 0, net);
        ekle(kodlar.tevkifat, null, `${ack} KDV tevkifatı`, 0, tev);
      } else {
        ekle(cariKodu(kodlar.alicilar, x.cari, kodlar), x.cari, ack, net, 0);
        ekle(kodlar.gelir, null, ack, 0, mat);
        ekle(kodlar.hesaplananKdv, null, ack, 0, kdv.sub(tev));
      }
    } else {
      belgeNo = x.belgeNo ?? "";
      const t = d(x.tutar), kasa = hesapKodu(x.hesap, kodlar);
      const ack = (x.aciklama || { ODEME: "Ödeme", TAHSILAT: "Tahsilat", VIRMAN: "Virman", MASRAF: "Banka masrafı", GELIR: "Faiz geliri" }[x.tip]) + (x.cari ? ` ${x.cari.unvan}` : "");
      if (x.tip === "TAHSILAT") { ekle(kasa, null, ack, t, 0); ekle(cariKodu(kodlar.alicilar, x.cari, kodlar), x.cari, ack, 0, t); }
      if (x.tip === "ODEME") { ekle(cariKodu(kodlar.saticilar, x.cari, kodlar), x.cari, ack, t, 0); ekle(kasa, null, ack, 0, t); }
      if (x.tip === "MASRAF") { ekle(kodlar.finansmanGideri, null, ack, t, 0); ekle(kasa, null, ack, 0, t); }
      if (x.tip === "GELIR") { ekle(kasa, null, ack, t, 0); ekle(kodlar.faizGeliri, null, ack, 0, t); }
      if (x.tip === "VIRMAN") { ekle(hesapKodu(x.hedef, kodlar), null, ack, t, 0); ekle(kasa, null, ack, 0, t); }
    }
    if (!fis.length) continue;
    const b = fis.reduce((s, r) => s.add(r.borc), d(0)), a = fis.reduce((s, r) => s.add(r.alacak), d(0));
    if (!b.eq(a)) throw new Error(`Fiş dengesiz (${belgeNo}): borç ${b} ≠ alacak ${a}`);
    for (const r of fis) satirlar.push({ ...r, fisNo: no, tarih: x.tarih, belgeNo, kaynakId: x.id });
    no++;
  }
  return satirlar;
}
