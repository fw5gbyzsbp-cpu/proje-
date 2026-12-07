// Raporlar ve Excel'den içe aktarma uçtan uca
// Kullanım: BASE_URL=http://localhost:3100 node tests/e2e/faz3d.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
const { chromium, devices } = require("playwright");
const ExcelJS = require(require.resolve("exceljs", { paths: [process.cwd()] }));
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
    }, bas, { timeout: 30000 });
    return (await h.jsonValue()) || "";
  } catch { return ""; } finally { await isaretle(p); }
};
const metin = async (p) => (await p.textContent("main")) || "";
const gun = (n) => new Date(Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z") + n * 86400000);
const trTarih = (t) => `${String(t.getUTCDate()).padStart(2, "0")}.${String(t.getUTCMonth() + 1).padStart(2, "0")}.${t.getUTCFullYear()}`;
const iso = (t) => t.toISOString().slice(0, 10);

async function ornekExcel(dosya) {
  const wb = new ExcelJS.Workbook();
  const b = wb.addWorksheet("Beton 2026");
  b.addRow(["ABC İNŞAAT — BETON TAKİP ÇİZELGESİ"]); b.addRow([]);
  b.addRow(["Tarih", "İrs. No", "Araç Plaka", "Firma", "Beton Cinsi", "Miktar (m3)", "Döküm Yeri", "B.Fiyat", "KDV %"]);
  b.addRow([trTarih(gun(-20)), "BT-901", "34 aa 1", "Yeni Beton A.Ş.", "c30", "9,5", "A Blok temel", "2.450", "%20"]);
  b.addRow([gun(-19), "BT-902", "34 aa 2", "Yeni Beton A.Ş.", "C35", 8, "A Blok perde", 2600, 20]);
  b.addRow(["31.02.2026", "BT-903", "34 aa 3", "Yeni Beton A.Ş.", "C30", 9, "A Blok kolon", 2450, 20]); // geçersiz tarih
  b.addRow([trTarih(gun(-18)), "BT-901", "34 aa 1", "Yeni Beton A.Ş.", "C30", 9.5, "A Blok temel", 2450, 20]); // mükerrer irsaliye
  const d = wb.addWorksheet("Demir");
  d.addRow(["Tarih", "Fiş No", "Satıcı", "Ø8", "Ø10", "Ø12", "Ton Fiyatı"]);
  d.addRow([trTarih(gun(-17)), "DM-11", "Çelik Demir Ticaret A.Ş.", 1250, null, 3480, "28.500"]);
  d.addRow([trTarih(gun(-16)), "DM-12", "Çelik Demir Ticaret A.Ş.", null, 2100, 500, 28500]);
  const s = wb.addWorksheet("Sayfa3");
  s.addRow(["Tarih", "Malzeme", "Palet", "Adet", "Birim Fiyat", "Tedarikçi", "İrsaliye"]);
  s.addRow([trTarih(gun(-15)), "Bims blok 19'luk", 10, 1200, "18,5", "Bimsçi Ltd.", "BM-1"]);
  s.addRow([trTarih(gun(-14)), "Gazbeton 25'lik", 4, 240, 95, "Bimsçi Ltd.", "BM-2"]); // yeni malzeme otomatik
  const n = wb.addWorksheet("Notlar");
  n.addRow(["Ad", "Telefon"]); n.addRow(["Şoför Ahmet", "0555"]);
  await wb.xlsx.writeFile(dosya);
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  p.on("dialog", (dlg) => dlg.accept());
  await p.goto(B + "/giris");
  await p.fill("input[name=eposta]", "admin@firma.local");
  await p.fill("input[name=sifre]", "Admin12345");
  await p.click("button[type=submit]");
  await p.waitForURL(B + "/");
  await isaretle(p);
  await p.goto(B + "/yonetim/lisans");
  await p.fill("textarea[name=icerik]", LIC);
  await p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(p)).includes("Lisans yüklendi"));
  await p.goto(B + "/projeler");
  await p.click("text=Demo Konut Projesi – A Blok");
  await p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const proje = p.url(), projeId = proje.split("/").pop();

  console.log("1) Dağınık Excel'i yükle, otomatik tanıma");
  const dosya = path.join(SHOTS, "eski-takip.xlsx");
  await ornekExcel(dosya);
  await p.goto(`${proje}/ice-aktar`);
  await p.setInputFiles("input[name=dosya]", dosya);
  await p.click("button:has-text('Yükle ve önizle')");
  await p.waitForURL(/dosya=/);
  let m = await metin(p);
  ok("Beton sayfası otomatik tanındı", /Sayfa: Beton 2026\s*Otomatik: Beton girişi/.test(m));
  ok("Demir sayfası otomatik tanındı", /Sayfa: Demir\s*Otomatik: Demir girişi/.test(m));
  ok("Bims sayfası veriden tanındı", /Sayfa: Sayfa3\s*Otomatik: Bims \/ tuğla girişi/.test(m));
  ok("Notlar sayfası tanınmadı (atlanır)", /Sayfa: Notlar\s*Tür anlaşılamadı/.test(m));
  const sec = async (etiket) => p.inputValue(`select[aria-label="${etiket} sütunu"]`);
  ok("başlık eşleme: İrs. No→irsaliye, Beton Cinsi→sınıf, Döküm Yeri→mahal, B.Fiyat→birim fiyat", (await sec("İrs. No")) === "irsaliyeNo" && (await sec("Beton Cinsi")) === "betonSinifi" && (await sec("Döküm Yeri")) === "dokumMahalli" && (await sec("B.Fiyat")) === "birimFiyat");
  ok("demir çap sütunları Ø8/Ø10/Ø12", (await sec("Ø8")) === "cap_8" && (await sec("Ø12")) === "cap_12");
  ok("başlık satırı antetin altında bulundu (satır 3)", m.includes("Başlık satırı: 3"));
  ok("beton: 2 aktarılacak, 1 mükerrer", (await p.getAttribute("[data-gecerli]", "data-gecerli")) === "2" && (await p.getAttribute("[data-mukerrer]", "data-mukerrer")) === "1");
  ok("geçersiz tarih satırı işaretlendi", m.includes("tarih okunamadı"));
  ok("c30 → C30, '9,5' → 9.5", m.includes("C30") && m.includes("9.5"));
  await p.screenshot({ path: `${SHOTS}/ice-aktar-onizleme.png`, fullPage: true });

  console.log("2) Eşlemeyi elle değiştir → önizleme güncellenir");
  await p.selectOption(`select[aria-label="Döküm Yeri sütunu"]`, "");
  await p.click("button:has-text('Önizlemeyi güncelle')");
  await p.waitForLoadState("networkidle");
  ok("mahal sütunu alınmayınca 'Belirtilmemiş'", (await metin(p)).includes("Belirtilmemiş"));
  await p.selectOption(`select[aria-label="Döküm Yeri sütunu"]`, "dokumMahalli");
  await p.click("button:has-text('Önizlemeyi güncelle')");
  await p.waitForLoadState("networkidle");
  ok("geri alındı", (await metin(p)).includes("A Blok temel") && !(await metin(p)).includes("Belirtilmemiş"));

  console.log("3) Aktar ve tekrar aktar (mükerrer koruması)");
  await isaretle(p);
  await p.click("button:has-text('kaydı içe aktar')");
  m = await mesaj(p);
  ok("beton 2 eklendi, 1 mükerrer, 1 hatalı", m.includes("Beton girişi: 2 kayıt eklendi, 1 mükerrer atlandı, 1 hatalı satır atlandı"), m);
  ok("demir 2, bims 2 eklendi", m.includes("Demir girişi: 2 kayıt eklendi") && m.includes("Bims / tuğla girişi: 2 kayıt eklendi"), m);
  await p.reload();
  await isaretle(p);
  await p.click("button:has-text('kaydı içe aktar')");
  m = await mesaj(p);
  ok("aynı dosya tekrar: hiçbir şey çiftlenmedi", m.includes("Beton girişi: 0 kayıt eklendi") && m.includes("Demir girişi: 0 kayıt eklendi") && m.includes("Bims / tuğla girişi: 0 kayıt eklendi"), m);
  await p.goto(B + "/cariler?q=Yeni Beton");
  ok("yeni tedarikçi otomatik oluştu", (await metin(p)).includes("Yeni Beton A.Ş."));

  console.log("4) Raporlar");
  const aralik = `bas=${iso(gun(-25))}&bit=${iso(gun(0))}`;
  await p.goto(`${proje}/raporlar/beton?${aralik}`);
  m = await metin(p);
  ok("beton raporu: 2 mikser, 17,5 m³", m.includes("Mikser: 2") && m.includes("Toplam beton: 17,5 m³"));
  ok("tutar: 9,5×2.450 + 8×2.600 = 44.075,00", m.includes("44.075,00"));
  ok("gün grupları ve ara toplam", (await p.locator("[data-ara-toplam]").count()) === 2);
  const [x] = await Promise.all([p.waitForEvent("download"), p.click("text=Excel indir")]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(await x.path());
  const formuller = []; wb.worksheets[0].eachRow((r) => r.eachCell((c) => { if (c.formula) formuller.push(c.formula); }));
  ok("Excel'de SUBTOTAL formülleri (grup + genel)", formuller.filter((f) => f.startsWith("SUBTOTAL(9,")).length >= 6, formuller.length);
  await p.emulateMedia({ media: "print" });
  ok("yazdırırken menü ve düğmeler gizli", !(await p.isVisible("aside")) && !(await p.isVisible("text=Excel indir")));
  await p.screenshot({ path: `${SHOTS}/rapor-yazdir.png`, fullPage: true });
  await p.emulateMedia({ media: "screen" });
  await p.goto(`${proje}/raporlar/beton?${aralik}&fiyatsiz=1`);
  m = await metin(p);
  ok("işveren kopyası: fiyat yok", !m.includes("₺") && m.includes("17,5 m³"));
  await p.goto(`${proje}/raporlar/demir?${aralik}`);
  m = await metin(p);
  ok("demir raporu: 7,33 ton, çap dağılımı", m.includes("Toplam demir: 7,33 ton") && m.includes("Ø12: 3,98 t"), m.match(/Toplam demir: [^Ç]+/)?.[0]);
  await p.goto(`${proje}/raporlar/duvar?${aralik}`);
  ok("bims raporu: otomatik oluşan Gazbeton 25'lik dahil", (await metin(p)).includes("Gazbeton 25'lik"));
  for (const tur of ["imalat", "ekipman", "taseron", "puantaj", "satinalma"]) {
    const r = await p.goto(`${proje}/raporlar/${tur}?${aralik}`);
    ok(`${tur} raporu açılıyor`, r.status() === 200 && (await metin(p)).includes("Rapor"));
  }
  await p.goto(`${proje}/beton`);
  ok("modül sayfasında Rapor düğmesi", (await p.locator("a:has-text('Rapor')").count()) >= 1);

  console.log("5) Yetki: saha mühendisi");
  await p.goto(B + "/yonetim/kullanicilar");
  await p.click("text=Yeni Kullanıcı");
  const f = p.locator("details[open] form").first();
  await f.locator("input[name=adSoyad]").fill("Müh Test");
  await f.locator("input[name=eposta]").fill("muh@firma.local");
  await f.locator("select[name=roleId]").selectOption({ label: "Saha Mühendisi" });
  await f.locator("input[name=sifre]").fill("Sifre12345");
  await f.locator("button[type=submit]").click();
  await mesaj(p);
  await p.goto(proje);
  await p.selectOption("select[name=userId]", { label: "Müh Test" });
  await p.click("button:has-text('Ekibe ekle')");
  await mesaj(p);
  const mctx = await browser.newContext();
  const mp = await mctx.newPage();
  await mp.goto(B + "/giris"); await mp.fill("input[name=eposta]", "muh@firma.local"); await mp.fill("input[name=sifre]", "Sifre12345"); await mp.click("button[type=submit]"); await mp.waitForURL(B + "/");
  await mp.goto(`${proje}/ice-aktar`);
  ok("saha mühendisi içe aktaramaz", mp.url().includes("/yetkisiz"));
  await mp.goto(`${proje}/raporlar/beton?${aralik}`);
  ok("saha mühendisi raporu görür ama fiyatsız", (await metin(mp)).includes("17,5 m³") && !(await metin(mp)).includes("₺"));
  const r2 = await mp.request.get(`${B}/api/rapor/beton?projeId=${projeId}&${aralik}`);
  ok("Excel indirebilir (fiyatsız)", r2.status() === 200);

  console.log("6) Mobil");
  const mob = await browser.newContext({ ...devices["iPhone 13"] });
  await mob.addCookies(await ctx.cookies());
  const mobp = await mob.newPage();
  for (const yol of [`${proje}/raporlar`, `${proje}/raporlar/beton?${aralik}`, `${proje}/ice-aktar`]) {
    await mobp.goto(yol);
    ok(`mobil taşma yok: ${yol.replace(/.*projeler\/[0-9a-f-]+/, "")}`, !(await mobp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1)));
  }

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
