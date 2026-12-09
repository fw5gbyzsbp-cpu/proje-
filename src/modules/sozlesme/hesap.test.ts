import { describe, expect, it } from "vitest";
import { hakedisHesapla, metrajMiktari, tevkifatOrani } from "./hesap";

const taban = { kdvOrani: 20, teminatOrani: 5, avansMahsupOrani: 10, stopajOrani: 0, avansBakiyesi: 100_000, oncekiKumulatifIsTutari: 0 };

describe("hakediş", () => {
  it("ilk hakediş: KDV, teminat, avans mahsubu ve net", () => {
    const s = hakedisHesapla({ ...taban, kalemler: [{ sozlesmeKalemiId: "a", birimFiyat: "150", oncekiMiktar: 0, kumulatifMiktar: "1000" }] });
    expect(s.buDonemIsTutari.toFixed(2)).toBe("150000.00");
    expect(s.kdvTutari.toFixed(2)).toBe("30000.00");
    expect(s.kesintiler.find((k) => k.tip === "TEMINAT")!.tutar.toFixed(2)).toBe("7500.00");
    expect(s.kesintiler.find((k) => k.tip === "AVANS_MAHSUBU")!.tutar.toFixed(2)).toBe("15000.00");
    expect(s.odenecekNetTutar.toFixed(2)).toBe("157500.00"); // 150000 + 30000 − 7500 − 15000
  });
  it("kümülatif: ikinci hakedişte yalnız fark ödenir", () => {
    const s = hakedisHesapla({ ...taban, oncekiKumulatifIsTutari: "150000", kalemler: [{ sozlesmeKalemiId: "a", birimFiyat: "150", oncekiMiktar: "1000", kumulatifMiktar: "1600" }] });
    expect(s.kalemler[0].buDonemMiktar.toFixed(3)).toBe("600.000");
    expect(s.buDonemIsTutari.toFixed(2)).toBe("90000.00");
    expect(s.kumulatifIsTutari.toFixed(2)).toBe("240000.00");
  });
  it("avans mahsubu kalan avansı aşamaz", () => {
    const s = hakedisHesapla({ ...taban, avansBakiyesi: 4000, kalemler: [{ sozlesmeKalemiId: "a", birimFiyat: "100", oncekiMiktar: 0, kumulatifMiktar: "1000" }] });
    expect(s.kesintiler.find((k) => k.tip === "AVANS_MAHSUBU")!.tutar.toFixed(2)).toBe("4000.00");
  });
  it("tevkifat ve ek iş (puantaj) ile diğer kesintiler", () => {
    const s = hakedisHesapla({ ...taban, avansMahsupOrani: 0, teminatOrani: 0, tevkifat: "4/10", ekIsTutari: "10000", digerKesintiler: [{ tip: "CEZA", aciklama: "İSG", tutar: "2500" }],
      kalemler: [{ sozlesmeKalemiId: "a", birimFiyat: "100", oncekiMiktar: 0, kumulatifMiktar: "100" }] });
    expect(s.buDonemIsTutari.toFixed(2)).toBe("20000.00");
    expect(s.kdvTutari.toFixed(2)).toBe("4000.00");
    expect(s.kesintiler.find((k) => k.tip === "KDV_TEVKIFATI")!.tutar.toFixed(2)).toBe("1600.00");
    expect(s.odenecekNetTutar.toFixed(2)).toBe("19900.00"); // 20000 + 4000 − 1600 − 2500
  });
  it("tevkifat oranı ve metraj çarpımı", () => {
    expect(tevkifatOrani("9/10").toString()).toBe("0.9");
    expect(tevkifatOrani("").toString()).toBe("0");
    expect(metrajMiktari({ adet: "2", en: "3.5", boy: "4" })!.toString()).toBe("28");
    expect(metrajMiktari({ miktar: "12.5" })!.toString()).toBe("12.5");
    expect(metrajMiktari({})).toBeNull();
  });
});
