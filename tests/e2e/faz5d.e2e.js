// Satış: kat planı, toplu bölüm, satış + ödeme planı, tahsilat (finans kaydı), fazla/ileri tarih engeli, gecikme + alacaklar + bildirim, rezervasyon → satış, plan yenileme, iptal, yetki, mobil
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5d.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const bolumId = (kod) => sql(`select id from bagimsiz_bolumler where kod='${kod}' and "projeId"=(select id from projeler where kod='DEMO-01')`);
const plan = (satis) => sql(`select string_agg(tur||':'||tutar, ',' order by "siraNo") from satis_taksitleri where "satisId"='${satis}'`);
const satisFormu = async (p, alanlar) => {
  const f = p.locator("form:has(input[name=satisFiyati])");
  for (const [k, v] of Object.entries(alanlar)) {
    const el = f.locator(`[name=${k}]`);
    if ((await el.evaluate((e) => e.tagName)) === "SELECT") await el.selectOption(v); else await el.fill(v);
  }
  await isaretle(p);
  await f.locator("button[type=submit]").click();
};

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  const proje = sql("select id from projeler where kod='DEMO-01'");

  console.log("1) Demo kat planı");
  ok("menüde Satış", (await a.p.locator("nav a:has-text('Satış')").count()) > 0);
  await a.p.goto(B + `/satis?proje=${proje}`);
  ok("26 bölüm kutusu", (await a.p.locator("[data-bolum]").count()) === 26, String(await a.p.locator("[data-bolum]").count()));
  ok("satılan 1", (await a.p.locator("[data-satilan]").getAttribute("data-satilan")) === "1");
  const durum = async (kod) => a.p.locator(`[data-bolum='${kod}']`).getAttribute("data-durum");
  ok("A-5 satıldı, A-11 rezerve, A-24 arsa sahibi", (await durum("A-5")) === "SATILDI" && (await durum("A-11")) === "REZERVE" && (await durum("A-24")) === "ARSA_SAHIBI", `${await durum("A-5")} ${await durum("A-11")} ${await durum("A-24")}`);
  await a.p.screenshot({ path: path.join(SHOTS, "satis-kat-plani.png"), fullPage: true });

  console.log("2) Toplu bölüm oluşturma");
  await a.p.click("summary:has-text('Bölümleri oluştur')");
  const tf = a.p.locator("details[open] form:has(input[name=katBas])");
  await tf.locator("input[name=blok]").fill("B");
  await tf.locator("input[name=katBas]").fill("1");
  await tf.locator("input[name=katBit]").fill("2");
  await tf.locator("input[name=katBasina]").fill("2");
  await tf.locator("input[name=brutM2]").fill("100");
  await tf.locator("input[name=listeFiyati]").fill("5.000.000");
  await tf.locator("input[name=katArtis]").fill("2");
  await isaretle(a.p);
  await tf.locator("button[type=submit]").click();
  ok("4 bölüm oluşturuldu", (await mesaj(a.p)).includes("4"));
  ok("B-3 (2. kat) fiyatı %2 fazla", sql(`select "listeFiyati" from bagimsiz_bolumler where kod='B-3'`) === "5100000.00", sql(`select "listeFiyati" from bagimsiz_bolumler where kod='B-3'`));
  await isaretle(a.p);
  await tf.locator("button[type=submit]").click();
  ok("aynı kodlar ikinci kez oluşmaz", sql(`select count(*) from bagimsiz_bolumler where kod like 'B-%'`) === "4");

  console.log("3) Satış ve ödeme planı");
  await a.p.goto(B + `/satis/bolum/${bolumId("A-7")}`);
  await satisFormu(a.p, { satisFiyati: "6.000.000", kdvOrani: "1", yeniUnvan: "Hasan Demir", yeniTelefon: "0533 111 22 33", yeniTckn: "12345678901", pesinat: "1.060.000", pesinatTarihi: gun(0), taksitSayisi: "10", ilkVade: gun(30), araTutar: "1.000.000", araTarih: gun(150) });
  await a.p.waitForURL(/\/satis\/[0-9a-f-]{36}$/, { timeout: 20000 }).catch(() => {});
  const s1 = a.p.url().split("/").pop();
  ok("satış sayfasına yönlendi", /^[0-9a-f-]{36}$/.test(s1), a.p.url());
  ok("toplam KDV dahil 6.060.000", sql(`select "toplamTutar" from bolum_satislari where id='${s1}'`) === "6060000.00");
  ok("plan: peşinat + 10 taksit + ara ödeme = 12 satır", sql(`select count(*) from satis_taksitleri where "satisId"='${s1}'`) === "12");
  ok("plan toplamı = satış tutarı", sql(`select sum(tutar) from satis_taksitleri where "satisId"='${s1}'`) === "6060000.00");
  ok("taksit 400.000", plan(s1).includes("TAKSIT:400000.00"), plan(s1));
  ok("yeni alıcı müşteri carisi oldu", sql(`select tipler::text from cariler where unvan='Hasan Demir'`).includes("MUSTERI"));
  await a.p.goto(B + `/satis/bolum/${bolumId("A-7")}`);
  ok("satılmış bölümde form yok, uyarı var", (await a.p.locator("input[name=satisFiyati]").count()) === 0 && (await metin(a.p)).includes("Hasan Demir adına"));

  console.log("4) Tahsilat");
  await a.p.goto(B + `/satis/${s1}`);
  const tah = a.p.locator("form:has(input[name=tutar])");
  await tah.locator("input[name=tutar]").fill("1.200.000");
  await isaretle(a.p);
  await tah.locator("button[type=submit]").click();
  ok("tahsilat kaydedildi", (await mesaj(a.p)).includes("tahsilat kaydedildi"));
  await a.p.reload();
  ok("peşinat ödendi, 1. taksit kısmi", (await a.p.locator("[data-taksit=ODENDI]").count()) === 1 && (await a.p.locator("[data-taksit=KISMI]").count()) === 1);
  ok("kalan 4.860.000", tl(await a.p.locator("[data-kalan]").textContent()) === 4860000);
  ok("finans hareketi TAHSILAT + cari", sql(`select count(*) from finans_hareketleri where tip='TAHSILAT' and tutar=1200000 and "cariId"=(select id from cariler where unvan='Hasan Demir')`) === "1");
  await tah.locator("input[name=tutar]").fill("9.000.000");
  await tah.locator("button[type=submit]").click();
  ok("kalan alacaktan fazlası engellendi", (await mesaj(a.p)).includes("Kalan alacak"));
  await tah.locator("input[name=tarih]").evaluate((e, v) => { e.removeAttribute("max"); e.value = v; }, gun(3));
  await tah.locator("input[name=tutar]").fill("1.000");
  await tah.locator("button[type=submit]").click();
  ok("ileri tarihli tahsilat engellendi", (await mesaj(a.p)).includes("İleri tarihli"));
  await a.p.screenshot({ path: path.join(SHOTS, "satis-detay.png"), fullPage: true });

  console.log("5) Gecikme, alacaklar, bildirim");
  await a.p.goto(B + `/satis/bolum/${bolumId("A-8")}`);
  await satisFormu(a.p, { tarih: gun(-90), satisFiyati: "4.000.000", kdvOrani: "1", yeniUnvan: "Gecikmeli Alıcı", pesinat: "400.000", pesinatTarihi: gun(-90), taksitSayisi: "6", ilkVade: gun(-60) });
  await a.p.waitForURL(/\/satis\/[0-9a-f-]{36}$/, { timeout: 20000 }).catch(() => {});
  const s2 = a.p.url().split("/").pop();
  ok("geciken taksitler kırmızı (peşinat + 2 taksit)", (await a.p.locator("[data-taksit=GECIKTI]").count()) === 3, String(await a.p.locator("[data-taksit=GECIKTI]").count()));
  await a.p.goto(B + `/satis/alacaklar?proje=${proje}`);
  ok("alacaklarda vadesi geçmiş 3 satır", (await a.p.locator("[data-alacak=GECIKTI]").count()) === 3);
  ok("geciken toplam > 0", tl(await a.p.locator("[data-toplam-geciken]").textContent()) > 0);
  await a.p.screenshot({ path: path.join(SHOTS, "satis-alacaklar.png"), fullPage: true });
  await a.p.goto(B + "/bildirimler");
  ok("gecikmiş ödeme bildirimi", (await metin(a.p)).includes("A-8 gecikmiş ödeme"));
  await a.p.goto(B + `/satis?proje=${proje}`);
  ok("kat planında geciken alacak", Number(await a.p.locator("[data-geciken]").getAttribute("data-geciken")) > 0);

  console.log("6) Plan yenileme tahsilatı korur");
  await a.p.goto(B + `/satis/${s1}`);
  await a.p.click("summary:has-text('Planı yeniden oluştur')");
  const pf = a.p.locator("details[open] form:has(input[name=taksitSayisi])");
  await pf.locator("input[name=pesinat]").fill("1.060.000");
  await pf.locator("input[name=taksitSayisi]").fill("20");
  await isaretle(a.p);
  await pf.locator("button[type=submit]").click();
  ok("plan yenilendi", (await mesaj(a.p)).includes("Ödeme planı yenilendi"));
  ok("21 satır, toplam korunur", sql(`select count(*)||'/'||sum(tutar) from satis_taksitleri where "satisId"='${s1}'`) === "21/6060000.00");
  await a.p.reload();
  ok("tahsilat yeni plana dağıtıldı", tl(await a.p.locator("[data-tahsil]").textContent()) === 1200000 && (await a.p.locator("[data-taksit=ODENDI]").count()) === 1);

  console.log("7) Rezervasyon → satış");
  const rez = sql(`select s.id from bolum_satislari s join bagimsiz_bolumler b on b.id=s."bolumId" where b.kod='A-11'`);
  await a.p.goto(B + `/satis/${rez}`);
  await isaretle(a.p);
  await a.p.click("button:has-text('Satışa çevir')");
  ok("satışa çevrildi", (await mesaj(a.p)).includes("satışa çevrildi"));
  ok("A-11 satıldı", sql(`select durum from bagimsiz_bolumler where kod='A-11'`) === "SATILDI");

  console.log("8) İptal ve tahsilat silme");
  await a.p.goto(B + `/satis/${s1}`);
  await a.p.locator("form:has(input[name=neden]) input[name=neden]").fill("Alıcı vazgeçti");
  await isaretle(a.p);
  await a.p.locator("form:has(input[name=neden]) button[type=submit]").click();
  const im = await mesaj(a.p);
  ok("iptal + iade hatırlatması", im.includes("iptal edildi") && im.includes("Finans"), im);
  ok("A-7 yeniden satışta", sql(`select durum from bagimsiz_bolumler where kod='A-7'`) === "SATISTA");
  await a.p.reload();
  ok("iptal edilen satışa tahsilat formu yok", (await a.p.locator("input[name=tutar]").count()) === 0);
  await a.p.goto(B + `/satis/${s2}`);
  const tah2 = a.p.locator("form:has(input[name=tutar])");
  await tah2.locator("input[name=tutar]").fill("400.000");
  await isaretle(a.p);
  await tah2.locator("button[type=submit]").click();
  await mesaj(a.p);
  await a.p.reload();
  const fh = sql(`select count(*) from finans_hareketleri where "cariId"=(select id from cariler where unvan='Gecikmeli Alıcı')`);
  await a.p.locator("tr[data-tahsilat] button[aria-label=Sil]").first().click();
  await mesaj(a.p);
  ok("tahsilat silinince finans kaydı da silinir", fh === "1" && sql(`select count(*) from finans_hareketleri where "cariId"=(select id from cariler where unvan='Gecikmeli Alıcı')`) === "0", fh);

  console.log("9) Yetki ve mobil");
  await kullaniciEkle(a, "Şef Ali", "sef@firma.local", "Şantiye Şefi");
  const sef = await giris("sef@firma.local");
  ok("şantiye şefi Satış menüsünü görmez", (await sef.p.locator("nav a:has-text('Satış')").count()) === 0);
  await sef.p.goto(B + "/satis");
  ok("şantiye şefi satış sayfasına giremez", sef.p.url().includes("/yetkisiz"));
  await a.p.setViewportSize({ width: 390, height: 844 });
  for (const u of [`/satis?proje=${proje}`, `/satis/${s2}`, `/satis/alacaklar`]) {
    await a.p.goto(B + u);
    ok(`mobilde taşma yok ${u.split("?")[0]}`, await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }
  await a.p.goto(B + `/satis?proje=${proje}`);
  await a.p.screenshot({ path: path.join(SHOTS, "satis-mobil.png"), fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
