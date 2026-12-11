import { describe, expect, it } from "vitest";
import { brutNet, netBrut, PARAM_2025, vergi } from "./hesap";

describe("bordro", () => {
  it("vergi dilimleri", () => {
    expect(vergi(100000, PARAM_2025.dilimler).toFixed(2)).toBe("15000.00");
    expect(vergi(200000, PARAM_2025.dilimler).toFixed(2)).toBe("32100.00"); // 158000×%15 + 42000×%20
  });
  it("2025 asgari ücret: net 22.104,67, vergi yok (istisna)", () => {
    const s = brutNet(26005.5, 0, 1, PARAM_2025);
    expect(s.net).toBe("22104.67");
    expect([s.gelirVergisi, s.damga]).toEqual(["0.00", "0.00"]);
    expect(s.sgkIsci).toBe("3640.77");
    expect(s.maliyet).toBe("30621.48"); // + %15,75 SGK (teşvikli) + %2 işsizlik
  });
  it("asgarinin üstü: yalnız fark vergilenir; kümülatif ilerler", () => {
    const ocak = brutNet(50000, 0, 1, PARAM_2025);
    expect(ocak.gvMatrahi).toBe("42500.00");
    expect(ocak.gelirVergisi).toBe("3059.30"); // 42500×%15 − 22104,68×%15
    expect(ocak.damga).toBe("182.12"); // 379,50 − asgari ücretin damgası 197,38
    expect(ocak.net).toBe("39258.58");
    const kasim = brutNet(50000, 42500 * 10, 11, PARAM_2025);
    expect(Number(kasim.gelirVergisi)).toBeGreaterThan(Number(ocak.gelirVergisi)); // üst dilim
  });
  it("SGK tavanı", () => {
    const s = brutNet(300000, 0, 1, PARAM_2025);
    expect(s.sgkMatrahi).toBe("195041.25");
  });
  it("netten brüte, gidiş-dönüş", () => {
    const s = netBrut("39258.58", 0, 1, PARAM_2025);
    expect(s.brut).toBe("50000.00");
    const a = netBrut("22104.67", 0, 1, PARAM_2025);
    expect(a.net).toBe("22104.67");
    expect(Math.abs(Number(a.brut) - 26005.5)).toBeLessThanOrEqual(0.01); // kuruş yuvarlaması
  });
  it("eksik gün: istisna gün oranında", () => {
    const s = brutNet(13002.75, 0, 1, PARAM_2025, 0.5);
    expect(s.gelirVergisi).toBe("0.00");
    expect(s.net).toBe("11052.33");
  });
});
