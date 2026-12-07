import ExcelJS from "exceljs";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { projeVeSirket, raporYetkisi } from "@/modules/rapor/erisim";
import { grupla, RAPORLAR, raporAraligi } from "@/modules/rapor/tanimlar";

const kolon = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const TL = '#,##0.00 "₺"', MIKTAR = "#,##0.###";

/** Formüllü rapor Excel'i: grup ara toplamları ve genel toplam SUBTOTAL(9,…) ile (genel toplam ara toplamları iki kez saymaz) */
export async function GET(req: Request, { params }: { params: Promise<{ tur: string }> }) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  const { tur } = await params;
  const q = new URL(req.url).searchParams;
  const projeId = q.get("projeId") ?? "";
  const tanim = RAPORLAR[tur];
  if (!tanim || !/^[0-9a-f-]{36}$/.test(projeId)) return new Response("Bulunamadı", { status: 404 });
  if (!raporYetkisi(u, projeId, tur)) return new Response("Yetkisiz", { status: 403 });
  const { proje, sirket } = await projeVeSirket(projeId);
  const { bas, bit, basStr, bitStr } = raporAraligi(q.get("bas") ?? undefined, q.get("bit") ?? undefined);
  const fiyatGoster = projeYetkisiVar(u, projeId, "fiyat:goruntule") && q.get("fiyatsiz") !== "1";
  const veri = await tanim.getir(projeId, bas, bit);
  const sutunlar = tanim.sutunlar.filter((s) => fiyatGoster || !s.fiyat);

  const wb = new ExcelJS.Workbook();
  wb.creator = sirket?.unvan ?? "İnşaat ERP";
  const ws = wb.addWorksheet(tanim.baslik.slice(0, 31), { pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }, views: [{ state: "frozen", ySplit: 6 }] });
  const son = kolon(sutunlar.length);
  ws.columns = sutunlar.map((s) => ({ width: s.genislik ?? 14 }));
  ws.mergeCells(`A1:${son}1`); ws.getCell("A1").value = sirket?.unvan ?? ""; ws.getCell("A1").font = { bold: true, size: 13 };
  ws.mergeCells(`A2:${son}2`); ws.getCell("A2").value = tanim.baslik; ws.getCell("A2").font = { bold: true, size: 12 };
  ws.mergeCells(`A3:${son}3`); ws.getCell("A3").value = `${proje.ad} (${proje.kod})${proje.isveren ? ` · İşveren: ${proje.isveren.unvan}` : ""} · ${bas.toLocaleDateString("tr-TR", { timeZone: "UTC" })} – ${bit.toLocaleDateString("tr-TR", { timeZone: "UTC" })}`;
  ws.mergeCells(`A4:${son}4`); ws.getCell("A4").value = veri.ozet.filter((o) => fiyatGoster || !o.fiyat).map((o) => `${o.etiket}: ${o.deger}`).join("   ·   ");
  ws.getCell("A4").font = { size: 9, color: { argb: "FF475569" } };
  const baslik = ws.getRow(6);
  sutunlar.forEach((s, i) => { const c = baslik.getCell(i + 1); c.value = s.baslik; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEA580C" } }; c.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
  baslik.height = 28;

  let r = 7;
  const ilkVeri = r;
  for (const g of grupla(veri.satirlar, tanim.grupla)) {
    ws.mergeCells(`A${r}:${son}${r}`);
    ws.getCell(`A${r}`).value = `${tanim.grupEtiketi}: ${g.ad}`;
    ws.getCell(`A${r}`).font = { bold: true };
    ws.getCell(`A${r}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF7ED" } };
    r++;
    const gBas = r;
    for (const satir of g.satirlar) {
      sutunlar.forEach((s, i) => {
        const c = ws.getRow(r).getCell(i + 1);
        const v = satir[s.anahtar];
        c.value = v === null || v === undefined ? null : s.tip === "tarih" ? new Date(v as Date) : v as string | number;
        if (s.tip === "tarih") c.numFmt = "dd.mm.yyyy";
        if (s.tip === "para") c.numFmt = TL;
        if (s.tip === "miktar") c.numFmt = MIKTAR;
      });
      r++;
    }
    const ara = ws.getRow(r);
    ara.getCell(1).value = "Ara toplam";
    ara.font = { bold: true, color: { argb: "FF334155" } };
    sutunlar.forEach((s, i) => {
      if (!s.toplam) return;
      const k = kolon(i + 1);
      const c = ara.getCell(i + 1);
      c.value = { formula: `SUBTOTAL(9,${k}${gBas}:${k}${r - 1})`, result: g.satirlar.reduce((t, x) => t + Number(x[s.anahtar] ?? 0), 0) };
      c.numFmt = s.tip === "para" ? TL : MIKTAR;
      c.border = { top: { style: "thin" } };
    });
    r++;
  }
  const genel = ws.getRow(r + 1);
  genel.getCell(1).value = `GENEL TOPLAM (${veri.satirlar.length} satır)`;
  genel.font = { bold: true };
  sutunlar.forEach((s, i) => {
    if (!s.toplam || veri.satirlar.length === 0) return;
    const k = kolon(i + 1);
    const c = genel.getCell(i + 1);
    c.value = { formula: `SUBTOTAL(9,${k}${ilkVeri}:${k}${r - 1})`, result: veri.satirlar.reduce((t, x) => t + Number(x[s.anahtar] ?? 0), 0) };
    c.numFmt = s.tip === "para" ? TL : MIKTAR;
    c.border = { top: { style: "double" } };
  });
  ws.autoFilter = { from: "A6", to: `${son}6` };
  ws.headerFooter.oddFooter = `&L${tanim.baslik}&RSayfa &P / &N`;

  const buf = await wb.xlsx.writeBuffer();
  const ad = `${proje.kod}_${tur}_${basStr}_${bitStr}${fiyatGoster ? "" : "_fiyatsiz"}.xlsx`;
  return new Response(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(ad)}`, "Cache-Control": "private, no-store" } });
}
