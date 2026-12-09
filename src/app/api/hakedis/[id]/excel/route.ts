import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { BIRIM_ETIKET } from "@/lib/birim";
import { d } from "@/lib/para";
import { KESINTI_AD } from "@/modules/sozlesme/hesap";
import { SOZLESME_TIPI } from "@/modules/sozlesme/service";

const PARA = '#,##0.00 "₺"';
const MIKTAR = "#,##0.###";
const ANA = "FF1C1C20"; // grafit
const ALTIN = "FFD4A64A";

/** GET /api/hakedis/:id/excel → icmal + hakediş cetveli + yeşil defter */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  const { id } = await params;
  const h = await prisma.hakedis.findUnique({
    where: { id },
    include: {
      sozlesme: { include: { cari: true, proje: true } },
      kalemler: { include: { sozlesmeKalemi: true }, orderBy: { sozlesmeKalemi: { siraNo: "asc" } } },
      kesintiler: true,
      yesilDefter: { include: { sozlesmeKalemi: true }, orderBy: [{ tarih: "asc" }] },
    },
  }).catch(() => null);
  if (!h) return new Response("Bulunamadı", { status: 404 });
  const s = h.sozlesme;
  if (!projeYetkisiVar(u, s.projeId, "sozlesme:goruntule") || !projeYetkisiVar(u, s.projeId, "fiyat:goruntule")) return new Response("Yetkisiz", { status: 403 });
  const sirket = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const tarih = (x: Date | null) => (x ? x.toLocaleDateString("tr-TR", { timeZone: "UTC" }) : "—");

  const wb = new ExcelJS.Workbook();
  wb.creator = sirket?.unvan ?? "Kalibre";
  wb.created = new Date();
  const ust = (ws: ExcelJS.Worksheet, son: string, baslik: string) => {
    ws.mergeCells(`A1:${son}1`); ws.getCell("A1").value = sirket?.unvan ?? ""; ws.getCell("A1").font = { bold: true, size: 14 };
    ws.mergeCells(`A2:${son}2`); ws.getCell("A2").value = `${s.proje.ad} — ${s.no} — ${h.no}. Hakediş ${baslik}`; ws.getCell("A2").font = { bold: true, size: 12 };
    ws.mergeCells(`A3:${son}3`);
    ws.getCell("A3").value = `${SOZLESME_TIPI[s.tip].ad}: ${s.cari.unvan} · ${s.konu} · Dönem ${tarih(h.donemBaslangic)} – ${tarih(h.donemBitis)}`;
    ws.getCell("A3").font = { size: 9, color: { argb: "FF64748B" } };
  };
  const baslikSatiri = (ws: ExcelJS.Worksheet, r: number, adlar: string[]) => {
    const row = ws.getRow(r);
    adlar.forEach((a, i) => (row.getCell(i + 1).value = a));
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ANA } }; c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; c.border = { bottom: { style: "thin", color: { argb: ALTIN } } }; });
    row.height = 22;
  };

  // ---- 1) Hakediş cetveli (formüllü) ----
  const c = wb.addWorksheet("Hakediş Cetveli", { views: [{ state: "frozen", ySplit: 5 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  c.columns = [8, 12, 46, 8, 12, 12, 12, 12, 14, 16, 16].map((width) => ({ width }));
  ust(c, "K", "Cetveli");
  baslikSatiri(c, 5, ["No", "Poz No", "İş Kalemi", "Birim", "Sözleşme Miktarı", "Önceki Miktar", "Bu Dönem Miktar", "Kümülatif Miktar", "Birim Fiyat", "Bu Dönem Tutar", "Kümülatif Tutar"]);
  let r = 6;
  for (const k of h.kalemler) {
    const row = c.getRow(r);
    row.values = [k.sozlesmeKalemi.siraNo, k.sozlesmeKalemi.pozNo ?? "", k.sozlesmeKalemi.tanim, BIRIM_ETIKET[k.sozlesmeKalemi.birim], Number(k.sozlesmeKalemi.miktar), Number(k.oncekiMiktar)];
    row.getCell(7).value = { formula: `H${r}-F${r}`, result: Number(k.buDonemMiktar) };
    row.getCell(8).value = Number(k.kumulatifMiktar);
    row.getCell(9).value = Number(k.birimFiyat);
    row.getCell(10).value = { formula: `ROUND(G${r}*I${r},2)`, result: Number(k.buDonemTutar) };
    row.getCell(11).value = { formula: `ROUND(H${r}*I${r},2)`, result: Number(k.kumulatifTutar) };
    [5, 6, 7, 8].forEach((i) => (row.getCell(i).numFmt = MIKTAR));
    [9, 10, 11].forEach((i) => (row.getCell(i).numFmt = PARA));
    row.getCell(3).alignment = { wrapText: true, vertical: "top" };
    r++;
  }
  const top = c.getRow(r);
  top.getCell(3).value = "TOPLAM";
  top.getCell(10).value = { formula: `SUM(J6:J${r - 1})`, result: Number(h.kalemler.reduce((t, k) => t.add(k.buDonemTutar), d(0))) };
  top.getCell(11).value = { formula: `SUM(K6:K${r - 1})`, result: Number(h.kalemler.reduce((t, k) => t.add(k.kumulatifTutar), d(0))) };
  top.font = { bold: true };
  [10, 11].forEach((i) => (top.getCell(i).numFmt = PARA));

  // ---- 2) İcmal ----
  const i = wb.addWorksheet("Hakediş İcmali", { pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  i.columns = [{ width: 48 }, { width: 12 }, { width: 20 }];
  ust(i, "C", "İcmali");
  baslikSatiri(i, 5, ["Açıklama", "Oran", "Tutar"]);
  const satirlar: [string, number | null, number, boolean?][] = [
    ["Kümülatif iş tutarı", null, Number(h.kumulatifIsTutari)],
    ["Önceki hakedişler toplamı", null, -Number(h.oncekiIsTutari)],
    ["Bu dönem iş tutarı", null, Number(h.buDonemIsTutari), true],
    ...(d(h.ekIsTutari).isZero() ? [] : [["  içinde ek iş (adam-gün)", null, Number(h.ekIsTutari)] as [string, null, number]]),
    ["Fiyat farkı", null, Number(h.fiyatFarki)],
    ["KDV", Number(s.kdvOrani), Number(h.kdvTutari)],
    ["Toplam (KDV dahil)", null, Number(d(h.buDonemIsTutari).add(h.fiyatFarki).add(h.kdvTutari)), true],
    ...h.kesintiler.map((k) => [`Kesinti: ${KESINTI_AD[k.tip]}${k.aciklama ? ` (${k.aciklama})` : ""}`, k.oran ? Number(k.oran) : null, -Number(k.tutar)] as [string, number | null, number]),
    [s.tip === "ISVEREN" ? "TAHSİL EDİLECEK NET TUTAR" : "ÖDENECEK NET TUTAR", null, Number(h.odenecekNetTutar), true],
  ];
  r = 6;
  for (const [ad, oran, tutar, kalin] of satirlar) {
    const row = i.getRow(r++);
    row.values = [ad, oran === null ? "" : oran / 100, tutar];
    row.getCell(2).numFmt = "0.00%";
    row.getCell(3).numFmt = PARA;
    if (kalin) row.font = { bold: true };
  }
  r += 2;
  i.getRow(r).values = ["Hazırlayan", "", "Onaylayan"];
  i.getRow(r).font = { bold: true };

  // ---- 3) Yeşil defter ----
  const y = wb.addWorksheet("Yeşil Defter", { views: [{ state: "frozen", ySplit: 5 }] });
  y.columns = [12, 40, 24, 9, 9, 9, 9, 12, 8, 30].map((width) => ({ width }));
  ust(y, "J", "Yeşil Defter (bu döneme bağlı metrajlar)");
  baslikSatiri(y, 5, ["Tarih", "İş Kalemi", "Mahal", "Adet", "En", "Boy", "Yükseklik", "Miktar", "Birim", "Açıklama"]);
  r = 6;
  for (const m of h.yesilDefter) {
    const row = y.getRow(r++);
    row.values = [tarih(m.tarih), `${m.sozlesmeKalemi.siraNo}. ${m.sozlesmeKalemi.tanim}`, m.mahal ?? "", ...[m.adet, m.en, m.boy, m.yukseklik].map((x) => (x === null ? "" : Number(x))), Number(m.miktar), BIRIM_ETIKET[m.sozlesmeKalemi.birim], m.aciklama ?? ""];
    [4, 5, 6, 7, 8].forEach((k) => (row.getCell(k).numFmt = MIKTAR));
  }
  wb.views = [{ x: 0, y: 0, width: 10000, height: 20000, firstSheet: 0, activeTab: 1, visibility: "visible" }];

  const buf = await wb.xlsx.writeBuffer();
  const ad = `${s.no}-Hakedis-${h.no}.xlsx`;
  return new Response(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${ad}"` } });
}
