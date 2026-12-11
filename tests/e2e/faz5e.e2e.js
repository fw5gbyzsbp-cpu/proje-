// e-Fatura XML içe aktarma (alış/satış yönü, cari eşleştirme, maliyet, mükerrer/yanlış şirket engeli) ve muhasebe aktarımı (yevmiye fişi, Excel, aktarıldı işareti, silme kilidi, geri alma)
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5e.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
const { chromium } = require("playwright");
const ExcelJS = require(require.resolve("exceljs", { paths: [process.cwd()] }));
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const B = process.env.BASE_URL || "http://localhost:3100";
const LIC = fs.readFileSync(process.argv[2], "utf8");
const SHOTS = process.argv[3];
let gecen = 0, kalan = 0;
const ok = (ad, kosul, detay = "") => { if (kosul) { gecen++; console.log("  ✔", ad); } else { kalan++; console.log("  ✘", ad, detay); } };
const t0 = new WeakMap();
const isaretle = async (p) => t0.set(p, await p.evaluate(() => Date.now()));
const mesaj = async (p) => {
  const bas = t0.get(p) ?? 0;
  try {
    const h = await p.waitForFunction((b) => {
      const el = [...document.querySelectorAll("[data-bildirim-zaman],[data-sonuc-zaman]")].filter((e) => Number(e.dataset.bildirimZaman || e.dataset.sonucZaman) > b).pop();
      return el ? el.textContent : null;
    }, bas, { timeout: 20000 });
    return (await h.jsonValue()) || "";
  } catch { return ""; } finally { await isaretle(p); }
};
const metin = async (p) => (await p.textContent("main")) || "";
const sql = (q) => execFileSync("psql", ["-w", "-At", "-h", "localhost", "-U", "erp", "-d", new URL(process.env.DATABASE_URL).pathname.slice(1), "-c", q], { env: { ...process.env, PGPASSWORD: "erp" } }).toString().trim();
const tl = (s) => Number(String(s).replace(/[^\d,-]/g, "").replace(",", "."));
const gun = (g) => new Date(Date.now() + g * 86400000).toISOString().slice(0, 10);

let browser;
async function giris(eposta, sifre = "Sifre12345") {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("dialog", (d) => d.accept());
  await p.goto(B + "/giris");
  await p.fill("input[name=eposta]", eposta);
  await p.fill("input[name=sifre]", sifre);
  await p.click("button[type=submit]");
  await p.waitForURL(B + "/");
  await isaretle(p);
  return { ctx, p };
}

const bugun = gun(0);
const ORNEK = fs.readFileSync(path.join(__dirname, "../ornek/efatura-ornek.xml"), "utf8");
const dosya = (ad, icerik) => { const p = path.join(SHOTS, ad); fs.writeFileSync(p, icerik); return p; };
// Satış yönü: taraflar yer değiştirir, numara ve ETTN farklı
const SATIS = ORNEK.replace("ABC2026000000457", "KLB2026000000001").replace("3F2504E0-4F89-41D3-9A0C-0305E82C3301", "11111111-2222-3333-4444-555555555555")
  .replace('<cbc:ID schemeID="VKN">4567890123</cbc:ID>', "@@S@@").replace('<cbc:ID schemeID="VKN">9876543210</cbc:ID>', '<cbc:ID schemeID="VKN">5556667778</cbc:ID>').replace("@@S@@", '<cbc:ID schemeID="VKN">9876543210</cbc:ID>')
  .replace("Anadolu Yapı Malzemeleri Ltd. Şti.", "@@A@@").replace("Firma Adı İnşaat A.Ş.", "Deniz Yapı Kooperatifi").replace("@@A@@", "Firma Adı İnşaat A.Ş.");
const YABANCI = ORNEK.replace("ABC2026000000457", "XYZ2026000000009").replace("3F2504E0-4F89-41D3-9A0C-0305E82C3301", "99999999-2222-3333-4444-555555555555").replace('<cbc:ID schemeID="VKN">9876543210</cbc:ID>', '<cbc:ID schemeID="VKN">1111111111</cbc:ID>');

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  sql(`update sirket_ayarlari set "vergiNo"='9876543210'`);
  const proje = sql("select id from projeler where kod='DEMO-01'");

  console.log("1) e-Fatura XML yükleme");
  const yukle = async (dosyalar, projeSec = true) => {
    await a.p.goto(B + "/finans/faturalar");
    await a.p.click("summary:has-text('e-Fatura XML yükle')");
    const f = a.p.locator("form:has(input[name=dosya])");
    await f.locator("input[name=dosya]").setInputFiles(dosyalar);
    if (projeSec) await f.locator("select[name=projeId]").selectOption(proje);
    await isaretle(a.p);
    await f.locator("button[type=submit]").click();
    return mesaj(a.p);
  };
  let m = await yukle([dosya("alis.xml", ORNEK), dosya("satis.xml", SATIS), dosya("bozuk.xml", "<html>"), dosya("yabanci.xml", YABANCI)]);
  ok("2 fatura aktarıldı, 2 dosya okunamadı", m.includes("2 fatura aktarıldı") && m.includes("2 dosya okunamadı"), m);
  ok("yanlış şirkete kesilen reddedildi", m.includes("şirketinize"), m);
  const alis = sql(`select yon||'|'||tutar||'|'||"kdvTutari"||'|'||"tevkifatTutari"||'|'||"toplamTutar"||'|'||coalesce("vadeTarihi"::text,'') from faturalar where "faturaNo"='ABC2026000000457'`);
  ok("alış faturası tutarları", alis === "ALIS|53000.00|10600.00|80.00|63600.00|2026-12-31", alis);
  ok("2 kalem, birimler (adet, saat), tevkifat 2/10", sql(`select string_agg(birim||':'||coalesce("tevkifatOrani",'-'), ',' order by "siraNo") from fatura_kalemleri where "faturaId"=(select id from faturalar where "faturaNo"='ABC2026000000457')`) === "ADET:-,SAAT:2/10");
  ok("tedarikçi cari VKN ile açıldı", sql(`select kod||'|'||tipler::text||'|'||coalesce("vergiDairesi",'') from cariler where "vergiNo"='4567890123'`) === "EF-4567890123|{TEDARIKCI}|Pendik");
  ok("proje maliyetine 53.000 malzeme", sql(`select bilesen||':'||tutar from maliyet_hareketleri where aciklama='e-Fatura ABC2026000000457'`) === "MALZEME:53000.00");
  ok("satış faturası yönü ve müşteri carisi", sql(`select f.yon||'|'||c.unvan||'|'||c.tipler::text from faturalar f join cariler c on c.id=f."cariId" where "faturaNo"='KLB2026000000001'`) === "SATIS|Deniz Yapı Kooperatifi|{MUSTERI}");
  ok("satış faturası maliyete yazılmaz", sql(`select count(*) from maliyet_hareketleri where aciklama like '%KLB2026%'`) === "0");
  m = await yukle([dosya("alis2.xml", ORNEK)], false);
  ok("aynı fatura ikinci kez aktarılmaz", m.includes("zaten aktarılmış") && sql(`select count(*) from faturalar where "faturaNo"='ABC2026000000457'`) === "1", m);
  await a.p.goto(B + "/finans/faturalar");
  ok("fatura listesinde görünür", (await metin(a.p)).includes("ABC2026000000457"));

  console.log("2) Muhasebe aktarımı");
  const M = B + `/finans/muhasebe?bas=2026-01-01&bit=${gun(0)}`;
  await a.p.goto(M);
  ok("Finans sekmesi", (await a.p.locator("nav[aria-label=Finans] a:has-text('Muhasebe aktarımı')").count()) === 1);
  const fis = Number(await a.p.locator("[data-fis-sayisi]").getAttribute("data-fis-sayisi"));
  ok("fiş sayısı = fatura + hareket", fis >= 3, String(fis));
  const t = await metin(a.p);
  ok("alış fişi: 320.EF-4567890123 alacak 63.520", t.includes("320.EF-4567890123") && t.includes("63.520,00"));
  ok("tevkifat 360 ve indirilecek KDV 191", t.includes("360") && t.includes("191"));
  await a.p.screenshot({ path: path.join(SHOTS, "muhasebe.png"), fullPage: true });
  const [ind] = await Promise.all([a.p.waitForEvent("download"), a.p.click("[data-indir]")]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await ind.path());
  const ws = wb.getWorksheet("Yevmiye");
  let b = 0, al = 0;
  ws.eachRow((r, i) => { if (i > 1 && r.getCell(5).value !== "TOPLAM") { b += Number(r.getCell(6).value) || 0; al += Number(r.getCell(7).value) || 0; } });
  ok("Excel: borç = alacak", ws.rowCount > 3 && Math.abs(b - al) < 0.005, `${b} ${al}`);
  ok("Excel başlıkları", ws.getRow(1).values.includes("Hesap Kodu") && ws.getRow(1).values.includes("Borç"));
  await a.p.goto(M + "&k_gider=153&alt=0");
  const t2 = await metin(a.p);
  ok("hesap kodu değiştirilebilir, alt hesap kapatılabilir", t2.includes("153") && !t2.includes("320.EF-4567890123"));

  console.log("3) Aktarıldı işareti ve kilit");
  await a.p.goto(M);
  await isaretle(a.p);
  await a.p.click("button:has-text('Aktarıldı olarak işaretle')");
  m = await mesaj(a.p);
  ok("işaretlendi", m.includes("aktarıldı olarak işaretlendi"), m);
  await a.p.reload();
  ok("aktarılanlar listeden çıktı", (await metin(a.p)).includes("aktarılacak kayıt yok"));
  await a.p.goto(B + "/finans/faturalar");
  await isaretle(a.p);
  await a.p.locator("tr", { hasText: "ABC2026000000457" }).locator("button[aria-label=Sil]").click();
  await a.p.waitForTimeout(1500);
  ok("aktarılmış fatura silinemez", sql(`select count(*) from faturalar where "faturaNo"='ABC2026000000457'`) === "1");
  await a.p.goto(M + "&tumu=1");
  ok("'tümü' ile yeniden görünür", Number(await a.p.locator("[data-fis-sayisi]").getAttribute("data-fis-sayisi")) === fis);
  await isaretle(a.p);
  await a.p.click("button:has-text('İşareti kaldır')");
  ok("işaret geri alındı", (await mesaj(a.p)).includes("işareti kaldırıldı") && sql(`select count(*) from faturalar where "muhasebeyeAktarildi" is not null`) === "0");

  console.log("4) Yetki ve mobil");
  await a.p.goto(B + "/yonetim/kullanicilar");
  await a.p.click("text=Yeni Kullanıcı");
  const g = a.p.locator("details[open] form").first();
  await g.locator("input[name=adSoyad]").fill("Şef Ali");
  await g.locator("input[name=eposta]").fill("sef@firma.local");
  await g.locator("select[name=roleId]").selectOption({ label: "Şantiye Şefi" });
  await g.locator("input[name=sifre]").fill("Sifre12345");
  await g.locator("button[type=submit]").click();
  await mesaj(a.p);
  const sef = await giris("sef@firma.local");
  const r = await sef.p.request.get(B + "/api/muhasebe/fis");
  ok("şantiye şefi fiş indiremez", r.status() === 403, String(r.status()));
  await a.p.setViewportSize({ width: 390, height: 844 });
  await a.p.goto(M);
  ok("mobilde taşma yok", await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
