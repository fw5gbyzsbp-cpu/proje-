import { describe, expect, it } from "vitest";
import { betonHesapla, demirHesapla, duvarHesapla, olcuMiktari } from "./hesap";

describe("malzeme girişleri", () => {
  it("beton: 9,5 m³ × 2.450, %20 KDV", () => {
    const r = betonHesapla("9.5", "2450", 20);
    expect(r.tutar.toFixed(2)).toBe("23275.00");
    expect(r.toplamTutar.toFixed(2)).toBe("27930.00");
  });
  it("demir: çap bazında kg, ton fiyatı, boş çaplar atlanır", () => {
    const r = demirHesapla([{ cap: 8, kg: "1250" }, { cap: 12, kg: "3480.5" }, { cap: 16, kg: 0 }, { cap: 20, kg: "2100", tonFiyati: "27500" }], "28500", 20);
    expect(r.satirlar.map((s) => s.cap)).toEqual([8, 12, 20]);
    expect(r.toplamKg.toFixed(3)).toBe("6830.500");
    // 1,25 t × 28.500 = 35.625 ; 3,4805 t × 28.500 = 99.194,25 ; 2,1 t × 27.500 = 57.750
    expect(r.tutar.toFixed(2)).toBe("192569.25");
    expect(r.kdvTutari.toFixed(2)).toBe("38513.85");
  });
  it("bims: 12 palet × 120 adet, adet fiyatı", () => {
    const r = duvarHesapla({ paletAdedi: 12, paletIcerigi: 120, birim: "ADET", birimFiyat: "18.5", kdvOrani: 20 });
    expect(r.adet.toNumber()).toBe(1440);
    expect(r.tutar.toFixed(2)).toBe("26640.00");
  });
  it("bims: palet fiyatı, adet elle girildiyse o", () => {
    const r = duvarHesapla({ paletAdedi: 10, adet: 1180, paletIcerigi: 120, birim: "PALET", birimFiyat: "2200", kdvOrani: 10 });
    expect(r.adet.toNumber()).toBe(1180);
    expect(r.tutar.toFixed(2)).toBe("22000.00");
    expect(r.kdvTutari.toFixed(2)).toBe("2200.00");
  });
  it("imalat ölçüsü: 2 × 4,5 × 2,8 = 25,2 m²; boşsa null", () => {
    expect(olcuMiktari({ adet: 2, en: "4.5", yukseklik: "2.8" })?.toFixed(3)).toBe("25.200");
    expect(olcuMiktari({})).toBeNull();
  });
});
