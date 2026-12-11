import { describe, expect, it } from "vitest";
import { fisUret, VARSAYILAN_KODLAR } from "./fis";

const T = (s: string) => new Date(`${s}T00:00:00Z`);
const tedarikci = { kod: "T-0001", unvan: "Anadolu Yapı" };
const musteri = { kod: "MUS-0001", unvan: "Hasan Demir" };
const ziraat = { tur: "B" as const, ad: "Ziraat", muhasebeKodu: "102.01.001" };
const kasa = { tur: "K" as const, ad: "Şantiye", muhasebeKodu: null };

describe("fisUret", () => {
  it("tevkifatlı alış faturası dengeli", () => {
    const s = fisUret([{ tur: "FATURA", id: "f1", yon: "ALIS", faturaNo: "ABC1", tarih: T("2026-12-01"), cari: tedarikci, tutar: 53000, kdvTutari: 10600, tevkifatTutari: 80 }]);
    expect(s.map((r) => [r.hesapKodu, r.borc, r.alacak])).toEqual([
      ["170", "53000.00", "0.00"], ["191", "10600.00", "0.00"], ["320.T-0001", "0.00", "63520.00"], ["360", "0.00", "80.00"],
    ]);
    expect(s.every((r) => r.fisNo === 1 && r.belgeNo === "ABC1")).toBe(true);
  });
  it("satış faturası ve tahsilat; banka kodu, kasa varsayılanı, sıra", () => {
    const s = fisUret([
      { tur: "HAREKET", id: "h1", tip: "TAHSILAT", tarih: T("2026-12-05"), tutar: 1000, cari: musteri, hesap: kasa, hedef: null, belgeNo: "M1", aciklama: null },
      { tur: "FATURA", id: "f2", yon: "SATIS", faturaNo: "S1", tarih: T("2026-12-02"), cari: musteri, tutar: 100000, kdvTutari: 1000, tevkifatTutari: 0 },
      { tur: "HAREKET", id: "h2", tip: "ODEME", tarih: T("2026-12-06"), tutar: 500, cari: tedarikci, hesap: ziraat, hedef: null, belgeNo: null, aciklama: "Avans" },
    ], { ...VARSAYILAN_KODLAR, cariAltHesap: false });
    expect(s.filter((r) => r.fisNo === 1).map((r) => r.hesapKodu)).toEqual(["120", "600", "391"]);
    expect(s.filter((r) => r.fisNo === 2).map((r) => [r.hesapKodu, r.borc])).toEqual([["100", "1000.00"], ["120", "0.00"]]);
    expect(s.filter((r) => r.fisNo === 3).map((r) => [r.hesapKodu, r.alacak, r.cariKodu])).toEqual([["320", "0.00", "T-0001"], ["102.01.001", "500.00", ""]]);
  });
  it("cari kodu zaten hesap koduysa tekrar ön ek eklenmez", () => {
    const s = fisUret([{ tur: "FATURA", id: "f", yon: "ALIS", faturaNo: "A1", tarih: T("2026-12-01"), cari: { kod: "320.01.001", unvan: "Beton" }, tutar: 100, kdvTutari: 20, tevkifatTutari: 0 }]);
    expect(s.map((r) => r.hesapKodu)).toEqual(["170", "191", "320.01.001"]);
  });
  it("virman, masraf ve sıfır KDV satırı yazılmaz", () => {
    const s = fisUret([
      { tur: "HAREKET", id: "v", tip: "VIRMAN", tarih: T("2026-12-01"), tutar: 200, cari: null, hesap: ziraat, hedef: kasa, belgeNo: null, aciklama: null },
      { tur: "HAREKET", id: "m", tip: "MASRAF", tarih: T("2026-12-02"), tutar: 15, cari: null, hesap: ziraat, hedef: null, belgeNo: null, aciklama: null },
      { tur: "FATURA", id: "f", yon: "ALIS", faturaNo: "K1", tarih: T("2026-12-03"), cari: tedarikci, tutar: 100, kdvTutari: 0, tevkifatTutari: 0 },
    ]);
    expect(s.filter((r) => r.fisNo === 1).map((r) => r.hesapKodu)).toEqual(["100", "102.01.001"]);
    expect(s.filter((r) => r.fisNo === 2).map((r) => r.hesapKodu)).toEqual(["780", "102.01.001"]);
    expect(s.filter((r) => r.fisNo === 3).map((r) => r.hesapKodu)).toEqual(["170", "320.T-0001"]);
  });
});
