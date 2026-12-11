// Bordro: parametreler, puantajdan hesap (net→brüt), taşeron hariç, aylık ücretli, kümülatif matrah, onay kilidi, brüt mod, Excel, yetki, mobil
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5f.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const kullaniciEkle = async (a, ad, eposta, rol) => {
  await a.p.goto(B + "/yonetim/kullanicilar");
  await a.p.click("text=Yeni Kullanıcı");
  const g = a.p.locator("details[open] form").first();
  await g.locator("input[name=adSoyad]").fill(ad);
  await g.locator("input[name=eposta]").fill(eposta);
  await g.locator("select[name=roleId]").selectOption({ label: rol });
  await g.locator("input[name=sifre]").fill("Sifre12345");
  await g.locator("button[type=submit]").click();
  await mesaj(a.p);
};
// Puantaj: kişi, ay, gün sayısı (her gün 1,00; yevmiye kişinin günlük ücreti)
const puantajGir = (ad, ym, gunSayisi) => sql(`insert into puantajlar (id, "projeId", "personelId", tarih, "gunDegeri", yevmiye, "fazlaMesaiSaatUcreti", tutar, "updatedAt")
  select gen_random_uuid(), (select id from projeler where kod='DEMO-01'), p.id, ('${ym}-01'::date + g), 1, p."gunlukUcret", 0, p."gunlukUcret", now()
  from personeller p, generate_series(0, ${gunSayisi - 1}) g where p."adSoyad"='${ad}' on conflict do nothing`);
const satir = (ad, ym, alan) => sql(`select s."${alan}" from bordro_satirlari s join bordrolar b on b.id=s."bordroId" join personeller p on p.id=s."personelId" where p."adSoyad"='${ad}' and b.yil=${ym.slice(0, 4)} and b.ay=${Number(ym.slice(5))}`);

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  puantajGir("Mehmet Kaya", "2026-11", 22); // 22 × 2.200 = 48.400 net
  puantajGir("Mustafa Şahin", "2026-11", 20); // 20 × 1.600 = 32.000 net
  puantajGir("Veli Arslan", "2026-11", 20); // taşeron işçisi → bordroya girmez
  puantajGir("Mehmet Kaya", "2026-12", 10);

  console.log("1) Parametreler");
  await a.p.goto(B + "/ik/bordro?donem=2026-11");
  ok("menüde Bordro", (await a.p.locator("nav a:has-text('Bordro')").count()) > 0);
  const t0 = await metin(a.p);
  ok("hesaplanmadı + parametre uyarısı", t0.includes("Kasım 2026 bordrosu hesaplanmadı") && t0.includes("2026 parametreleri girilmemiş"));
  await isaretle(a.p);
  await a.p.locator("form:has(input[name=asgariBrut]) button[type=submit]").click();
  ok("2026 parametreleri kaydedildi", (await mesaj(a.p)).includes("2026 parametreleri kaydedildi"));
  ok("dilimler kaydedildi", sql(`select jsonb_array_length(dilimler) from bordro_parametreleri where yil=2026`) === "5");

  console.log("2) Kasım bordrosu");
  await a.p.goto(B + "/ik/bordro?donem=2026-11");
  await isaretle(a.p);
  await a.p.click("button:has-text('Bordroyu hesapla')");
  const m1 = await mesaj(a.p);
  ok("3 personel (taşeron hariç, aylık ücretli dahil)", m1.includes("3 personel"), m1);
  await a.p.reload();
  ok("toplam net = 48.400 + 32.000 + 65.000", (await a.p.locator("[data-net]").getAttribute("data-net")) === "145400.00");
  ok("taşeron işçisi yok", !(await metin(a.p)).includes("Veli Arslan"));
  ok("net ücretten brüte: Mehmet net 48.400", satir("Mehmet Kaya", "2026-11", "net") === "48400.00");
  const brut = Number(satir("Mehmet Kaya", "2026-11", "brut"));
  ok("brüt > net, maliyet > brüt", brut > 48400 && Number(satir("Mehmet Kaya", "2026-11", "maliyet")) > brut, String(brut));
  ok("aylık ücretli Ahmet 30 gün", satir("Ahmet Yılmaz", "2026-11", "gun") === "30.00");
  await a.p.screenshot({ path: path.join(SHOTS, "bordro.png"), fullPage: true });

  console.log("3) Aralık: kümülatif matrah ve onay kilidi");
  await a.p.goto(B + "/ik/bordro?donem=2026-12");
  await isaretle(a.p);
  await a.p.click("button:has-text('Bordroyu hesapla')");
  await mesaj(a.p);
  const kNov = Number(satir("Mehmet Kaya", "2026-11", "kumulatifMatrah")), kDec = Number(satir("Mehmet Kaya", "2026-12", "kumulatifMatrah")), mDec = Number(satir("Mehmet Kaya", "2026-12", "gvMatrahi"));
  ok("Aralık kümülatifi = Kasım + Aralık matrahı", Math.abs(kNov + mDec - kDec) < 0.01, `${kNov} ${mDec} ${kDec}`);
  ok("10 gün: Mehmet net 22.000", satir("Mehmet Kaya", "2026-12", "net") === "22000.00");
  await a.p.reload();
  await isaretle(a.p);
  await a.p.click("button:has-text('Onayla')");
  ok("Aralık onaylandı", (await mesaj(a.p)).includes("onaylandı"));
  await a.p.reload();
  ok("onaylı bordroda hesapla düğmesi yok", (await a.p.locator("button:has-text('hesapla')").count()) === 0);
  await a.p.goto(B + "/ik/bordro?donem=2026-11");
  await isaretle(a.p);
  await a.p.click("button:has-text('Yeniden hesapla')");
  ok("sonraki ay onaylıyken önceki ay hesaplanamaz", (await mesaj(a.p)).includes("Sonraki bir ayın bordrosu onaylı"));
  await a.p.goto(B + "/ik/bordro?donem=2026-12");
  await isaretle(a.p);
  await a.p.click("button:has-text('Onayı kaldır')");
  ok("onay kaldırıldı", (await mesaj(a.p)).includes("Onay kaldırıldı"));

  console.log("4) Excel ve brüt mod");
  await a.p.reload();
  const [ind] = await Promise.all([a.p.waitForEvent("download"), a.p.click("[data-bordro-excel]")]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await ind.path());
  const ws = wb.worksheets[0];
  ok("Excel: başlık + 2 personel + toplam", ws.getRow(3).values.includes("Net ödenecek") && ws.rowCount === 6 && String(ws.getRow(6).getCell(15).value.formula).startsWith("SUM"), String(ws.rowCount));
  await a.p.click("summary:has-text('Parametreleri düzenle')");
  await a.p.locator("form:has(input[name=asgariBrut]) input[name=ucretlerNet]").uncheck();
  await isaretle(a.p);
  await a.p.locator("form:has(input[name=asgariBrut]) button[type=submit]").click();
  await mesaj(a.p);
  await a.p.goto(B + "/ik/bordro?donem=2026-12");
  await isaretle(a.p);
  await a.p.click("button:has-text('Yeniden hesapla')");
  await mesaj(a.p);
  ok("brüt modda Mehmet brüt = 22.000", satir("Mehmet Kaya", "2026-12", "brut") === "22000.00");

  console.log("5) Yetki ve mobil");
  await kullaniciEkle(a, "Şef Ali", "sef@firma.local", "Şantiye Şefi");
  await kullaniciEkle(a, "Muhasebe Elif", "mu@firma.local", "Muhasebe");
  const sef = await giris("sef@firma.local");
  await sef.p.goto(B + "/ik/bordro");
  ok("şantiye şefi bordroyu göremez", sef.p.url().includes("/yetkisiz"));
  ok("şantiye şefi Excel alamaz", (await sef.p.request.get(B + "/api/bordro/excel?donem=2026-11")).status() === 403);
  const mu = await giris("mu@firma.local");
  ok("muhasebe menüde Bordro görür", (await mu.p.locator("nav a:has-text('Bordro')").count()) > 0);
  await mu.p.goto(B + "/ik/bordro?donem=2026-11");
  ok("muhasebe bordroyu açar", (await mu.p.locator("[data-bordro-satiri]").count()) === 3);
  await a.p.setViewportSize({ width: 390, height: 844 });
  await a.p.goto(B + "/ik/bordro?donem=2026-11");
  ok("mobilde taşma yok", await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
