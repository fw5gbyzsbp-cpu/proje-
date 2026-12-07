import { describe, expect, it } from "vitest";
import { alanBul, baslikSatiriBul, capSutunu, eslestir, sayiCoz, tarihCoz, turTahmin } from "./eslestirme";

describe("başlık eşleme", () => {
  it("beton başlıkları", () => {
    expect(eslestir(["Tarih", "İrs. No", "Araç Plaka", "Firma", "Beton Cinsi", "Miktar (m3)", "Döküm Yeri", "B.Fiyat", "Tutar", "KDV %"], "beton"))
      .toEqual(["tarih", "irsaliyeNo", "plaka", "tedarikci", "betonSinifi", "miktarM3", "dokumMahalli", "birimFiyat", "tutar", "kdvOrani"]);
  });
  it("demir geniş format çap sütunları", () => {
    expect(["Ø8", "Q10", "12 mm", "fi 14", "Ø 16", "20", "Ø33"].map(capSutunu)).toEqual([8, 10, 12, 14, 16, 20, null]);
    expect(eslestir(["Tarih", "Fiş No", "Ø8", "Ø12", "Ton Fiyatı"], "demir")).toEqual(["tarih", "irsaliyeNo", "cap_8", "cap_12", "tonFiyati"]);
  });
  it("demir uzun format", () => {
    expect(eslestir(["Tarih", "İrsaliye", "Çap", "Ağırlık (kg)", "Birim Fiyat Ton"], "demir")).toEqual(["tarih", "irsaliyeNo", "cap", "kg", "tonFiyati"]);
  });
  it("aynı alan iki kez atanmaz", () => {
    expect(eslestir(["Tarih", "Teslim Tarihi"], "beton")).toEqual(["tarih", null]);
  });
  it("tanınmayan başlık null", () => expect(alanBul("Şoför telefonu", "beton")).toBeNull());
});

describe("tür tahmini", () => {
  it("beton", () => expect(turTahmin("Sayfa1", ["Tarih", "İrsaliye", "Sınıf", "m3", "Döküm Yeri"], "C30 B Blok").tur).toBe("beton"));
  it("demir (sayfa adı + çap sütunları)", () => expect(turTahmin("Demir 2025", ["Tarih", "İrs", "Ø8", "Ø10", "Ø12"], "").tur).toBe("demir"));
  it("bims (veri içeriğinden)", () => expect(turTahmin("Sayfa3", ["Tarih", "Malzeme", "Palet", "Adet"], "Bims 19'luk").tur).toBe("duvar"));
  it("ilgisiz sayfa", () => expect(turTahmin("Notlar", ["Ad", "Telefon"], "Ahmet").tur).toBeNull());
});

describe("değer çözümleme", () => {
  it("tarih biçimleri", () => {
    expect(tarihCoz("12.03.2026")).toBe("2026-03-12");
    expect(tarihCoz("5/3/26")).toBe("2026-03-05");
    expect(tarihCoz(46093)).toBe("2026-03-12"); // Excel seri numarası
    expect(tarihCoz(new Date(Date.UTC(2026, 2, 12)))).toBe("2026-03-12");
    expect(tarihCoz("31.02.2026")).toBeNull();
    expect(tarihCoz("tarih")).toBeNull();
  });
  it("sayı biçimleri", () => {
    expect(sayiCoz("1.250,50 ₺")!.toString()).toBe("1250.5");
    expect(sayiCoz("%20")!.toString()).toBe("20");
    expect(sayiCoz("9,5 m³")!.toString()).toBe("9.5");
    expect(sayiCoz(1.125)!.toString()).toBe("1.125");
    expect(sayiCoz({ result: 42 })!.toString()).toBe("42");
    expect(sayiCoz("—")).toBeNull();
  });
  it("başlık satırı üstteki antet satırlarını atlar", () => {
    expect(baslikSatiriBul([["ABC İNŞAAT"], ["Beton Takip Çizelgesi 2025"], [], ["Tarih", "İrsaliye No", "Sınıf", "m3"], ["01.03.2025", "A-1", "C30", 9]])).toBe(3);
  });
});
