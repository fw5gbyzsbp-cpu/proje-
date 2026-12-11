import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { yetkiVar } from "@/modules/yetki/guard";
import { muhasebeFisi, parametreler } from "@/modules/muhasebe/service";

/**
 * GET /api/muhasebe/fis?bas=YYYY-MM-DD&bit=YYYY-MM-DD[&tumu=1][&alt=0][&k_gider=170...] → yevmiye fişi Excel'i.
 * Sütunlar Logo / Mikro / Netsis'in "Excel'den fiş aktar" ekranlarında eşlenebilecek düz bir tablodur.
 */
export async function GET(req: Request) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  if (!yetkiVar(u, "finans:goruntule")) return new Response("Yetkisiz", { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const { aralik, kodlar } = parametreler(sp);
  const { satirlar } = await muhasebeFisi(aralik, kodlar);
  const sirket = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const wb = new ExcelJS.Workbook();
  wb.creator = sirket?.unvan ?? "Kalibre";
  const ws = wb.addWorksheet("Yevmiye", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "Fiş No", key: "fisNo", width: 8 }, { header: "Tarih", key: "tarih", width: 12, style: { numFmt: "dd.mm.yyyy" } }, { header: "Hesap Kodu", key: "hesapKodu", width: 18 },
    { header: "Cari Kodu", key: "cariKodu", width: 14 }, { header: "Açıklama", key: "aciklama", width: 52 }, { header: "Borç", key: "borc", width: 16, style: { numFmt: "#,##0.00" } },
    { header: "Alacak", key: "alacak", width: 16, style: { numFmt: "#,##0.00" } }, { header: "Belge No", key: "belgeNo", width: 20 }, { header: "Kalibre Kimlik", key: "kaynakId", width: 38 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C1C20" } }; });
  for (const s of satirlar) ws.addRow({ ...s, borc: Number(s.borc), alacak: Number(s.alacak) });
  const son = satirlar.length + 1;
  const t = ws.addRow({ aciklama: "TOPLAM", borc: { formula: `SUM(F2:F${son})` }, alacak: { formula: `SUM(G2:G${son})` } });
  t.font = { bold: true };
  ws.autoFilter = { from: "A1", to: "I1" };
  const ad = `yevmiye-${aralik.bas.toISOString().slice(0, 10)}-${aralik.bit.toISOString().slice(0, 10)}.xlsx`;
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${ad}"` } });
}
