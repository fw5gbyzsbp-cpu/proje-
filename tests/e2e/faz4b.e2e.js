// Finans uçtan uca: banka/kasa, virman, fatura (tevkifat, maliyet), ödeme, çek/senet, teminat, cari ekstre, hakediş ödemesi, nakit akışı
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz4b.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const bakiye = async (p, ad) => tl(await p.locator("tr", { hasText: ad }).first().locator("td").nth(2).textContent());
const hesapDeger = (ad) => { const b = sql(`select id from banka_hesaplari where ad='${ad}'`); return b ? `B:${b}` : `K:${sql(`select id from kasalar where ad='${ad}'`)}`; };

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  await a.p.goto(B + "/yonetim/kullanicilar");
  await a.p.click("text=Yeni Kullanıcı");
  const f = a.p.locator("details[open] form").first();
  await f.locator("input[name=adSoyad]").fill("Muhasebe Elif");
  await f.locator("input[name=eposta]").fill("mu@firma.local");
  await f.locator("select[name=roleId]").selectOption({ label: "Muhasebe" });
  await f.locator("input[name=sifre]").fill("Sifre12345");
  await f.locator("button[type=submit]").click();
  ok("muhasebe kullanıcısı", (await mesaj(a.p)).includes("eklendi"));

  console.log("1) Özet ve nakit akışı (demo)");
  const m = await giris("mu@firma.local");
  ok("menüde Finans", (await m.p.locator("nav a:has-text('Finans')").count()) > 0);
  await m.p.goto(B + "/finans");
  const oz = await metin(m.p);
  ok("banka 2.500.000 + kasa 50.000", oz.includes("2.500.000,00") && oz.includes("50.000,00"));
  ok("çek vade ve teminat uyarıları", oz.includes("vadesi gelen 1 çek") && oz.includes("süresi dolan 1 teminat"));
  ok("beklenen kalemlerde çek ve fatura", oz.includes("AB-0045871") && oz.includes("AHB2026000123"));
  await m.p.screenshot({ path: `${SHOTS}/finans-ozet.png`, fullPage: true });

  console.log("2) Hesap ve virman");
  await m.p.goto(B + "/finans/hesaplar");
  await m.p.click("summary:has-text('Banka hesabı / kasa ekle')");
  await m.p.fill("input[name=ad]", "Garanti TL");
  await m.p.fill("input[name=banka]", "Garanti BBVA");
  await m.p.fill("input[name=iban]", "TR12 0006 2000 0000 0001 2345 67");
  await m.p.click("form:has(input[name=banka]) button:has-text('Ekle')");
  ok("banka hesabı eklendi", (await mesaj(m.p)).includes("Garanti TL eklendi"));
  await m.p.goto(B + "/finans/hareketler");
  await m.p.selectOption("select[name=tip]", "VIRMAN");
  await m.p.selectOption("select[name=hesap]", hesapDeger("Ziraat TL Ticari"));
  await m.p.selectOption("select[name=hedefHesap]", hesapDeger("Garanti TL"));
  await m.p.fill("input[name=tutar]", "300.000");
  await m.p.click("button:has-text('Kaydet')");
  ok("virman", (await mesaj(m.p)).includes("Virman kaydedildi"));
  await m.p.goto(B + "/finans/hesaplar");
  ok("bakiyeler: Ziraat 2.200.000, Garanti 300.000", (await bakiye(m.p, "Ziraat TL Ticari")) === 2200000 && (await bakiye(m.p, "Garanti TL")) === 300000);

  console.log("3) Faturalar");
  await m.p.goto(B + "/finans/faturalar");
  await m.p.locator("tr", { hasText: "AHB2026000123" }).locator("a:has-text('Öde')").click();
  await m.p.waitForURL(/hareketler\?/);
  ok("ödeme formu faturadan dolu", (await m.p.inputValue("input[name=tutar]")) === "222000.00" && (await m.p.inputValue("select[name=tip]")) === "ODEME");
  await m.p.selectOption("select[name=hesap]", hesapDeger("Ziraat TL Ticari"));
  await m.p.click("button:has-text('Kaydet')");
  ok("fatura ödendi", (await mesaj(m.p)).includes("Ödeme kaydedildi"));
  await m.p.goto(B + "/finans/faturalar");
  ok("fatura kapandı", (await m.p.locator("tr", { hasText: "AHB2026000123" }).textContent()).includes("Kapandı"));

  await m.p.click("summary:has-text('Fatura gir')");
  await m.p.fill("input[name=faturaNo]", "GID2026-77");
  await m.p.selectOption("select[name=cariId]", { label: "Çelik Demir Ticaret A.Ş." });
  await m.p.selectOption("select[name=projeId]", { label: "Demo Konut Projesi – A Blok" });
  await m.p.fill("input[name=vadeTarihi]", gun(15));
  await m.p.locator("input[name=k_tanim]").nth(0).fill("Kalıp iskele kiralama");
  await m.p.locator("input[name=k_miktar]").nth(0).fill("10");
  await m.p.locator("input[name=k_birimFiyat]").nth(0).fill("1000");
  await m.p.locator("select[name=k_tevkifat]").nth(0).selectOption("2/10");
  await m.p.locator("select[name=k_bilesen]").nth(0).selectOption("MAKINE");
  await m.p.click("button:has-text('Faturayı kaydet')");
  ok("alış faturası kaydedildi", (await mesaj(m.p)).includes("GID2026-77 kaydedildi"));
  const fid = sql("select id from faturalar where \"faturaNo\"='GID2026-77'");
  ok("KDV 2.000, tevkifat 400, toplam 12.000", sql(`select "kdvTutari"||'|'||"tevkifatTutari"||'|'||"toplamTutar" from faturalar where id='${fid}'`) === "2000.00|400.00|12000.00");
  ok("proje maliyetine MAKINE 10.000", sql(`select bilesen||'|'||tutar from maliyet_hareketleri where "kaynakTipi"='FATURA' and "kaynakId"='${fid}'`) === "MAKINE|10000.00");

  if (!(await m.p.locator("select[name=yon]").isVisible())) await m.p.click("summary:has-text('Fatura gir')");
  await m.p.selectOption("select[name=yon]", "SATIS");
  await m.p.fill("input[name=faturaNo]", "SAT2026-1");
  await m.p.selectOption("select[name=cariId]", { label: "Örnek Yapı Kooperatifi" });
  await m.p.locator("input[name=k_tanim]").nth(0).fill("1. hakediş bedeli");
  await m.p.locator("select[name=k_birim]").nth(0).selectOption("GOTURU");
  await m.p.locator("input[name=k_miktar]").nth(0).fill("1");
  await m.p.locator("input[name=k_birimFiyat]").nth(0).fill("500000");
  await m.p.click("button:has-text('Faturayı kaydet')");
  ok("satış faturası", (await mesaj(m.p)).includes("SAT2026-1 kaydedildi"));
  await m.p.click("a:has-text('Yalnız açık')");
  await m.p.waitForURL(/durum=acik/);
  ok("açık faturalar filtresi", (await m.p.locator("tbody tr").count()) === 2);

  console.log("4) Çek / senet");
  await m.p.goto(B + "/finans/cek-senet");
  const cekSatir = m.p.locator("tr", { hasText: "AB-0045871" });
  await cekSatir.locator("select[name=hesap]").selectOption(hesapDeger("Garanti TL"));
  await isaretle(m.p);
  await cekSatir.locator("button:has-text('Tahsil edildi')").click();
  ok("alınan çek tahsil edildi", (await mesaj(m.p)).includes("durum güncellendi"));
  await m.p.click("summary:has-text('Çek / senet')");
  await m.p.selectOption("select[name=yon]", "GIDER");
  await m.p.fill("input[name=no]", "VR-1001");
  await m.p.fill("input[name=tutar]", "75000");
  await m.p.selectOption("form:has(input[name=borclu]) select[name=cariId]", { label: "Akdeniz Hazır Beton Ltd." });
  await m.p.fill("input[name=vade]", gun(30));
  await m.p.click("form:has(input[name=borclu]) button:has-text('Kaydet')");
  ok("verilen çek kaydedildi", (await mesaj(m.p)).includes("Verilen çek kaydedildi"));
  await m.p.goto(B + "/finans/hesaplar");
  ok("Garanti = 300.000 + 1.200.000", (await bakiye(m.p, "Garanti TL")) === 1500000);

  console.log("5) Teminat");
  await m.p.goto(B + "/finans/teminat");
  ok("demo teminat ve komisyon (3.500.000 × %2,5 = 87.500)", (await metin(m.p)).includes("TM-2026-118") && (await metin(m.p)).includes("87.500,00"));
  await m.p.click("summary:has-text('Teminat mektubu')");
  await m.p.selectOption("form:has(input[name=mektupNo]) select[name=yon]", "ALINAN");
  await m.p.fill("input[name=mektupNo]", "TAS-55");
  await m.p.fill("form:has(input[name=mektupNo]) input[name=tutar]", "150000");
  await m.p.fill("form:has(input[name=mektupNo]) input[name=banka]", "Halkbank");
  await m.p.selectOption("form:has(input[name=mektupNo]) select[name=cariId]", { label: "Usta Kaba İnşaat Taşeronluk" });
  await m.p.click("form:has(input[name=mektupNo]) button:has-text('Kaydet')");
  ok("alınan teminat", (await mesaj(m.p)).includes("Teminat mektubu kaydedildi"));
  await isaretle(m.p);
  await m.p.locator("tr", { hasText: "TAS-55" }).locator("button:has-text('İade')").click();
  ok("teminat iade", (await mesaj(m.p)).includes("iade edildi"));

  console.log("6) Hakediş ödemesi bankaya işlenir (admin hazırlar ve onaylar)");
  await a.p.goto(B + "/sozlesmeler");
  await a.p.click("text=SZ-2026-0001");
  await a.p.waitForURL(/sozlesmeler\/[0-9a-f-]+$/);
  await a.p.click("button:has-text('1. hakedişi hazırla')");
  await a.p.waitForURL(/hakedis\/[0-9a-f-]+$/);
  const hUrl = a.p.url(), hId = hUrl.split("/").pop();
  await isaretle(a.p);
  await a.p.click("button:has-text('Onaya gönder')");
  await mesaj(a.p);
  for (let i = 0; i < 2; i++) {
    await a.p.goto(hUrl);
    if (!(await a.p.locator("button:has-text('Onayla')").count())) break;
    await isaretle(a.p);
    await a.p.click("button:has-text('Onayla')");
    await mesaj(a.p);
  }
  ok("hakediş onaylandı", sql(`select durum from hakedisler where id='${hId}'`) === "ONAYLANDI");
  const net = Number(sql(`select "odenecekNetTutar" from hakedisler where id='${hId}'`));
  await m.p.goto(hUrl);
  await m.p.selectOption("select[name=hesap]", hesapDeger("Ziraat TL Ticari"));
  await isaretle(m.p);
  await m.p.click("button:has-text('Ödendi olarak işaretle')");
  ok("muhasebe hakedişi ödedi", (await mesaj(m.p)).includes("ödendi"));
  ok("ödeme hareketi oluştu", Math.abs(Number(sql(`select tutar from finans_hareketleri where "hakedisId"='${hId}' and tip='ODEME'`)) - net) < 0.01);

  console.log("7) Cari ekstre");
  await m.p.goto(B + "/finans/cariler");
  await m.p.click("text=Usta Kaba İnşaat Taşeronluk");
  await m.p.waitForURL(/finans\/cariler\/[0-9a-f-]+$/);
  const ek = await metin(m.p);
  ok("taşeron ekstresi: hakediş + ödeme, bakiye 0", ek.includes("1. hakediş (net)") && ek.includes("Ödeme") && (await m.p.locator("tbody tr").last().locator("td").last().textContent()).includes("0,00"));
  await m.p.goto(B + "/finans/cariler");
  await m.p.click("text=Örnek Yapı Kooperatifi");
  await m.p.waitForURL(/finans\/cariler\/[0-9a-f-]+$/);
  // Satış faturası 600.000 borç, alınan çek 1.200.000 alacak → −600.000 (işverenin avansı)
  const son = tl(await m.p.locator("tbody tr").last().locator("td").last().textContent());
  ok("işveren bakiyesi −600.000 (avans fazlası)", son === -600000, String(son));
  const [dl] = await Promise.all([m.p.waitForEvent("download"), m.p.click("a:has-text('Excel')")]);
  const dosya = path.join(SHOTS, "ekstre.xlsx");
  await dl.saveAs(dosya);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(dosya);
  ok("ekstre Excel (formüllü bakiye)", String(wb.getWorksheet("Cari Ekstre").getCell("F6").formula || "").includes("F5"));

  console.log("8) Yetki ve görünüm");
  const sef = await (async () => {
    await a.p.goto(B + "/yonetim/kullanicilar");
    await a.p.click("text=Yeni Kullanıcı");
    const g = a.p.locator("details[open] form").first();
    await g.locator("input[name=adSoyad]").fill("Şef Ali");
    await g.locator("input[name=eposta]").fill("sef@firma.local");
    await g.locator("select[name=roleId]").selectOption({ label: "Şantiye Şefi" });
    await g.locator("input[name=sifre]").fill("Sifre12345");
    await g.locator("button[type=submit]").click();
    await mesaj(a.p);
    return giris("sef@firma.local");
  })();
  await sef.p.goto(B + "/finans");
  ok("şantiye şefi finansı göremez", (await sef.p.locator("text=Banka bakiyesi").count()) === 0);
  await m.p.goto(B + "/finans");
  await m.p.setViewportSize({ width: 390, height: 844 });
  await m.p.screenshot({ path: `${SHOTS}/finans-mobil.png`, fullPage: true });
  ok("mobilde yatay taşma yok", await m.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  await browser.close();
  console.log(`\n${gecen} geçti, ${kalan} kaldı`);
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
