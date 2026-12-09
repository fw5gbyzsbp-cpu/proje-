import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { gunlukRapor, toplamKisi } from "@/modules/gunluk/service";
import { BIRIM_ETIKET } from "@/lib/birim";
import { BELGE_DURUM } from "@/lib/etiket";

/** GET /api/gunluk-rapor?projeId=..&tarih=2026-12-09 → Günlük faaliyet raporu (Word .docx) */
const GRAFIT = "1F1F23", ALTIN = "B8923A", ACIK = "F4EFE3";
const sayi = (n: number, k = 2) => n.toLocaleString("tr-TR", { maximumFractionDigits: k });

export async function GET(req: Request) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  const q = new URL(req.url).searchParams;
  const projeId = q.get("projeId") ?? "", tarih = q.get("tarih") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) return new Response("Tarih geçersiz", { status: 400 });
  const proje = await prisma.proje.findFirst({ where: { id: projeId, deletedAt: null }, include: { isveren: { select: { unvan: true } } } }).catch(() => null);
  if (!proje) return new Response("Bulunamadı", { status: 404 });
  if (!projeYetkisiVar(u, projeId, "proje:goruntule")) return new Response("Yetkisiz", { status: 403 });
  const sirket = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const { rapor, ozet: o } = await gunlukRapor(projeId, tarih);
  const gun = new Date(`${tarih}T00:00:00Z`).toLocaleDateString("tr-TR", { timeZone: "UTC", weekday: "long", day: "2-digit", month: "long", year: "numeric" });

  const hucre = (metin: string, opt: { baslik?: boolean; sag?: boolean; genislik?: number; kalin?: boolean } = {}) =>
    new TableCell({
      width: opt.genislik ? { size: opt.genislik, type: WidthType.PERCENTAGE } : undefined,
      shading: opt.baslik ? { type: ShadingType.CLEAR, color: "auto", fill: GRAFIT } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [new Paragraph({ alignment: opt.sag ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text: metin, bold: opt.baslik || opt.kalin, color: opt.baslik ? "FFFFFF" : undefined, size: 18 })] })],
    });
  const tablo = (basliklar: [string, number, boolean?][], satirlar: string[][], toplam?: string[]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.SINGLE, size: 4, color: "D4D4D8" }, bottom: { style: BorderStyle.SINGLE, size: 4, color: "D4D4D8" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: "E4E4E7" }, insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } },
      rows: [
        new TableRow({ tableHeader: true, children: basliklar.map(([b, g, s]) => hucre(b, { baslik: true, genislik: g, sag: s })) }),
        ...satirlar.map((r) => new TableRow({ children: r.map((c, i) => hucre(c, { sag: basliklar[i][2] })) })),
        ...(toplam ? [new TableRow({ children: toplam.map((c, i) => hucre(c, { sag: basliklar[i][2], kalin: true })) })] : []),
      ],
    });
  const bolum = (b: string) => new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 120 }, children: [new TextRun({ text: b, bold: true, color: GRAFIT, size: 24 })], border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ALTIN, space: 2 } } });
  const metin = (t?: string | null) => (t?.trim() ? t.split(/\r?\n/).map((s) => new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: s, size: 20 })] })) : [new Paragraph({ children: [new TextRun({ text: "—", color: "71717A", size: 20 })] })]);
  const bilgi = (etiket: string, deger: string) => new TableCell({ margins: { top: 60, bottom: 60, left: 100, right: 100 }, shading: { type: ShadingType.CLEAR, color: "auto", fill: ACIK }, children: [new Paragraph({ children: [new TextRun({ text: `${etiket}: `, bold: true, size: 18 }), new TextRun({ text: deger, size: 18 })] })] });
  const yok = { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "FFFFFF" }, insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "FFFFFF" } };

  const govde: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: "GÜNLÜK FAALİYET RAPORU", bold: true, size: 32, color: GRAFIT })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: `${proje.kod} · ${proje.ad}`, size: 22, color: ALTIN, bold: true })] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, borders: yok,
      rows: [
        new TableRow({ children: [bilgi("Tarih", gun), bilgi("İşveren", proje.isveren?.unvan ?? "—")] }),
        new TableRow({ children: [bilgi("Hava", [rapor?.havaDurumu, rapor?.sicaklikMin != null || rapor?.sicaklikMax != null ? `${rapor?.sicaklikMin ?? "?"}…${rapor?.sicaklikMax ?? "?"} °C` : null].filter(Boolean).join(", ") || "—"), bilgi("Çalışma durumu", rapor?.calismaDurumu ?? "—")] }),
        new TableRow({ children: [bilgi("Sahadaki kişi", `${toplamKisi(o)} (${o.kadroluToplam} kadrolu, ${o.taseronPersonelToplam + o.taseronEkipToplam} taşeron)`), bilgi("Rapor durumu", rapor ? BELGE_DURUM[rapor.durum].ad : "Yazılmadı")] }),
      ],
    }),
    bolum("Yapılan İşler"), ...metin(rapor?.yapilanIsler),
    bolum("Personel"),
    o.personel.length + o.taseronEkip.length ? tablo([["Meslek / ekip", 60], ["Kadrolu", 20, true], ["Taşeron", 20, true]],
      [...o.personel.map((p) => [p.meslek, p.kadrolu ? String(p.kadrolu) : "", p.taseron ? String(p.taseron) : ""]), ...o.taseronEkip.map((t) => [`${t.taseron}${t.meslek ? ` · ${t.meslek}` : ""}${t.mahal ? ` (${t.mahal})` : ""}`, "", String(t.kisi)])],
      ["Toplam", String(o.kadroluToplam), String(o.taseronPersonelToplam + o.taseronEkipToplam)]) : metin(null)[0],
  ];
  if (o.ekipman.length) govde.push(bolum("Ekipman"), tablo([["Ekipman", 52], ["Çalışma (sa)", 16, true], ["Bekleme/arıza", 16, true], ["Sefer", 16, true]], o.ekipman.map((e) => [e.ad, sayi(e.calisma), e.bekleme + e.ariza ? sayi(e.bekleme + e.ariza) : "", e.sefer != null ? sayi(e.sefer) : ""])));
  const malzeme = [
    ...o.beton.map((b) => [`Beton ${b.sinif}`, `${b.mahal} · ${b.tedarikci ?? ""} · irs. ${b.irsaliye}`, `${sayi(b.m3)} m³`]),
    ...o.demir.map((d) => [`Demir ${d.caplar}`, `${d.tedarikci ?? ""} · irs. ${d.irsaliye}`, `${sayi(d.kg)} kg`]),
    ...o.duvar.map((d) => [d.malzeme, d.irsaliye ? `irs. ${d.irsaliye}` : "", `${sayi(d.adet)} ad`]),
    ...o.teslimat.map((d) => [d.tedarikci, d.kalemler, `irs. ${d.irsaliye}`]),
  ];
  if (malzeme.length) govde.push(bolum("Gelen Malzeme"), tablo([["Malzeme", 28], ["Detay", 52], ["Miktar", 20, true]], malzeme));
  if (o.imalat.length) govde.push(bolum("İmalat / İlerleme"), tablo([["İmalat", 50], ["Mahal", 30], ["Miktar", 20, true]], o.imalat.map((m) => [`${m.tanim}${m.taseron ? ` (${m.taseron})` : ""}`, m.mahal ?? "", `${sayi(m.miktar, 3)} ${BIRIM_ETIKET[m.birim as keyof typeof BIRIM_ETIKET] ?? m.birim}`])));
  govde.push(bolum("Şantiye Notları"), ...metin(rapor?.santiyeNotlari), bolum("İş Sağlığı ve Güvenliği"), ...metin(rapor?.isgNotlari));
  govde.push(
    new Paragraph({ spacing: { before: 500 }, children: [] }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, borders: yok,
      rows: [new TableRow({ children: ["Hazırlayan", "Şantiye Şefi", "Proje Müdürü"].map((b, i) => new TableCell({ children: [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: b, bold: true, size: 18 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: i === 0 ? rapor?.hazirlayan?.adSoyad ?? "" : "", size: 18 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 500 }, children: [new TextRun({ text: "İmza", color: "A1A1AA", size: 16 })] }),
      ] })) })],
    }),
  );

  const doc = new Document({
    creator: sirket?.unvan || "Kalibre", title: `Günlük Rapor ${proje.kod} ${tarih}`,
    styles: { default: { document: { run: { font: "Calibri", size: 20 } } } },
    sections: [{
      properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } },
      headers: { default: new Header({ children: [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ALTIN, space: 4 } }, children: [new TextRun({ text: sirket?.unvan || "Kalibre", bold: true, size: 18, color: GRAFIT }), new TextRun({ text: `\t${proje.kod} · ${tarih.split("-").reverse().join(".")}`, size: 16, color: "71717A" })], tabStops: [{ type: "right", position: 9900 }] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Kalibre İnşaat Yönetim Sistemi · Sayfa ", size: 14, color: "A1A1AA" }), new TextRun({ children: [PageNumber.CURRENT], size: 14, color: "A1A1AA" })] })] }) },
      children: govde,
    }],
  });
  const buf = await Packer.toBuffer(doc);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${proje.kod}_gunluk_rapor_${tarih}.docx`)}`,
    },
  });
}
