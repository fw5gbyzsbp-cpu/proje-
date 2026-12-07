import { describe, expect, it } from "vitest";
import { satinalmaAsamalari, teklifKiyasla } from "./hesap";

describe("teklif kıyaslama", () => {
  const kalemler = [{ id: "demir", miktar: "12" }, { id: "cimento", miktar: "200" }];
  const teklifler = [
    { id: "A", vadeGun: 30, teslimGun: 3, kalemler: [{ talepKalemiId: "demir", birimFiyat: "28500", kdvOrani: 20 }, { talepKalemiId: "cimento", birimFiyat: "310", kdvOrani: 20 }] },
    { id: "B", vadeGun: 60, teslimGun: 5, kalemler: [{ talepKalemiId: "demir", birimFiyat: "28200", kdvOrani: 20 }, { talepKalemiId: "cimento", birimFiyat: "335", kdvOrani: 20 }] },
    { id: "C", vadeGun: 0, teslimGun: 1, kalemler: [{ talepKalemiId: "demir", birimFiyat: "27900", kdvOrani: 20 }] }, // çimento yok
  ];
  const r = teklifKiyasla(kalemler, teklifler);
  it("teklif toplamları", () => {
    expect(r.teklifler.get("A")!.tutar.toFixed(2)).toBe("404000.00"); // 342.000 + 62.000
    expect(r.teklifler.get("B")!.tutar.toFixed(2)).toBe("405400.00"); // 338.400 + 67.000
    expect(r.teklifler.get("A")!.toplam.toFixed(2)).toBe("484800.00");
  });
  it("eksik teklif en ucuz sayılmaz", () => {
    expect(r.teklifler.get("C")!.tam).toBe(false);
    expect(r.teklifler.get("C")!.eksikKalem).toBe(1);
    expect(r.enUcuzTeklif).toBe("A");
  });
  it("kalem bazında en ucuz ve birleşik en iyi", () => {
    expect([...r.enUcuzKalem.get("demir")!]).toEqual(["C"]);
    expect([...r.enUcuzKalem.get("cimento")!]).toEqual(["A"]);
    expect(r.kalemBazliEnIyi!.toFixed(2)).toBe("396800.00"); // 12×27.900 + 200×310
  });
});

describe("satın alma aşamaları", () => {
  const d = (x: ReturnType<typeof satinalmaAsamalari>) => x.map((a) => a.durum).join(",");
  it("onayda", () => expect(d(satinalmaAsamalari({ talepDurum: "ONAYDA", onayBekleyen: "Şantiye Şefi onayında", teklifSayisi: 0 }))).toBe("tamam,aktif,bekliyor,bekliyor,bekliyor,bekliyor"));
  it("teklif toplanıyor", () => expect(d(satinalmaAsamalari({ talepDurum: "TEKLIF_TOPLANIYOR", teklifSayisi: 2 }))).toBe("tamam,tamam,tamam,aktif,bekliyor,bekliyor"));
  it("sipariş onayda", () => expect(d(satinalmaAsamalari({ talepDurum: "SIPARISE_DONUSTU", teklifSayisi: 3, siparis: { durum: "ONAYDA" } }))).toBe("tamam,tamam,tamam,tamam,aktif,bekliyor"));
  it("kısmi teslim", () => {
    const a = satinalmaAsamalari({ talepDurum: "SIPARISE_DONUSTU", teklifSayisi: 3, siparis: { durum: "KISMI_TESLIM", teslimYuzde: 40 } });
    expect(d(a)).toBe("tamam,tamam,tamam,tamam,tamam,aktif");
    expect(a[5].detay).toBe("%40 teslim");
  });
  it("talep reddedildi", () => expect(d(satinalmaAsamalari({ talepDurum: "REDDEDILDI", teklifSayisi: 0 }))).toBe("tamam,red,bekliyor,bekliyor,bekliyor,bekliyor"));
});
