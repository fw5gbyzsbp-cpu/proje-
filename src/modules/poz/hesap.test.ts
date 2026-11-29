import { describe, expect, it } from "vitest";
import { birimFiyatCoz, tutarHesapla } from "./hesap";

describe("poz birim fiyat", () => {
  it("bileşenlerden birim fiyat üretir", () => {
    const r = birimFiyatCoz({ malzeme: "1800", iscilik: "350", makine: "300" });
    expect(r.birimFiyat.toFixed(2)).toBe("2450.00");
    expect(r.kirilimli).toBe(true);
    expect(r.uyari).toBeNull();
  });
  it("kırılımsız fiyatı korur", () => {
    const r = birimFiyatCoz({ birimFiyat: "512.40" });
    expect(r.birimFiyat.toFixed(2)).toBe("512.40");
    expect(r.kirilimli).toBe(false);
  });
  it("tutarsız toplamda uyarır", () => {
    expect(birimFiyatCoz({ birimFiyat: "100", malzeme: "60", iscilik: "30" }).uyari).toContain("90.00");
  });
  it("tutar = miktar × birim fiyat", () => {
    expect(tutarHesapla("1250.375", "2450").toFixed(2)).toBe("3063418.75");
  });
});
