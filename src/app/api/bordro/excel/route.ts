import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { yetkiVar } from "@/modules/yetki/guard";

const PARA = "#,##0.00";
const SUTUNLAR: [string, string, number][] = [
  ["adSoyad", "Ad Soyad", 26], ["tc", "TC Kimlik", 14], ["gun", "Gün", 7], ["kaynakTutar", "Puantaj / ücret", 15], ["brut", "Brüt", 14], ["sgkMatrahi", "SGK matrahı", 14],
  ["sgkIsci", "SGK işçi", 12], ["issizlikIsci", "İşsizlik işçi", 12], ["gvMatrahi", "GV matrahı", 14], ["kumulatifMatrah", "Kümülatif matrah", 15], ["gvIstisna", "GV istisnası", 12],
  ["gelirVergisi", "Gelir vergisi", 13], ["damgaIstisna", "Damga istisnası", 12], ["damga", "Damga vergisi", 12], ["net", "Net ödenecek", 14], ["sgkIsveren", "SGK işveren", 13],
  ["issizlikIsveren", "İşsizlik işveren", 13], ["maliyet", "Toplam maliyet", 15],
];

/** GET /api/bordro/excel?donem=YYYY-MM → bordro icmali (muhasebeciye) */
export async function GET(req: Request) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  if (!yetkiVar(u, "bordro:yonet")) return new Response("Yetkisiz", { status: 403 });
  const donem = new URL(req.url).searchParams.get("donem") ?? "";
  if (!/^\d{4}-\d{2}$/.test(donem)) return new Response("Dönem hatalı", { status: 400 });
  const [yil, ay] = donem.split("-").map(Number);
  const b = await prisma.bordro.findUnique({ where: { yil_ay: { yil, ay } }, include: { satirlar: { include: { personel: { select: { adSoyad: true, tcKimlikNo: true } } } } } });
  if (!b) return new Response("Bordro yok", { status: 404 });
  const sirket = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const wb = new ExcelJS.Workbook();
  wb.creator = sirket?.unvan ?? "Kalibre";
  const ws = wb.addWorksheet(`Bordro ${donem}`, { views: [{ state: "frozen", ySplit: 3, xSplit: 1 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  ws.columns = SUTUNLAR.map(([key, , width]) => ({ key, width }));
  ws.getCell("A1").value = `${sirket?.unvan ?? ""} — ${donem} bordro icmali (${b.durum === "ONAYLANDI" ? "onaylı" : "TASLAK"})`;
  ws.getCell("A1").font = { bold: true, size: 13 };
  const bas = ws.getRow(3);
  bas.values = SUTUNLAR.map(([, ad]) => ad);
  bas.font = { bold: true, color: { argb: "FFFFFFFF" } };
  bas.alignment = { wrapText: true, vertical: "middle" };
  bas.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C1C20" } }; });
  const sirali = [...b.satirlar].sort((x, y) => x.personel.adSoyad.localeCompare(y.personel.adSoyad, "tr"));
  for (const s of sirali) {
    const r = ws.addRow({ ...Object.fromEntries(SUTUNLAR.slice(3).map(([k]) => [k, Number((s as unknown as Record<string, unknown>)[k])])), adSoyad: s.personel.adSoyad, tc: s.personel.tcKimlikNo ?? "", gun: Number(s.gun) });
    for (let i = 4; i <= SUTUNLAR.length; i++) r.getCell(i).numFmt = PARA;
  }
  const son = ws.rowCount;
  const t = ws.addRow(["TOPLAM"]);
  t.font = { bold: true };
  for (let i = 4; i <= SUTUNLAR.length; i++) {
    if (i === 10) continue; // kümülatif toplanmaz
    const c = ws.getColumn(i).letter;
    t.getCell(i).value = { formula: `SUM(${c}4:${c}${son})` };
    t.getCell(i).numFmt = PARA;
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="bordro-${donem}.xlsx"` } });
}
