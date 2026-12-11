import { describe, expect, it } from "vitest";
import { ayEkle, kdvHesapla, odemePlani, tahsilatDagit } from "./hesap";

const T = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (t: Date) => t.toISOString().slice(0, 10);

describe("ayEkle", () => {
  it("ay sonunu taşırmaz", () => {
    expect(iso(ayEkle(T("2027-01-31"), 1))).toBe("2027-02-28");
    expect(iso(ayEkle(T("2028-01-31"), 1))).toBe("2028-02-29");
    expect(iso(ayEkle(T("2027-01-31"), 2, 31))).toBe("2027-03-31");
    expect(iso(ayEkle(T("2027-11-15"), 3))).toBe("2028-02-15");
  });
});

describe("odemePlani", () => {
  it("peşinat + eşit taksit; kuruş farkı son taksitte, toplam tutar korunur", () => {
    const p = odemePlani({ toplam: 1_000_000, pesinat: 250_000, pesinatTarihi: T("2027-01-10"), taksitSayisi: 7, ilkVade: T("2027-02-28"), periyotAy: 1 });
    expect(p).toHaveLength(8);
    expect(p[0]).toMatchObject({ tur: "PESINAT" });
    expect(p[1].tutar.toNumber()).toBe(107142.85);
    expect(p[7].tutar.toNumber()).toBe(107142.9);
    expect(p.reduce((t, x) => t + x.tutar.toNumber(), 0)).toBeCloseTo(1_000_000, 2);
    expect(iso(p[2].vade)).toBe("2027-03-28");
  });
  it("ara ödeme ve kredi düşülür, vadeye göre sıralanır", () => {
    const p = odemePlani({
      toplam: 3_000_000, pesinat: 600_000, pesinatTarihi: T("2027-01-01"), taksitSayisi: 4, ilkVade: T("2027-02-01"), periyotAy: 3,
      araOdemeler: [{ tarih: T("2027-06-15"), tutar: 400_000 }], kredi: { tarih: T("2027-12-01"), tutar: 1_200_000 },
    });
    expect(p.filter((x) => x.tur === "TAKSIT").map((x) => x.tutar.toNumber())).toEqual([200000, 200000, 200000, 200000]);
    expect(p.map((x) => x.tur)).toEqual(["PESINAT", "TAKSIT", "TAKSIT", "ARA_ODEME", "TAKSIT", "TAKSIT", "KREDI"]);
  });
  it("peşin satış: yalnız peşinat", () => {
    expect(odemePlani({ toplam: 500_000, pesinat: 500_000, pesinatTarihi: T("2027-01-01"), taksitSayisi: 0, ilkVade: T("2027-02-01"), periyotAy: 1 })).toHaveLength(1);
  });
  it("fazla peşinat hata verir", () => {
    expect(() => odemePlani({ toplam: 100, pesinat: 200, pesinatTarihi: T("2027-01-01"), taksitSayisi: 1, ilkVade: T("2027-02-01"), periyotAy: 1 })).toThrow();
  });
});

describe("tahsilatDagit", () => {
  const t = [
    { siraNo: 1, vadeTarihi: T("2027-01-01"), tutar: 100 },
    { siraNo: 2, vadeTarihi: T("2027-02-01"), tutar: 100 },
    { siraNo: 3, vadeTarihi: T("2027-03-01"), tutar: 100 },
  ];
  it("en eski vadeden dağıtır, durumları belirler", () => {
    const r = tahsilatDagit(t, 150, T("2027-02-15"));
    expect(r.map((x) => x.durum)).toEqual(["ODENDI", "GECIKTI", "BEKLIYOR"]);
    expect(r[1].odenen.toNumber()).toBe(50);
    expect(tahsilatDagit(t, 150, T("2027-01-15"))[1].durum).toBe("KISMI");
  });
  it("vade günü gecikme sayılmaz", () => {
    expect(tahsilatDagit(t, 0, T("2027-01-01"))[0].durum).toBe("BEKLIYOR");
  });
});

describe("kdvHesapla", () => {
  it("konut %1", () => expect(kdvHesapla(2_500_000, 1).toplam.toNumber()).toBe(2_525_000));
});
