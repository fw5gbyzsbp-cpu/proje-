import { describe, expect, it } from "vitest";
import { izinGunu, kalanGun, toplamYillikHak, yillikIzinHakki } from "./hesap";

const t = (s: string) => new Date(`${s}T00:00:00Z`);

describe("İK hesapları", () => {
  it("yıllık izin hakkı kıdeme göre", () => {
    expect(yillikIzinHakki(0)).toBe(0);
    expect(yillikIzinHakki(1)).toBe(14);
    expect(yillikIzinHakki(5)).toBe(20);
    expect(yillikIzinHakki(15)).toBe(26);
    expect(yillikIzinHakki(2, 52)).toBe(20);
    expect(yillikIzinHakki(2, 18)).toBe(20);
  });
  it("toplam hak tamamlanan yılların toplamı", () => {
    expect(toplamYillikHak(t("2020-03-10"), t("2026-03-09"))).toBe(14 * 4 + 20);
    expect(toplamYillikHak(t("2020-03-10"), t("2026-03-10"))).toBe(14 * 4 + 20 * 2);
    expect(toplamYillikHak(null, t("2026-01-01"))).toBe(0);
  });
  it("izin günü pazarları saymaz", () => {
    expect(izinGunu(t("2026-12-07"), t("2026-12-13"))).toBe(6); // Pzt–Paz
    expect(izinGunu(t("2026-12-13"), t("2026-12-13"))).toBe(0);
    expect(izinGunu(t("2026-12-10"), t("2026-12-09"))).toBe(0);
  });
  it("kalan gün", () => {
    expect(kalanGun(t("2026-12-20"), t("2026-12-09"))).toBe(11);
    expect(kalanGun(t("2026-12-01"), t("2026-12-09"))).toBe(-8);
  });
});
