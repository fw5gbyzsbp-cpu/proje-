import { describe, expect, it } from "vitest";
import { agacKur, agaciDuzlestir, revizyonKarsilastir, toplamBilesen, type KalemGirdi } from "./hesap";

const k = (id: string, parentId: string | null, siraNo: number, o: Partial<KalemGirdi> & { pozNo?: string; tanim?: string; oncekiKalemId?: string | null } = {}) => ({
  id, parentId, siraNo, grup: false, miktar: "0", birimFiyat: "0", tutar: "0",
  malzemeBirimFiyat: "0", iscilikBirimFiyat: "0", taseronBirimFiyat: "0", makineBirimFiyat: "0",
  pozNo: null as string | null, tanim: id, oncekiKalemId: null as string | null, ...o,
});

describe("keşif ağacı", () => {
  const kalemler = [
    k("kaba", null, 1, { grup: true }),
    k("beton", "kaba", 1, { miktar: "100", birimFiyat: "2450", tutar: "245000", malzemeBirimFiyat: "1800", iscilikBirimFiyat: "350", makineBirimFiyat: "300" }),
    k("demir", "kaba", 2, { miktar: "12", birimFiyat: "28000", tutar: "336000", malzemeBirimFiyat: "24000", taseronBirimFiyat: "4000" }),
    k("ince", null, 2, { grup: true }),
    k("siva", "ince", 1, { miktar: "500", birimFiyat: "180", tutar: "90000" }), // kırılımsız
  ];
  const agac = agacKur(kalemler);

  it("numaralandırır", () => {
    expect(agaciDuzlestir(agac).map((n) => n.numara)).toEqual(["1", "1.1", "1.2", "2", "2.1"]);
  });
  it("grup toplamlarını ve bileşenleri hesaplar", () => {
    expect(agac[0].bilesen.toplam.toFixed(2)).toBe("581000.00");
    expect(agac[0].bilesen.malzeme.toFixed(2)).toBe("468000.00");
    expect(agac[0].bilesen.taseron.toFixed(2)).toBe("48000.00");
    const t = toplamBilesen(agac);
    expect(t.toplam.toFixed(2)).toBe("671000.00");
    expect(t.kirilimsiz.toFixed(2)).toBe("90000.00");
  });
});

describe("revizyon karşılaştırma", () => {
  it("değişen, yeni ve silinen kalemleri bulur", () => {
    const eski = [k("a", null, 1, { miktar: "10", birimFiyat: "5", tutar: "50" }), k("b", null, 2, { miktar: "1", birimFiyat: "100", tutar: "100" })];
    const yeni = [
      k("a2", null, 1, { miktar: "12", birimFiyat: "5", tutar: "60", oncekiKalemId: "a" }),
      k("c", null, 2, { miktar: "2", birimFiyat: "20", tutar: "40" }),
    ];
    const r = revizyonKarsilastir(eski, yeni);
    expect(r.map((s) => s.durum).sort()).toEqual(["DEGISTI", "SILINDI", "YENI"]);
    expect(r.reduce((t, s) => t + s.fark.toNumber(), 0)).toBe(-50);
  });
});
