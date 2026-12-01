import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { BIRIM_ETIKET } from "@/lib/birim";
import { d } from "@/lib/para";
import { karMarji } from "@/modules/teklif/hesap";

const PARA = '#,##0.00 "₺"';
const MIKTAR = "#,##0.###";
const ANA = "FFEA580C";
const ACIK = "FFFFF7ED";

/**
 * GET /api/teklif/:id/excel          → işveren kopyası (maliyet ve kâr YOK)
 * GET /api/teklif/:id/excel?ic=1     → iç maliyet analizi (yetkili)
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  const { id } = await params;
  const t = await prisma.projeTeklifi.findUnique({
    where: { id },
    include: { proje: { include: { isveren: true } }, kalemler: { orderBy: { siraNo: "asc" } }, dolayliPlan: true },
  }).catch(() => null);
  if (!t) return new Response("Bulunamadı", { status: 404 });
  const ic = new URL(req.url).searchParams.get("ic") === "1";
  if (!projeYetkisiVar(u, t.projeId, "teklif:goruntule") || !projeYetkisiVar(u, t.projeId, "fiyat:goruntule")) return new Response("Yetkisiz", { status: 403 });
  if (ic && !projeYetkisiVar(u, t.projeId, "teklif:yonet")) return new Response("Yetkisiz", { status: 403 });
  const sirket = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });

  const wb = new ExcelJS.Workbook();
  wb.creator = sirket?.unvan ?? "İnşaat ERP";
  wb.created = new Date();
  const tarih = (x: Date | null) => (x ? x.toLocaleDateString("tr-TR", { timeZone: "UTC" }) : "—");

  // ---------------- 1) Birim fiyat cetveli (formüllü) ----------------
  const ws = wb.addWorksheet("Birim Fiyat Cetveli", { views: [{ state: "frozen", ySplit: 5 }], pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  const sutunlar = ic
    ? [["No", 8], ["Poz No", 14], ["İş Kalemi", 52], ["Birim", 8], ["Miktar", 12], ["Teklif B.F.", 14], ["Teklif Tutarı", 17], ["Maliyet B.F.", 14], ["Maliyet Tutarı", 17], ["Fark", 15]]
    : [["No", 8], ["Poz No", 14], ["İş Kalemi", 52], ["Birim", 8], ["Miktar", 12], ["Birim Fiyat", 15], ["Tutar", 18]];
  ws.columns = sutunlar.map(([, w]) => ({ width: w as number }));
  const son = String.fromCharCode(64 + sutunlar.length);
  ws.mergeCells(`A1:${son}1`);
  ws.getCell("A1").value = sirket?.unvan ?? "";
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.mergeCells(`A2:${son}2`);
  ws.getCell("A2").value = `${t.proje.ad} — Teklif-${t.teklifNo} ${ic ? "(İÇ MALİYET ANALİZİ — GİZLİ)" : "Birim Fiyat Cetveli"}`;
  ws.getCell("A2").font = { bold: true, size: 12, color: { argb: ic ? "FFDC2626" : "FF0F172A" } };
  ws.mergeCells(`A3:${son}3`);
  ws.getCell("A3").value = `Teklif tarihi: ${tarih(t.tarih)}   ·   Geçerlilik: ${tarih(t.gecerlilikTarihi)}   ·   Tutarlar KDV hariçtir.`;
  ws.getCell("A3").font = { size: 9, color: { argb: "FF64748B" } };
  const baslik = ws.getRow(5);
  sutunlar.forEach(([ad], i) => (baslik.getCell(i + 1).value = ad as string));
  baslik.font = { bold: true, color: { argb: "FFFFFFFF" } };
  baslik.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ANA } }; c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; });
  baslik.height = 22;

  // Ağaç: her satırın hücre referansı; grup = doğrudan çocuklarının toplamı
  const satirNo = new Map<string, number>();
  const cocuklar = new Map<string, string[]>();
  const ustNumara = (n: string) => (n.includes(".") ? n.slice(0, n.lastIndexOf(".")) : null);
  let r = 6;
  for (const k of t.kalemler) {
    satirNo.set(k.numara, r);
    const ust = ustNumara(k.numara);
    if (ust) (cocuklar.get(ust) ?? cocuklar.set(ust, []).get(ust)!).push(k.numara);
    const row = ws.getRow(r);
    row.getCell(1).value = k.numara;
    row.getCell(2).value = k.pozNo ?? "";
    row.getCell(3).value = `${"   ".repeat(k.derinlik)}${k.tanim}`;
    row.getCell(3).alignment = { wrapText: true, vertical: "top" };
    if (k.grup) {
      row.font = { bold: true };
      row.eachCell({ includeEmpty: true }, (c, i) => { if (i <= sutunlar.length) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ACIK } }; });
    } else {
      row.getCell(4).value = BIRIM_ETIKET[k.birim];
      row.getCell(5).value = Number(k.miktar);
      row.getCell(6).value = Number(k.teklifBirimFiyat);
      row.getCell(7).value = { formula: `ROUND(E${r}*F${r},2)`, result: Number(k.tutar) };
      if (ic) {
        row.getCell(8).value = Number(k.maliyetBirimFiyat);
        const mt = d(k.miktar).mul(k.maliyetBirimFiyat).toDecimalPlaces(2).toNumber();
        row.getCell(9).value = { formula: `ROUND(E${r}*H${r},2)`, result: mt };
        row.getCell(10).value = { formula: `G${r}-I${r}`, result: Number(k.tutar) - mt };
      }
    }
    row.getCell(5).numFmt = MIKTAR;
    [6, 7, 8, 9, 10].forEach((c) => (row.getCell(c).numFmt = PARA));
    r++;
  }
  // Grup alt toplam formülleri
  const toplamSutunlari = ic ? ["G", "I", "J"] : ["G"];
  for (const k of t.kalemler.filter((x) => x.grup)) {
    const satir = satirNo.get(k.numara)!;
    const alt = (cocuklar.get(k.numara) ?? []).map((n) => satirNo.get(n)!);
    for (const s of toplamSutunlari) {
      ws.getCell(`${s}${satir}`).value = { formula: alt.length ? `SUM(${alt.map((x) => `${s}${x}`).join(",")})` : "0", result: s === "G" ? Number(k.tutar) : undefined } as ExcelJS.CellFormulaValue;
    }
  }
  const ustSeviye = t.kalemler.filter((k) => !k.numara.includes(".")).map((k) => satirNo.get(k.numara)!);
  const top = (s: string) => `SUM(${ustSeviye.map((x) => `${s}${x}`).join(",")})`;
  r++;
  const yaz = (etiket: string, formul: string, sonuc: number, kalin = false) => {
    ws.mergeCells(`A${r}:F${r}`);
    ws.getCell(`A${r}`).value = etiket;
    ws.getCell(`A${r}`).alignment = { horizontal: "right" };
    ws.getCell(`G${r}`).value = { formula: formul, result: sonuc };
    ws.getCell(`G${r}`).numFmt = PARA;
    ws.getRow(r).font = { bold: kalin };
    return r++;
  };
  const kdvOran = Number(t.kdvOrani);
  const araToplam = yaz("TEKLİF BEDELİ (KDV HARİÇ)", top("G"), Number(t.teklifBedeli), true);
  const kdv = yaz(`KDV (%${kdvOran})`, `ROUND(G${araToplam}*${kdvOran}/100,2)`, Number(t.kdvTutari));
  yaz("GENEL TOPLAM (KDV DAHİL)", `G${araToplam}+G${kdv}`, Number(t.teklifBedeli) + Number(t.kdvTutari), true);
  if (ic) {
    ws.getCell(`I${araToplam}`).value = { formula: top("I"), result: Number(t.dogrudanMaliyet) };
    ws.getCell(`J${araToplam}`).value = { formula: top("J"), result: Number(t.teklifBedeli) - Number(t.dogrudanMaliyet) };
    ws.getCell(`I${araToplam}`).numFmt = ws.getCell(`J${araToplam}`).numFmt = PARA;
  }
  ws.autoFilter = { from: "A5", to: `${son}5` };

  // ---------------- 2) Özet sayfası ----------------
  const oz = wb.addWorksheet(ic ? "Maliyet Özeti" : "Teklif Özeti");
  oz.columns = [{ width: 38 }, { width: 22 }, { width: 14 }];
  oz.mergeCells("A1:C1");
  oz.getCell("A1").value = sirket?.unvan ?? "";
  oz.getCell("A1").font = { bold: true, size: 14 };
  const satirlar: [string, ExcelJS.CellValue, string?][] = [
    ["Proje", t.proje.ad],
    ["İşveren", t.proje.isveren?.unvan ?? "—"],
    ["Teklif no", `Teklif-${t.teklifNo}`],
    ["Teklif tarihi", tarih(t.tarih)],
    ["Geçerlilik", tarih(t.gecerlilikTarihi)],
  ];
  satirlar.forEach(([a, b], i) => { oz.getCell(`A${i + 3}`).value = a; oz.getCell(`B${i + 3}`).value = b; oz.getCell(`A${i + 3}`).font = { color: { argb: "FF64748B" } }; });
  let o = 10;
  const ref = `'Birim Fiyat Cetveli'!G${araToplam}`;
  const ozetSatir = (etiket: string, deger: ExcelJS.CellValue, kalin = false, oran?: ExcelJS.CellValue) => {
    oz.getCell(`A${o}`).value = etiket;
    oz.getCell(`B${o}`).value = deger;
    oz.getCell(`B${o}`).numFmt = PARA;
    if (oran !== undefined) { oz.getCell(`C${o}`).value = oran; oz.getCell(`C${o}`).numFmt = "0.00%"; }
    if (kalin) oz.getRow(o).font = { bold: true };
    return o++;
  };
  if (ic) {
    const dg = ozetSatir("Doğrudan maliyet (keşif)", Number(t.dogrudanMaliyet));
    const dl = ozetSatir(`Dolaylı maliyetler${t.dolayliPlan ? ` (Plan-${t.dolayliPlan.revizyonNo})` : ""}`, Number(t.dolayliMaliyet));
    const rk = ozetSatir(`Risk payı (%${Number(t.riskOrani)})`, Number(t.riskTutari));
    const tm = ozetSatir("Toplam maliyet", { formula: `B${dg}+B${dl}+B${rk}`, result: Number(t.dogrudanMaliyet) + Number(t.dolayliMaliyet) + Number(t.riskTutari) }, true);
    if (Number(t.indirimTutari)) ozetSatir("İndirim", -Number(t.indirimTutari));
    const tb = ozetSatir("Teklif bedeli (KDV hariç)", { formula: ref, result: Number(t.teklifBedeli) }, true);
    ozetSatir(`Kâr (hedef %${Number(t.karOrani)})`, { formula: `B${tb}-B${tm}`, result: Number(t.karTutari) }, true, { formula: `IF(B${tb}=0,0,(B${tb}-B${tm})/B${tb})`, result: karMarji(d(t.karTutari), d(t.teklifBedeli)).div(100).toNumber() });
  } else {
    const tb = ozetSatir("Teklif bedeli (KDV hariç)", { formula: ref, result: Number(t.teklifBedeli) }, true);
    const kv = ozetSatir(`KDV (%${kdvOran})`, { formula: `ROUND(B${tb}*${kdvOran}/100,2)`, result: Number(t.kdvTutari) });
    ozetSatir("Genel toplam (KDV dahil)", { formula: `B${tb}+B${kv}`, result: Number(t.teklifBedeli) + Number(t.kdvTutari) }, true);
    if (t.aciklama) { o++; oz.getCell(`A${o}`).value = "Açıklama"; oz.getCell(`B${o}`).value = t.aciklama; }
  }
  // Özet ilk sayfa olsun
  wb.worksheets.reverse().forEach((w, i) => ((w as unknown as { orderNo: number }).orderNo = i));

  const buf = await wb.xlsx.writeBuffer();
  const ad = `${t.proje.kod}_Teklif-${t.teklifNo}${ic ? "_IC_MALIYET" : ""}.xlsx`;
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(ad)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
