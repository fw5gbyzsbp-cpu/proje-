import { describe, expect, it } from "vitest";
import { agirlikliYuzde, DonguHatasi, planla, planYuzde } from "./hesap";

describe("planla", () => {
  const akt = [
    { id: "kazi", bas: 100, sure: 10 },
    { id: "temel", bas: 0, sure: 20 },
    { id: "iskele", bas: 0, sure: 5 },
    { id: "duvar", bas: 0, sure: 15 },
  ];
  it("FS ve SS bağımlılıklarıyla ileri geçiş, kritik yol", () => {
    const r = planla(akt, [
      { oncekiId: "kazi", sonrakiId: "temel", tip: "FS", gecikmeGun: 0 },
      { oncekiId: "kazi", sonrakiId: "iskele", tip: "SS", gecikmeGun: 2 },
      { oncekiId: "temel", sonrakiId: "duvar", tip: "FS", gecikmeGun: 3 },
    ]);
    expect(r.get("kazi")).toMatchObject({ bas: 100, bit: 109, kritik: true });
    expect(r.get("temel")).toMatchObject({ bas: 110, bit: 129, kritik: true });
    expect(r.get("duvar")).toMatchObject({ bas: 133, bit: 147, kritik: true });
    expect(r.get("iskele")).toMatchObject({ bas: 102, bit: 106, kritik: false, bolluk: 41 });
  });
  it("FF ve SF", () => {
    const r = planla([{ id: "a", bas: 10, sure: 10 }, { id: "b", bas: 0, sure: 4 }, { id: "c", bas: 0, sure: 3 }], [
      { oncekiId: "a", sonrakiId: "b", tip: "FF", gecikmeGun: 2 },
      { oncekiId: "a", sonrakiId: "c", tip: "SF", gecikmeGun: 0 },
    ]);
    expect(r.get("b")).toMatchObject({ bas: 18, bit: 21 });
    expect(r.get("c")).toMatchObject({ bas: 8, bit: 10 });
  });
  it("öncülsüz aktivite kendi tarihinde kalır, bağımsız kısa iş kritik değildir", () => {
    const r = planla([{ id: "a", bas: 0, sure: 30 }, { id: "b", bas: 5, sure: 5 }], []);
    expect(r.get("b")).toMatchObject({ bas: 5, bit: 9, bolluk: 20, kritik: false });
    expect(r.get("a")!.kritik).toBe(true);
  });
  it("döngü yakalanır", () => {
    expect(() => planla([{ id: "a", bas: 0, sure: 1 }, { id: "b", bas: 0, sure: 1 }], [
      { oncekiId: "a", sonrakiId: "b", tip: "FS", gecikmeGun: 0 }, { oncekiId: "b", sonrakiId: "a", tip: "FS", gecikmeGun: 0 },
    ])).toThrow(DonguHatasi);
  });
});

describe("yüzdeler", () => {
  it("planlanan yüzde doğrusal, bitişte 100", () => {
    expect(planYuzde(10, 19, 9)).toBe(0);
    expect(planYuzde(10, 19, 14)).toBe(50);
    expect(planYuzde(10, 19, 19)).toBe(100);
  });
  it("ağırlıklı ortalama; ağırlık yoksa eşit", () => {
    expect(agirlikliYuzde([{ agirlik: 3, yuzde: 100 }, { agirlik: 1, yuzde: 0 }])).toBe(75);
    expect(agirlikliYuzde([{ agirlik: 0, yuzde: 100 }, { agirlik: 0, yuzde: 0 }])).toBe(50);
  });
});
