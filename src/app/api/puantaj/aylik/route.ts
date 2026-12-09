import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { projeYetkisiVar, yetkiVar } from "@/modules/yetki/guard";
import { aylikPuantaj } from "@/modules/puantaj/aylik";
import { PUANTAJ_KODU } from "@/modules/saha/hesap";

/**
 * GET /api/puantaj/aylik?projeId=..&ay=2026-12              → formüllü aylık puantaj Excel'i
 * GET /api/puantaj/aylik?projeId=..&ay=2026-12&bicim=bordro → bordro programı aktarım dosyası (CSV, ; ayraçlı)
 */
export async function GET(req: Request) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  const q = new URL(req.url).searchParams;
  const projeId = q.get("projeId") ?? "";
  const proje = await prisma.proje.findUnique({ where: { id: projeId } }).catch(() => null);
  if (!proje) return new Response("Bulunamadı", { status: 404 });
  const ik = yetkiVar(u, "ik:yonet"); // İK tüm şantiyelerin bordro aktarımını alır
  if (!ik && !projeYetkisiVar(u, projeId, "saha:giris") && !projeYetkisiVar(u, projeId, "personel:yonet")) return new Response("Yetkisiz", { status: 403 });
  const fiyat = projeYetkisiVar(u, projeId, "fiyat:goruntule");
  const a = await aylikPuantaj(projeId, q.get("ay") ?? undefined);

  if (q.get("bicim") === "bordro") {
    if (!ik && !projeYetkisiVar(u, projeId, "personel:yonet")) return new Response("Yetkisiz", { status: 403 });
    const satirlar = [["TC Kimlik No", "Ad Soyad", "Meslek", "Taşeron", "Ücret Tipi", "Çalışılan Gün", "Ücretli İzin/Tatil", "Raporlu Gün", "Ücretsiz İzin", "Devamsız", "Fazla Mesai Saat"]];
    for (const s of a.satirlar.filter((x) => !x.taseron)) {
      satirlar.push([s.tcKimlikNo ?? "", s.adSoyad, s.meslek, "", s.ucretTipi, s.calisilanGun.toString().replace(".", ","), s.ucretliIzin.toString(), String(s.raporlu), String(s.ucretsizIzin), String(s.devamsiz), s.mesaiSaat.toString().replace(".", ",")]);
    }
    const csv = "﻿" + satirlar.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${proje.kod}_bordro_${a.anahtar}.csv`)}` } });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`Puantaj ${a.anahtar}`, { views: [{ state: "frozen", xSplit: 3, ySplit: 4 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  const ilkGun = 4, sonGunSutun = ilkGun + a.gunSayisi - 1;
  const col = (n: number) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  ws.getCell("A1").value = `${proje.ad} — ${a.ay}/${a.yil} Aylık Puantaj`;
  ws.getCell("A1").font = { bold: true, size: 13 };
  ws.getCell("A2").value = "Ç: çalıştı (yarım gün 0,5) · Üİ/Yİ/RT: ücretli · HT: hafta tatili · R: raporlu · ÜZ: ücretsiz izin · D: devamsız";
  ws.getCell("A2").font = { size: 9, color: { argb: "FF64748B" } };
  const baslik = ["Ad Soyad", "Meslek", "Taşeron", ...Array.from({ length: a.gunSayisi }, (_, i) => String(i + 1)), "Çalışılan Gün", "Mesai (sa)", ...(fiyat ? ["Tutar"] : [])];
  ws.getRow(4).values = baslik;
  ws.getRow(4).font = { bold: true };
  ws.getRow(4).eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEDD5" } }; c.alignment = { horizontal: "center" }; });
  ws.getColumn(1).width = 26; ws.getColumn(2).width = 14; ws.getColumn(3).width = 18;
  for (let c = ilkGun; c <= sonGunSutun; c++) ws.getColumn(c).width = 4.2;
  const gunTop = sonGunSutun + 1, mesai = gunTop + 1, tutar = mesai + 1;
  ws.getColumn(gunTop).width = 12; ws.getColumn(mesai).width = 10; ws.getColumn(tutar).width = 15;
  let r = 5;
  for (const s of a.satirlar) {
    const row = ws.getRow(r);
    row.getCell(1).value = s.adSoyad; row.getCell(2).value = s.meslek; row.getCell(3).value = s.taseron ?? "";
    s.gunler.forEach((k, i) => {
      const c = row.getCell(ilkGun + i);
      // Çalıştı → sayı (formülle toplanır), diğerleri → kısa kod
      c.value = k === "CALISTI" ? s.gunDegerleri[i] : k ? PUANTAJ_KODU[k].kisa : null;
      c.alignment = { horizontal: "center" };
    });
    row.getCell(gunTop).value = { formula: `SUM(${col(ilkGun)}${r}:${col(sonGunSutun)}${r})`, result: s.calisilanGun.toNumber() };
    row.getCell(mesai).value = s.mesaiSaat.toNumber();
    if (fiyat) { row.getCell(tutar).value = s.tutar.toNumber(); row.getCell(tutar).numFmt = '#,##0.00 "₺"'; }
    r++;
  }
  const t = ws.getRow(r + 1);
  t.getCell(1).value = "TOPLAM"; t.font = { bold: true };
  if (a.satirlar.length) {
    for (const c of [gunTop, mesai, ...(fiyat ? [tutar] : [])]) {
      t.getCell(c).value = { formula: `SUM(${col(c)}5:${col(c)}${r - 1})`, result: 0 } as ExcelJS.CellFormulaValue;
    }
    if (fiyat) t.getCell(tutar).numFmt = '#,##0.00 "₺"';
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${proje.kod}_puantaj_${a.anahtar}.xlsx`)}`, "Cache-Control": "private, no-store" } });
}
