import { describe, expect, it } from "vitest";
import { agacKur } from "@/modules/kesif/hesap";
import { dolayliKalemTutari, dolayliToplam } from "@/modules/dolayli/hesap";
import { teklifCetveli, teklifOzeti } from "./hesap";

describe("dolaylı maliyet", () => {
  it("aylık × plan süresi, götürü, oran", () => {
    expect(dolayliKalemTutari({ hesapTipi: "AYLIK", aylikTutar: "85000" }, 18, 0).toFixed(2)).toBe("1530000.00");
    expect(dolayliKalemTutari({ hesapTipi: "AYLIK", aylikTutar: "12000", ayAdedi: "6" }, 18, 0).toFixed(2)).toBe("72000.00");
    expect(dolayliKalemTutari({ hesapTipi: "GOTURU", tutar: "250000" }, 18, 0).toFixed(2)).toBe("250000.00");
    expect(dolayliKalemTutari({ hesapTipi: "ORAN", oran: "1.5" }, 18, "10000000").toFixed(2)).toBe("150000.00");
    expect(dolayliToplam([{ hesapTipi: "GOTURU", tutar: 100 }, { hesapTipi: "ORAN", oran: 10 }], 1, 1000).toFixed(2)).toBe("200.00");
  });
});

describe("teklif", () => {
  it("bedel = (D + DL + risk) × (1 + kâr) − indirim", () => {
    const o = teklifOzeti({ dogrudanMaliyet: "1000000", dolayliMaliyet: "150000", riskOrani: "3", karOrani: "12", indirimTutari: "5000" });
    expect(o.risk.toFixed(2)).toBe("30000.00");
    expect(o.toplamMaliyet.toFixed(2)).toBe("1180000.00");
    expect(o.hedefKar.toFixed(2)).toBe("141600.00");
    expect(o.hedefBedel.toFixed(2)).toBe("1316600.00");
    expect(o.katsayi.toFixed(4)).toBe("1.3166");
  });

  const k = (id: string, parentId: string | null, siraNo: number, o: Record<string, unknown> = {}) => ({
    id, parentId, siraNo, grup: false, miktar: "0", birimFiyat: "0", tutar: "0", malzemeBirimFiyat: "0", iscilikBirimFiyat: "0",
    taseronBirimFiyat: "0", makineBirimFiyat: "0", pozNo: null, tanim: id, birim: "M3", ...o,
  });

  it("cetvel: katsayı birim fiyatlara dağıtılır, gruplar toplanır, toplam hedefe kuruş yakınlığında", () => {
    const agac = agacKur([
      k("g", null, 1, { grup: true }),
      k("a", "g", 1, { miktar: "333.333", birimFiyat: "17.77", tutar: "5923.33" }),
      k("b", "g", 2, { miktar: "12.5", birimFiyat: "2450", tutar: "30625" }),
      k("c", null, 2, { miktar: "1", birimFiyat: "999.99", tutar: "999.99" }),
    ]);
    const D = "37548.32";
    const o = teklifOzeti({ dogrudanMaliyet: D, dolayliMaliyet: "4000", riskOrani: "2", karOrani: "15" });
    const c = teklifCetveli(agac, o.katsayi);
    expect(c.satirlar.map((s) => s.numara)).toEqual(["1", "1.1", "1.2", "2"]);
    const grup = c.satirlar[0];
    expect(grup.tutar.eq(c.satirlar[1].tutar.add(c.satirlar[2].tutar))).toBe(true);
    // her satır: tutar = miktar × teklif BF (kuruş)
    for (const s of c.satirlar.filter((x) => !x.grup)) expect(s.tutar.toFixed(2)).toBe(s.miktar.mul(s.teklifBirimFiyat).toDecimalPlaces(2).toFixed(2));
    // yuvarlama farkı satır sayısı × miktar × 0.005'i geçmez
    expect(c.toplam.sub(o.hedefBedel).abs().lte(2)).toBe(true);
  });
});
