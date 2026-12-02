// Paket 3A uçtan uca: personel, günlük/aylık puantaj, kopyalama, kilit, ay kapanışı, ekipman ve taşeron puantajı, maliyet defteri
// Kullanım: BASE_URL=http://localhost:3100 node tests/e2e/faz3a.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const gun = (n) => new Date(Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

async function giris(browser, eposta, sifre) {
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

(async () => {
  const browser = await chromium.launch();
  const { ctx, p } = await giris(browser, "admin@firma.local", "Admin12345");
  await p.goto(B + "/yonetim/lisans");
  await p.fill("textarea[name=icerik]", LIC);
  await p.click("text=Lisansı yükle");
  ok("lisans yüklendi", (await mesaj(p)).includes("Lisans yüklendi"));

  console.log("1) Personel kartı");
  await p.goto(B + "/personel");
  ok("demo personel listede (9)", (await p.locator("li details").count()) === 9);
  await p.click("summary:has-text('Yeni personel')");
  const f = p.locator("details[open] form").first();
  await f.locator("input[name=adSoyad]").fill("Test Usta");
  await f.locator("input[name=tcKimlikNo]").fill("12345678901");
  await f.locator("select[name=meslekId]").selectOption({ label: "Düz İşçi" });
  await f.locator("input[name=gunlukUcret]").fill("1.000");
  await f.locator("button[type=submit]").click();
  ok("geçersiz TC reddedilir", (await mesaj(p)).includes("Formda hatalı"));
  await f.locator("input[name=tcKimlikNo]").fill("10000000146");
  await f.locator("button[type=submit]").click();
  ok("personel eklendi (yevmiye 1.000 → 1000)", (await mesaj(p)).includes("Test Usta kaydedildi"));

  await p.goto(B + "/projeler");
  await p.click("text=Demo Konut Projesi – A Blok");
  await p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const proje = p.url();

  console.log("2) Günlük puantaj: toplu doldur, kopyala, mesai");
  await p.goto(`${proje}/puantaj?tarih=${gun(-2)}`);
  ok("10 kişi listelenir", (await p.locator("input[name=pid]").count()) === 10);
  await p.click("button:has-text('Boşlara “Çalıştı”')");
  await p.click("button:has-text('Puantajı kaydet')");
  ok("2 gün önce: 10 kişi kaydedildi", (await mesaj(p)).includes("10 kişinin puantajı kaydedildi"));
  await p.goto(`${proje}/puantaj?tarih=${gun(-1)}`);
  await isaretle(p);
  await p.click("button:has-text('Son günü kopyala')");
  ok("dün: son günden 10 kişi kopyalandı", (await mesaj(p)).includes("10 kişi kopyalandı"));
  await p.goto(`${proje}/puantaj?tarih=${gun(0)}`);
  await isaretle(p);
  await p.click("button:has-text('Boşlara “Çalıştı”')");
  const mehmet = await p.locator("div", { hasText: /^Mehmet Kaya/ }).locator("input[name=pid]").first().getAttribute("value").catch(() => null);
  const mid = mehmet ?? (await p.evaluate(() => [...document.querySelectorAll("input[name=pid]")].find((i) => i.parentElement.textContent.includes("Mehmet Kaya")).value));
  await p.fill(`input[name=mesai_${mid}]`, "2");
  await p.click("button:has-text('Puantajı kaydet')");
  await mesaj(p);
  await p.reload();
  let m = await metin(p);
  // 2166,67 (aylık 65.000/30) + 2.200 + 2×366,67 mesai + 2.200 + 2.300 + 1.600 + 260×9 + 2.100 + 2.100 + 1.500 + 1.000
  ok("bugünün işçilik maliyeti 20.240,01 ₺", m.includes("20.240,01"), m.match(/Günün işçilik maliyeti([\d.,]+)/)?.[1]);
  ok("Mehmet Kaya: 2.200 + 2 sa × 366,67 = 2.933,34", m.includes("2.933,34"));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: `${SHOTS}/puantaj-mobil.png`, fullPage: true });
  await p.setViewportSize({ width: 1440, height: 1000 });

  console.log("3) Aylık puantaj, Excel, bordro, ay kapanışı");
  await p.goto(`${proje}/puantaj/aylik?ay=${gun(0).slice(0, 7)}`);
  m = await metin(p);
  ok("aylık matriste 10 kişi", m.includes("10 kişi"));
  await p.screenshot({ path: `${SHOTS}/aylik.png`, fullPage: true });
  const [x] = await Promise.all([p.waitForEvent("download"), p.click("text=Excel indir")]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(await x.path());
  let sumVar = false; wb.worksheets[0].eachRow((r) => r.eachCell((c) => { if (c.formula && c.formula.startsWith("SUM(")) sumVar = true; }));
  ok("aylık Excel'de SUM formülleri", sumVar);
  const [b] = await Promise.all([p.waitForEvent("download"), p.click("text=Bordro aktarım dosyası")]);
  const csv = fs.readFileSync(await b.path(), "utf8");
  ok("bordro dosyası: kadrolu var, taşeron işçisi yok, TC dolu", csv.includes("Ahmet Yılmaz") && !csv.includes("Veli Arslan") && csv.includes("10000000146"));
  await isaretle(p);
  await p.click("button:has-text('Ayı kapat')");
  ok("ay kapatıldı", (await mesaj(p)).includes("kapatıldı"));
  await p.goto(`${proje}/puantaj?tarih=${gun(0)}`);
  ok("kapalı ayda puantaj kilitli", (await metin(p)).includes("puantajı kapatılmış") && (await p.locator("button:has-text('Puantajı kaydet')").count()) === 0);
  await p.goto(`${proje}/puantaj/aylik?ay=${gun(0).slice(0, 7)}`);
  await isaretle(p);
  await p.click("button:has-text('Ayı tekrar aç')");
  ok("ay tekrar açıldı", (await mesaj(p)).includes("tekrar açıldı"));

  console.log("4) Ekipman puantajı");
  await p.goto(`${proje}/ekipman?tarih=${gun(0)}`);
  const eid = async (ad) => p.evaluate((a) => [...document.querySelectorAll("input[name=eid]")].find((i) => i.parentElement.textContent.includes(a)).value, ad);
  await p.fill(`input[name=calisma_${await eid("JCB")}]`, "7,5");
  await p.fill(`input[name=calisma_${await eid("kule vinç")}]`, "8");
  const kmy = await eid("Damperli kamyon");
  await p.fill(`input[name=calisma_${kmy}]`, "8");
  await p.fill(`input[name=sefer_${kmy}]`, "14");
  await isaretle(p);
  await p.click("button:has-text('Kaydet')");
  ok("3 ekipman kaydedildi", (await mesaj(p)).includes("3 ekipmanın"));
  await p.reload();
  // JCB 7,5 sa × 1.500 + kule vinç 180.000/30 + kamyon 14 sefer × 850
  ok("günün ekipman maliyeti 29.150,00 ₺", (await metin(p)).includes("29.150,00"));

  console.log("5) Taşeron işçilik ve kesinti");
  await p.goto(`${proje}/taseron?tarih=${gun(0)}`);
  const kartIs = p.locator("section", { hasText: "İşçilik puantajı" });
  await kartIs.locator("select[name=taseronCariId]").selectOption({ label: "Usta Kaba İnşaat Taşeronluk" });
  await kartIs.locator("select[name=meslekId]").selectOption({ label: "Kalıpçı" });
  await kartIs.locator("input[name=kisiSayisi]").fill("8");
  await kartIs.locator("input[name=fazlaMesaiSaat]").fill("16");
  await kartIs.locator("input[name=adamGunFiyati]").fill("2000");
  await isaretle(p);
  await kartIs.locator("button:has-text('Ekle')").click();
  ok("işçilik kaydı", (await mesaj(p)).includes("8 kişi"));
  const kartKs = p.locator("section", { hasText: "Kesinti puantajı" });
  await kartKs.locator("select[name=taseronCariId]").selectOption({ label: "Usta Kaba İnşaat Taşeronluk" });
  await kartKs.locator("input[name=aciklama]").fill("Öğle yemeği 12 kişi");
  await kartKs.locator("input[name=miktar]").fill("12");
  await kartKs.locator("input[name=birimFiyat]").fill("250");
  await isaretle(p);
  await kartKs.locator("button:has-text('Kesinti ekle')").click();
  ok("kesinti kaydı", (await mesaj(p)).includes("Kesinti kaydedildi"));
  await p.reload();
  ok("ay özeti net = 21.333,28 − 3.000 = 18.333,28", (await metin(p)).includes("18.333,28"));

  console.log("6) Maliyet defteri → proje bütçesi (gerçekleşen)");
  await p.goto(proje);
  m = await metin(p);
  // İşçilik: kadrolu (operatör hariç) 3 gün; Makine: operatör 3 gün + ekipman; Taşeron: taşeron işçisi 3 gün + adam-gün − kesinti
  ok("İşçilik gerçekleşen 35.133,35", m.includes("35.133,35"));
  ok("Makine gerçekleşen 36.170,00", m.includes("36.170,00"));
  ok("Taşeron gerçekleşen 35.433,28", m.includes("35.433,28"));

  console.log("7) Kilit ve fiyat gizliliği (saha mühendisi)");
  await p.goto(B + "/yonetim/kullanicilar");
  await p.click("text=Yeni Kullanıcı");
  const uf = p.locator("details[open] form").first();
  await uf.locator("input[name=adSoyad]").fill("Saha Müh");
  await uf.locator("input[name=eposta]").fill("saha@firma.local");
  await uf.locator("select[name=roleId]").selectOption({ label: "Saha Mühendisi" });
  await uf.locator("input[name=sifre]").fill("Saha12345");
  await uf.locator("button[type=submit]").click();
  await mesaj(p);
  await p.goto(proje);
  await p.selectOption("select[name=userId]", { label: "Saha Müh" });
  await p.click("button:has-text('Ekibe ekle')");
  await mesaj(p);
  const s = await giris(browser, "saha@firma.local", "Saha12345");
  await s.p.goto(`${proje}/puantaj?tarih=${gun(-5)}`);
  const sm = await metin(s.p);
  ok("5 gün önceki puantaj saha mühendisine kilitli", sm.includes("günden eski kayıtlar kilitli") && (await s.p.locator("button:has-text('Puantajı kaydet')").count()) === 0);
  await s.p.goto(`${proje}/puantaj?tarih=${gun(0)}`);
  ok("saha mühendisi bugünü girebilir ama tutar göremez", (await s.p.locator("button:has-text('Puantajı kaydet')").count()) === 1 && !(await metin(s.p)).includes("₺"));
  const r = await s.p.request.get(`${B}/api/puantaj/aylik?projeId=${proje.split("/").pop()}&ay=${gun(0).slice(0, 7)}&bicim=bordro`);
  ok("saha mühendisi bordro dosyasını indiremez (403)", r.status() === 403);

  console.log("8) Mobil");
  const mob = await browser.newContext({ ...devices["iPhone 13"] });
  await mob.addCookies(await ctx.cookies());
  const mp = await mob.newPage();
  for (const yol of [`${proje}/puantaj`, `${proje}/ekipman`, `${proje}/taseron`, `${B}/personel`, `${B}/ekipmanlar`]) {
    await mp.goto(yol);
    ok(`mobil taşma yok: ${yol.replace(B, "").replace(/projeler\/[0-9a-f-]+/, "projeler/:id")}`, !(await mp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1)));
  }
  await mp.goto(`${proje}/ekipman`);
  await mp.screenshot({ path: `${SHOTS}/ekipman-mobil.png`, fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
