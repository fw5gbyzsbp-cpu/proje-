import ExcelJS from "exceljs";
import { mevcutKullanici } from "@/modules/auth/oturum";

export async function GET() {
  if (!(await mevcutKullanici())) return new Response("Yetkisiz", { status: 401 });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Pozlar");
  ws.columns = [
    { header: "Poz No", key: "pozNo", width: 16 },
    { header: "Tanım", key: "tanim", width: 60 },
    { header: "Birim", key: "birim", width: 10 },
    { header: "Birim Fiyat", key: "bf", width: 14 },
    { header: "Malzeme", key: "m", width: 12 },
    { header: "İşçilik", key: "i", width: 12 },
    { header: "Taşeron", key: "t", width: 12 },
    { header: "Makine", key: "mk", width: 12 },
  ];
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } };
  ws.addRow({ pozNo: "15.150.1005", tanim: "C30/37 hazır beton dökülmesi (pompalı)", birim: "m³", bf: null, m: 1800, i: 350, t: 0, mk: 300 });
  ws.addRow({ pozNo: "15.160.1003", tanim: "Ø8-Ø12 nervürlü betonarme çeliği", birim: "ton", bf: 28500 });
  ws.addRow({ pozNo: "FRM-001", tanim: "19'luk bims duvar örülmesi", birim: "m²", bf: 420 });
  ws.getColumn("bf").numFmt = ws.getColumn("m").numFmt = ws.getColumn("i").numFmt = ws.getColumn("t").numFmt = ws.getColumn("mk").numFmt = "#,##0.00";
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="poz-sablonu.xlsx"',
    },
  });
}
