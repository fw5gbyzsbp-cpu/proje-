// Faz 2 uçtan uca: teklif → fiyat revizyonu → kabul → sözleşme süreci → aşamalar → dokümanlar; ayrıca red → iptal
// Kullanım: BASE_URL=http://localhost:3100 node tests/e2e/faz2.e2e.js <lisans.lic> <ekran-klasoru>
// Boş (migrate + seed --demo) veritabanında çalıştırılmalıdır.
const { chromium, devices } = require("playwright");
const ExcelJS = require(require.resolve("exceljs", { paths: [process.cwd()] }));
const fs = require("fs");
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
    }, bas, { timeout: 15000 });
    return (await h.jsonValue()) || "";
  } catch { return ""; } finally { await isaretle(p); }
};
const metin = async (p) => (await p.textContent("main")) || "";
const tl = (s) => Number(s.replace(/[^\d,-]/g, "").replace(",", "."));

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("dialog", (d) => d.accept());
  await p.goto(B + "/giris");
  await p.fill("input[name=eposta]", "admin@firma.local");
  await p.fill("input[name=sifre]", "Admin12345");
  await p.click("button[type=submit]");
  await p.waitForURL(B + "/");
  await isaretle(p);
  await p.goto(B + "/yonetim/lisans");
  await p.fill("textarea[name=icerik]", LIC);
  await p.click("text=Lisansı yükle");
  ok("lisans yüklendi", (await mesaj(p)).includes("Lisans yüklendi"));

  console.log("1) Proje sekmeleri (süreç haritası)");
  await p.goto(B + "/projeler?sekme=teklif");
  ok("Teklif Aşamasında sekmesinde DEMO-02", (await metin(p)).includes("Demo Okul Binası (Teklif)"));
  await p.goto(B + "/projeler");
  ok("Devam Eden sekmesinde DEMO-02 yok", !(await metin(p)).includes("Demo Okul Binası"));
  await p.goto(B + "/projeler?sekme=teklif");
  await p.click("text=Demo Okul Binası (Teklif)");
  await p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const proje = p.url();

  console.log("2) Teklif-1 hesabı");
  await p.goto(proje + "/teklifler");
  await p.click("text=Yeni Teklif");
  await p.click("button:has-text('Teklifi hesapla')");
  await p.waitForURL(/teklifler\/[0-9a-f-]+$/);
  const teklif1 = p.url();
  let m = await metin(p);
  // Elle hesap: D = 12.753.000; DL = 165.000×16 + 450.000 + 18.000×16 + D×%0,6 + D×%0,25 = 3.486.400,50
  // Risk %3 = 382.590; toplam maliyet = 16.621.990,50; hedef kâr %15 = 2.493.298,58 → hedef bedel 19.115.289,08
  ok("doğrudan maliyet 12.753.000,00", m.includes("12.753.000,00"));
  ok("dolaylı maliyet 3.486.400,50 (aylık × 16 ay + götürü + oran)", m.includes("3.486.400,50"));
  ok("risk payı 382.590,00", m.includes("382.590,00"));
  ok("toplam maliyet 16.621.990,50", m.includes("16.621.990,50"));
  const bedel1 = tl(m.match(/Teklif bedeli \(KDV hariç\)([\d.,]+)/)[1]);
  // Birim fiyat kuruş yuvarlamasının üst sınırı: Σmiktar × 0,005 = 12.925 × 0,005 ≈ 64,63 ₺
  ok("teklif bedeli hedefe (19.115.289,08) yuvarlama sınırı içinde", Math.abs(bedel1 - 19115289.08) <= 64.63, bedel1);
  ok("cetvelde Kaba İnşaat grubu ve 1.6", m.includes("Kaba İnşaat") && m.includes("1.6"));
  await p.screenshot({ path: `${SHOTS}/teklif-detay.png`, fullPage: true });

  console.log("3) Excel çıktıları");
  const [d1] = await Promise.all([p.waitForEvent("download"), p.click("text=İşveren Excel")]);
  const wb1 = new ExcelJS.Workbook(); await wb1.xlsx.readFile(await d1.path());
  ok("işveren dosyası: Teklif Özeti + Birim Fiyat Cetveli", wb1.worksheets.map((w) => w.name).join("|") === "Teklif Özeti|Birim Fiyat Cetveli", wb1.worksheets.map((w) => w.name));
  const cetvel = wb1.getWorksheet("Birim Fiyat Cetveli");
  const basliklar = cetvel.getRow(5).values.join("|");
  ok("işveren dosyasında maliyet sütunu YOK", !/Maliyet/i.test(basliklar), basliklar);
  let formulVar = false, toplamHucre = null;
  cetvel.eachRow((r) => r.eachCell((c) => { if (c.formula) formulVar = true; if (String(r.getCell(1).value).startsWith("TEKLİF BEDELİ")) toplamHucre = r.getCell(7).value; }));
  ok("cetvelde formüller var (ROUND, SUM)", formulVar);
  ok("Excel teklif bedeli = ekrandaki bedel", toplamHucre && Math.abs(toplamHucre.result - bedel1) < 0.01, JSON.stringify(toplamHucre));
  const [d2] = await Promise.all([p.waitForEvent("download"), p.click("text=İç maliyet analizi")]);
  const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.readFile(await d2.path());
  ok("iç analiz: Maliyet Özeti + maliyet sütunları", wb2.worksheets[0].name === "Maliyet Özeti" && /Maliyet B\.F\./.test(wb2.getWorksheet("Birim Fiyat Cetveli").getRow(5).values.join("|")));
  fs.copyFileSync(await d1.path(), `${SHOTS}/DEMO-02_Teklif-1.xlsx`);

  console.log("4) Gönder → fiyat revizyonu → Teklif-2");
  await isaretle(p);
  await p.click("button:has-text('İşverene gönderildi')");
  ok("Teklif-1 gönderildi", (await mesaj(p)).includes("gönderildi"));
  await p.reload();
  await p.fill("textarea[name=geriBildirim]", "Toplam bedelde indirim talep edildi");
  await p.click("button:has-text('Fiyat revizyonu istendi')");
  await p.waitForURL((u) => u.href !== teklif1 && /teklifler\/[0-9a-f-]+$/.test(u.href));
  m = await metin(p);
  ok("Teklif-2 taslak açıldı ve Teklif-1'e bağlı", m.includes("Teklif-2") && m.includes("Taslak") && m.includes("Toplam bedelde indirim talep edildi"));
  await isaretle(p);
  await p.click("text=Parametreleri düzenle / yeniden hesapla");
  await p.fill("input[name=karOrani]", "12");
  await p.click("button:has-text('Yeniden hesapla ve kaydet')");
  ok("Teklif-2 yeniden hesaplandı", (await mesaj(p)).includes("yeniden hesaplandı"));
  await p.reload();
  const bedel2 = tl((await metin(p)).match(/Teklif bedeli \(KDV hariç\)([\d.,]+)/)[1]);
  // Hedef 18.616.629,36; birim fiyat kuruş yuvarlamasının üst sınırı Σmiktar × 0,005 = 12.925 × 0,005 ≈ 64,63 ₺
  ok("kâr %12 → bedel düştü, hedefe yuvarlama sınırı içinde", bedel2 < bedel1 && Math.abs(bedel2 - 18616629.36) <= 64.63, bedel2);
  ok("yuvarlama farkı ekranda açıkça gösteriliyor", (await metin(p)).includes("birim fiyat yuvarlaması"));
  await p.goto(proje + "/dolayli");
  ok("Plan-0 gönderilmiş teklifte kullanıldığı için kilitli", (await metin(p)).includes("kilitli"));

  console.log("5) Kabul → sözleşme süreci");
  await p.goBack();
  await isaretle(p);
  await p.click("button:has-text('İşverene gönderildi')");
  await mesaj(p);
  await p.reload();
  await p.fill("textarea[name=geriBildirim]", "Revize teklif kabul edildi");
  await p.click("button:has-text('Kabul edildi')");
  const km = await mesaj(p);
  ok("kabul mesajı: sözleşme süreci + uygulama bütçesi", km.includes("sözleşme sürecine geçti"), km);
  await p.goto(proje);
  m = await metin(p);
  ok("proje durumu: Sözleşme Sürecinde", m.includes("Sözleşme Sürecinde"));
  ok("proje sayfasında aşama kartı (0 / 15)", m.includes("0 / 15"));
  await p.goto(proje + "/kesif");
  await p.click("text=Teklif Keşfi");
  await p.waitForLoadState("networkidle");
  ok("keşifte Rev-1 = Uygulama bütçesi (maliyetlendirme güncellemesi)", (await metin(p)).includes("Uygulama bütçesi"));
  await p.goto(proje + "/dolayli");
  ok("dolaylı Plan-1 uygulama aşamasında oluştu", (await metin(p)).includes("Plan-1") && (await metin(p)).includes("Uygulama bütçesi"));
  await p.screenshot({ path: `${SHOTS}/dolayli.png`, fullPage: true });
  await p.goto(B + "/projeler");
  ok("proje artık Devam Eden sekmesinde", (await metin(p)).includes("Demo Okul Binası"));

  console.log("6) Aşamalar → inşaat başlaması");
  await p.goto(proje + "/asamalar");
  ok("15 standart aşama, 3 grup", (await p.locator("li details").count()) === 15 && (await metin(p)).includes("Proje Kapanışı"));
  const yer = p.locator("li", { hasText: "Yer teslimi" });
  await yer.locator("summary").click();
  await yer.locator("select[name=durum]").selectOption("TAMAMLANDI");
  await isaretle(p);
  await yer.locator("button:has-text('Kaydet')").click();
  const am = await mesaj(p);
  ok("yer teslimi → proje Devam Ediyor", am.includes("Devam Ediyor"), am);
  await p.reload();
  ok("ilerleme 1 / 15", (await metin(p)).includes("1 / 15"));

  console.log("7) Dokümanlar ve sürümler");
  const dosya = (ad, icerik) => ({ name: ad, mimeType: "application/pdf", buffer: Buffer.from(icerik) });
  await p.goto(proje + "/dokumanlar");
  await p.click("summary:has-text('Dosya yükle')");
  await p.setInputFiles("input[name=dosya]", [dosya("Sozlesme.pdf", "%PDF-1.4 v1"), dosya("Yer_Teslim_Tutanagi.pdf", "%PDF-1.4 tutanak")]);
  await p.selectOption("select[name=klasor]", "Sözleşme");
  await isaretle(p);
  await p.click("button:has-text('Yükle')");
  ok("2 dosya yüklendi", (await mesaj(p)).includes("2 dosya yüklendi"));
  await p.waitForTimeout(1000); // ilk yüklemeden sonra form sıfırlanıp kapanabiliyor; durulmasını bekle
  if (!(await p.locator("select[name=klasor]").isVisible())) await p.click("summary:has-text('Dosya yükle')");
  await p.setInputFiles("input[name=dosya]", [dosya("Sozlesme.pdf", "%PDF-1.4 v2 imzali")]);
  await p.selectOption("select[name=klasor]", "Sözleşme");
  await isaretle(p);
  await p.click("button:has-text('Yükle')");
  ok("aynı ad → yeni sürüm", (await mesaj(p)).includes("yeni sürümü"));
  await p.reload();
  ok("v2 rozeti ve 1 eski sürüm", (await metin(p)).includes("v2") && (await metin(p)).includes("1 eski sürüm"));
  const link = await p.locator("a", { hasText: "Sozlesme.pdf" }).first().getAttribute("href");
  const r = await p.request.get(B + link);
  ok("indirilen dosya son sürüm", r.status() === 200 && (await r.text()).includes("v2 imzali"));
  const yetkisiz = await browser.newContext();
  ok("oturumsuz indirme reddedilir", (await (await yetkisiz.request.get(B + link)).status()) === 401);

  console.log("8) Red → iptal arşivi");
  await p.goto(B + "/projeler?sekme=teklif");
  await p.click("text=Yeni Proje");
  await p.fill("input[name=kod]", "RED-01");
  await p.fill("input[name=ad]", "Reddedilecek Teklif Projesi");
  await p.selectOption("select[name=durum]", "TEKLIF");
  await p.click("button:has-text('Projeyi Oluştur')");
  await p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const redProje = p.url();
  await p.goto(redProje + "/kesif");
  await p.click("text=Yeni Keşif");
  await p.fill("input[name=ad]", "Ön Keşif");
  await p.click("button:has-text('Oluştur (Rev-0)')");
  await p.waitForURL(/kesif\/[0-9a-f-]+/);
  await p.fill("input[name=pozNo]", "FRM-BIMS-19");
  await p.fill("input[name=miktar]", "1000");
  await isaretle(p);
  await p.click("button:has-text('Ekle')");
  await mesaj(p);
  await p.goto(redProje + "/teklifler");
  await p.click("text=Yeni Teklif");
  await p.click("button:has-text('Teklifi hesapla')");
  await p.waitForURL(/teklifler\/[0-9a-f-]+$/);
  ok("dolaylı plansız teklif: 420.000 × 1,03 × 1,15 = 497.490,00", (await metin(p)).includes("497.490,00"));
  await isaretle(p);
  await p.click("button:has-text('İşverene gönderildi')");
  await mesaj(p);
  await p.reload();
  await p.click("button:has-text('Reddedildi')");
  ok("red nedeni zorunlu", (await mesaj(p)).includes("Red nedenini yazın"));
  await p.fill("textarea[name=geriBildirim]", "Bütçe aşıldı");
  await p.click("button:has-text('Reddedildi')");
  ok("reddedildi → iptal arşivi", (await mesaj(p)).includes("İptal edilen projeler"));
  await p.goto(B + "/projeler?sekme=iptal");
  ok("İptal Edilen sekmesinde görünür", (await metin(p)).includes("Reddedilecek Teklif Projesi"));

  console.log("9) Mobil");
  const mob = await browser.newContext({ ...devices["iPhone 13"] });
  await mob.addCookies(await ctx.cookies());
  const mp = await mob.newPage();
  for (const yol of ["/teklifler", "/dolayli", "/asamalar", "/dokumanlar", ""]) {
    await mp.goto(proje + yol);
    ok(`mobil taşma yok: ${yol || "/proje"}`, !(await mp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1)));
  }
  await mp.goto(proje + "/asamalar");
  await mp.screenshot({ path: `${SHOTS}/asamalar-mobil.png`, fullPage: true });
  await mp.goto(proje);
  await mp.screenshot({ path: `${SHOTS}/proje-mobil.png`, fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
