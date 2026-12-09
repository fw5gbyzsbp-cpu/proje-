import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { yetkiVar } from "@/modules/yetki/guard";
import { cariEkstre } from "@/modules/finans/service";

const PARA = '#,##0.00 "₺"';

/** GET /api/finans/cari/:id/excel → cari hesap ekstresi */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  if (!yetkiVar(u, "finans:goruntule")) return new Response("Yetkisiz", { status: 403 });
  const { id } = await params;
  const cari = await prisma.cari.findUnique({ where: { id } }).catch(() => null);
  if (!cari) return new Response("Bulunamadı", { status: 404 });
  const e = await cariEkstre(id);
  const sirket = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const wb = new ExcelJS.Workbook();
  wb.creator = sirket?.unvan ?? "Kalibre";
  const ws = wb.addWorksheet("Cari Ekstre", { views: [{ state: "frozen", ySplit: 4 }], pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  ws.columns = [12, 20, 48, 16, 16, 18].map((width) => ({ width }));
  ws.mergeCells("A1:F1"); ws.getCell("A1").value = sirket?.unvan ?? ""; ws.getCell("A1").font = { bold: true, size: 14 };
  ws.mergeCells("A2:F2"); ws.getCell("A2").value = `${cari.unvan} — Cari Hesap Ekstresi (${new Date().toLocaleDateString("tr-TR")})`; ws.getCell("A2").font = { bold: true };
  const b = ws.getRow(4);
  b.values = ["Tarih", "İşlem", "Açıklama", "Borç", "Alacak", "Bakiye"];
  b.font = { bold: true, color: { argb: "FFFFFFFF" } };
  b.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C1C20" } }; });
  let r = 5;
  for (const s of e.satirlar) {
    const row = ws.getRow(r);
    row.values = [s.tarih.toLocaleDateString("tr-TR", { timeZone: "UTC" }), s.tur, s.aciklama, Number(s.borc) || null, Number(s.alacak) || null];
    row.getCell(6).value = { formula: r === 5 ? `N(D5)-N(E5)` : `F${r - 1}+N(D${r})-N(E${r})`, result: Number(s.bakiye) };
    [4, 5, 6].forEach((i) => (row.getCell(i).numFmt = PARA));
    r++;
  }
  const t = ws.getRow(r);
  t.values = ["", "", "TOPLAM", { formula: `SUM(D5:D${r - 1})`, result: Number(e.borc) }, { formula: `SUM(E5:E${r - 1})`, result: Number(e.alacak) }, Number(e.bakiye)];
  t.font = { bold: true };
  [4, 5, 6].forEach((i) => (t.getCell(i).numFmt = PARA));
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="cari-ekstre.xlsx"` } });
}
