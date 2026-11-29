import { describe, expect, it } from "vitest";
import { kdvHesapla, kdvDahildenAyir, normalizeSayi, d, topla } from "./para";

describe("para", () => {
  it("TR ve EN sayı biçimlerini çözer", () => {
    expect(normalizeSayi("1.234,56")).toBe("1234.56");
    expect(normalizeSayi("1,234.56")).toBe("1234.56");
    expect(normalizeSayi("12,5")).toBe("12.5");
    expect(normalizeSayi("2.450 ₺")).toBe("2450"); // TR binlik ayırıcı
    expect(normalizeSayi("1.250.000")).toBe("1250000");
    expect(normalizeSayi("8.5")).toBe("8.5");
    expect(normalizeSayi("0.125")).toBe("0.125");
  });

  it("beton: 8.5 m³ × 2.450 TL, %20 KDV", () => {
    const r = kdvHesapla("8.5", "2450", 20);
    expect(r.tutar.toFixed(2)).toBe("20825.00");
    expect(r.kdvTutari.toFixed(2)).toBe("4165.00");
    expect(r.toplamTutar.toFixed(2)).toBe("24990.00");
  });

  it("kuruş yuvarlaması yarım yukarı", () => {
    const r = kdvHesapla("1", "0.125", 0);
    expect(r.tutar.toFixed(2)).toBe("0.13");
    expect(kdvHesapla("3", "33.335", 10).tutar.toFixed(2)).toBe("100.01");
  });

  it("sistem içi değerleri binlik ayracı sanmaz", () => {
    expect(d("1.125").toString()).toBe("1.125");
    expect(d(1.125).toString()).toBe("1.125");
  });

  it("float hatası yok (0.1 + 0.2)", () => {
    expect(topla(["0.1", "0.2"]).eq(d("0.3"))).toBe(true);
  });

  it("KDV dahil tutardan ayırır", () => {
    const r = kdvDahildenAyir("1200", 20);
    expect(r.tutar.toFixed(2)).toBe("1000.00");
    expect(r.kdvTutari.toFixed(2)).toBe("200.00");
  });
});
