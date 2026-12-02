import { describe, expect, it } from "vitest";
import { ekipmanHesapla, mesaiSaatUcreti, puantajHesapla, taseronIscilikHesapla, ucretliGun, yevmiye } from "./hesap";

const a = { gunlukCalismaSaati: 9, fazlaMesaiKatsayisi: 1.5 };

describe("personel puantajı", () => {
  const gunluk = { ucretTipi: "GUNLUK" as const, gunlukUcret: "1800" };
  it("yevmiye ve mesai saat ücreti", () => {
    expect(yevmiye(gunluk, a).toFixed(2)).toBe("1800.00");
    expect(mesaiSaatUcreti(gunluk, a).toFixed(2)).toBe("300.00"); // 1800/9 × 1,5
    expect(yevmiye({ ucretTipi: "SAATLIK", saatlikUcret: "220" }, a).toFixed(2)).toBe("1980.00");
    expect(yevmiye({ ucretTipi: "AYLIK", aylikUcret: "60000" }, a).toFixed(2)).toBe("2000.00");
  });
  it("tam gün + 2 saat mesai", () => {
    expect(puantajHesapla({ kod: "CALISTI", gun: 1, mesaiSaat: 2 }, gunluk, a).tutar.toFixed(2)).toBe("2400.00");
  });
  it("yarım gün", () => {
    expect(puantajHesapla({ kod: "CALISTI", gun: 0.5, mesaiSaat: 0 }, gunluk, a).tutar.toFixed(2)).toBe("900.00");
  });
  it("kartta özel mesai ücreti varsa o kullanılır", () => {
    expect(puantajHesapla({ kod: "CALISTI", gun: 1, mesaiSaat: 3 }, { ...gunluk, fazlaMesaiSaatUcreti: "250" }, a).tutar.toFixed(2)).toBe("2550.00");
  });
  it("durum kodlarının ücrete etkisi", () => {
    expect(ucretliGun("YILLIK_IZIN", 0, "GUNLUK").toNumber()).toBe(1);
    expect(ucretliGun("RAPORLU", 1, "GUNLUK").toNumber()).toBe(0);
    expect(ucretliGun("HAFTA_TATILI", 0, "GUNLUK").toNumber()).toBe(0);
    expect(ucretliGun("HAFTA_TATILI", 0, "AYLIK").toNumber()).toBe(1);
    // izinli günde girilen mesai sayılmaz
    expect(puantajHesapla({ kod: "IZIN_UCRETLI", gun: 0, mesaiSaat: 4 }, gunluk, a).tutar.toFixed(2)).toBe("1800.00");
  });
});

describe("ekipman puantajı", () => {
  it("saatlik", () => expect(ekipmanHesapla({ birim: "SAAT", birimFiyat: "1500" }, { calismaSaati: "7.5" }).tutar.toFixed(2)).toBe("11250.00"));
  it("seferlik", () => expect(ekipmanHesapla({ birim: "SEFER", birimFiyat: "850" }, { calismaSaati: 8, seferSayisi: 14 }).tutar.toFixed(2)).toBe("11900.00"));
  it("günlük: çalıştıysa 1 gün", () => {
    expect(ekipmanHesapla({ birim: "GUN", birimFiyat: "9000" }, { calismaSaati: 3 }).tutar.toFixed(2)).toBe("9000.00");
    expect(ekipmanHesapla({ birim: "GUN", birimFiyat: "9000" }, { calismaSaati: 0 }).tutar.toFixed(2)).toBe("0.00");
  });
  it("aylık kira günlük paya bölünür", () => expect(ekipmanHesapla({ birim: "AY", birimFiyat: "180000" }, { calismaSaati: 8 }).tutar.toFixed(2)).toBe("6000.00"));
});

describe("taşeron işçilik (adam-gün)", () => {
  it("8 kişi × 1 gün × 2.000 + 16 saat mesai", () => {
    const r = taseronIscilikHesapla({ kisiSayisi: 8, gunDegeri: 1, fazlaMesaiSaat: 16, adamGunFiyati: "2000" }, a);
    expect(r.adamGun.toNumber()).toBe(8);
    expect(r.mesaiSaatUcreti.toFixed(2)).toBe("333.33");
    expect(r.tutar.toFixed(2)).toBe("21333.28");
  });
});

import { tcGecerli } from "@/modules/personel/tc";
describe("TC kimlik no", () => {
  it("algoritmaya uyanı kabul eder, uymayanı reddeder", () => {
    expect(tcGecerli("10000000146")).toBe(true);
    expect(tcGecerli("12345678901")).toBe(false);
    expect(tcGecerli("01234567890")).toBe(false);
  });
});
