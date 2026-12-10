import { describe, expect, it } from "vitest";
import { mutabakatSatiri, teorikTuketim } from "./hesap";

describe("teorikTuketim", () => {
  it("metraj × norm, fire oranı ayrı; aynı malzeme kalemlerden toplanır", () => {
    const m = teorikTuketim([
      { malzemeId: "bims", metraj: 400, birimBasinaMiktar: 12.5, fireOrani: 3 },
      { malzemeId: "bims", metraj: 100, birimBasinaMiktar: 10, fireOrani: 5 },
      { malzemeId: "harc", metraj: 400, birimBasinaMiktar: 0.02, fireOrani: 0 },
    ]);
    expect(m.get("bims")!.teorik.toNumber()).toBe(6000);
    expect(m.get("bims")!.fire.toNumber()).toBe(200); // 150 + 50
    expect(m.get("harc")!.teorik.toNumber()).toBe(8);
  });
});

describe("mutabakatSatiri", () => {
  it("fazla kullanım fiyatla kesintiye döner", () => {
    const r = mutabakatSatiri({ verilen: 6500, iade: 100, teorik: 6000, izinliFire: 200, birimFiyat: 18.5, oncekiKesinti: 0 });
    expect(r.fazlaKullanim.toNumber()).toBe(200);
    expect(r.kesintiTutari.toNumber()).toBe(3700);
  });
  it("tasarrufta kesinti yok, fazla negatif görünür", () => {
    const r = mutabakatSatiri({ verilen: 5000, iade: 0, teorik: 6000, izinliFire: 200, birimFiyat: 18.5, oncekiKesinti: 0 });
    expect(r.fazlaKullanim.toNumber()).toBe(-1200);
    expect(r.kesintiTutari.toNumber()).toBe(0);
  });
  it("kümülatif: önceki mutabakatta kesilen düşülür, eksiye inmez", () => {
    expect(mutabakatSatiri({ verilen: 6500, iade: 0, teorik: 6000, izinliFire: 200, birimFiyat: 10, oncekiKesinti: 1000 }).kesintiTutari.toNumber()).toBe(2000);
    expect(mutabakatSatiri({ verilen: 6300, iade: 0, teorik: 6000, izinliFire: 200, birimFiyat: 10, oncekiKesinti: 3000 }).kesintiTutari.toNumber()).toBe(0);
  });
});
