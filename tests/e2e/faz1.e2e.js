const { chromium, devices } = require("playwright");
const fs = require("fs");
// Kullanım: BASE_URL=http://localhost:3100 node tests/e2e/faz1.e2e.js <lisans.lic> <ekran-goruntusu-klasoru>
// Boş (yeni migrate edilmiş + seed --demo) bir veritabanında çalıştırılmalıdır.
const B = process.env.BASE_URL || "http://localhost:3100";
const LIC = fs.readFileSync(process.argv[2], "utf8");
const SHOTS = process.argv[3];
let gecen = 0, kalan = 0;
const ok = (ad, kosul, detay = "") => { if (kosul) { gecen++; console.log("  ✔", ad); } else { kalan++; console.log("  ✘", ad, detay); } };

async function giris(browser, eposta, sifre = "Saha12345") {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(B + "/giris");
  await p.fill('input[name=eposta]', eposta);
  await p.fill('input[name=sifre]', sifre);
  await p.click('button[type=submit]');
  await p.waitForLoadState("networkidle");
  const hata = await p.locator('[role=status]').textContent().catch(() => null);
  return { ctx, p, girdi: !p.url().includes("/giris"), hata };
}
const t0 = new WeakMap();
const isaretle = async (p) => t0.set(p, await p.evaluate(() => Date.now()));
const mesaj = async (p) => {
  const bas = t0.get(p) ?? 0;
  try {
    const h = await p.waitForFunction((b) => {
      const el = [...document.querySelectorAll("[data-bildirim-zaman],[data-sonuc-zaman]")].filter((e) => Number(e.dataset.bildirimZaman || e.dataset.sonucZaman) > b).pop();
      return el ? el.textContent : null;
    }, bas, { timeout: 10000 });
    return (await h.jsonValue()) || "";
  } catch { return ""; } finally { await isaretle(p); }
};

(async () => {
  const browser = await chromium.launch();
  console.log("1) Lisans");
  const a = await giris(browser, "admin@firma.local", "Admin12345");
  await isaretle(a.p);
  await isaretle(a.p);
  ok("admin lisanssız giriş yapabilir", a.girdi, a.hata);
  ok("ana sayfada lisans uyarısı", await a.p.getByText("lisans dosyasını yükleyin").isVisible());
  await a.p.goto(B + "/yonetim/lisans");
  const [on, govde, imza] = LIC.trim().split(".");
  const j = JSON.parse(Buffer.from(govde, "base64url").toString()); j.maxKullanici = 50;
  await isaretle(a.p);
  await a.p.fill("textarea[name=icerik]", [on, Buffer.from(JSON.stringify(j)).toString("base64url"), imza].join("."));
  await a.p.click("text=Lisansı yükle");
  const sm1 = await mesaj(a.p);
  ok("değiştirilmiş lisans reddedilir", sm1.includes("imzası geçersiz"), sm1);
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  const lm = await mesaj(a.p);
  ok("geçerli lisans yüklenir", lm.includes("10 kullanıcı"), lm);
  await a.p.reload();
  ok("lisans ekranında 10 kullanıcı / 5 oturum", (await a.p.textContent("main")).includes("/ 10") && (await a.p.textContent("main")).includes("/ 5"));

  console.log("2) 10 kullanıcı sınırı");
  await a.p.goto(B + "/yonetim/kullanicilar");
  const roller = await a.p.$$eval('select[name=roleId] option', (o) => o.map((x) => [x.value, x.textContent]));
  const rol = (ad) => roller.find(([, t]) => t === ad)[0];
  for (let i = 1; i <= 9; i++) {
    await a.p.goto(B + "/yonetim/kullanicilar");
    await a.p.click("text=Yeni Kullanıcı");
    const f = a.p.locator("details[open] form").first();
    await f.locator("input[name=adSoyad]").fill(`Test Kullanıcı ${i}`);
    await f.locator("input[name=eposta]").fill(`k${i}@firma.local`);
    await f.locator("select[name=roleId]").selectOption(rol(i === 1 ? "Saha Mühendisi" : "Şantiye Şefi"));
    await f.locator("input[name=sifre]").fill("Saha12345");
    await f.locator("button[type=submit]").click();
    const m = await mesaj(a.p);
    ok(`kullanıcı ${i} eklenir`, m.includes("eklendi"), m);
  }
  await a.p.goto(B + "/yonetim/kullanicilar");
  ok("10/10 dolunca yeni kullanıcı formu kapanır", await a.p.getByText("kullanıcı sınırı (10) dolu").isVisible());
  ok("başlıkta 10 / 10", (await a.p.textContent("main")).includes("10 / 10 aktif"));

  console.log("3) 5 eş zamanlı oturum sınırı");
  const oturumlar = [a];
  for (let i = 1; i <= 4; i++) oturumlar.push(await giris(browser, `k${i}@firma.local`));
  ok("5 oturum açılır", oturumlar.every((o) => o.girdi), oturumlar.map((o) => o.hata).join("|"));
  const altinci = await giris(browser, "k5@firma.local");
  ok("6. oturum reddedilir", !altinci.girdi && (altinci.hata || "").includes("oturum sınırına (5)"), altinci.hata);
  await a.p.goto(B + "/yonetim/oturumlar");
  ok("oturum ekranında 5 / 5", (await a.p.textContent("main")).includes("5 / 5"));
  a.p.once("dialog", (d) => d.accept());
  await a.p.locator("button:has-text('Oturumu kapat')").first().click();
  await mesaj(a.p);
  const tekrar = await giris(browser, "k5@firma.local");
  ok("admin bir oturumu kapatınca 6. kişi girebilir", tekrar.girdi, tekrar.hata);
  await tekrar.p.click('button[aria-label="Çıkış yap"]').catch(async () => { await tekrar.p.locator('form button[title="Çıkış yap"]').first().click(); });
  await tekrar.p.waitForURL(/giris/);
  ok("çıkış yapınca oturum serbest kalır", (await giris(browser, "k6@firma.local")).girdi);

  console.log("4) Keşif, revizyon, karşılaştırma");
  await a.p.goto(B + "/projeler");
  await a.p.click("text=Demo Konut Projesi – A Blok");
  await a.p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const projeUrl = a.p.url();
  ok("proje sayfasında bütçe tablosu", (await a.p.textContent("main")).includes("Bütçe ve Gerçekleşen"));
  await a.p.goto(projeUrl + "/kesif");
  await a.p.click("text=Kaba İnşaat Keşfi");
  await a.p.waitForLoadState("networkidle");
  const metin = await a.p.textContent("main");
  ok("Rev-0 onaylı ve kilitli", metin.includes("Onaylandı") && metin.includes("onaylı ve kilitli"));
  ok("numaralı ağaç (2.3)", metin.includes("2.3"));
  await a.p.setViewportSize({ width: 1440, height: 1000 });
  await a.p.screenshot({ path: `${SHOTS}/kesif-masaustu.png`, fullPage: true });
  await a.p.fill("input[name=aciklama]", "Proje revizyonu");
  await a.p.click("text=Bu revizyondan yeni revizyon");
  await a.p.waitForURL(/rev=/);
  await a.p.waitForSelector("text=Taslak");
  ok("Rev-1 oluşur (taslak)", (await a.p.textContent("main")).includes("Rev-1 kalemleri"));
  // kalem düzenle: C30 beton miktarı 2350 → 2500
  const satir = a.p.locator("tr", { hasText: "C30/37 hazır beton" });
  await satir.locator('a[title="Düzenle"]').click();
  await a.p.waitForURL(/duzenle=/);
  await a.p.fill("input[name=miktar]", "2.500");
  await a.p.click("button:has-text('Kaydet')");
  const gm = await mesaj(a.p);
  ok("kalem güncellenir", gm.includes("Kalem kaydedildi"), gm);
  // yeni kalem: pozdan ekle
  await a.p.goto(a.p.url().replace(/&duzenle=[^&]+/, ""));
  await a.p.selectOption("select[name=parentId]", { label: "3 Duvar ve Sıva" });
  await a.p.fill("input[name=pozNo]", "15.180.1003");
  await a.p.fill("input[name=miktar]", "150,5");
  await a.p.click("button:has-text('Ekle')");
  const km = await mesaj(a.p);
  ok("pozdan kalem eklenir (TR ondalık 150,5)", km.includes("Kalem kaydedildi"), km);
  await a.p.reload();
  ok("eklenen kalem 3.4 olarak görünür", (await a.p.locator("tr", { hasText: "3.4" }).count()) > 0);
  await a.p.selectOption("select[name=karsilastir]", { label: "Rev-0" });
  await a.p.click("button:has-text('Karşılaştır')");
  await a.p.waitForURL(/karsilastir=/);
  const fark = await a.p.textContent("main");
  ok("karşılaştırmada Değişti + Yeni", fark.includes("Rev-0 → Rev-1") && fark.includes("Değişti") && fark.includes("Yeni"));
  ok("beton fark tutarı: 150 m³ × 2.350 = +352.500,00", fark.includes("+352.500,00"), fark.match(/\+[\d.,]+ ₺/g)?.join(" "));
  await a.p.screenshot({ path: `${SHOTS}/kesif-karsilastirma.png`, fullPage: true });
  a.p.once("dialog", (d) => d.accept());
  await a.p.click("button:has-text('Onayla ve bütçe yap')");
  const onayMesaji = await mesaj(a.p);
  ok("Rev-1 onay bildirimi (form kalksa da görünür)", onayMesaji.includes("Rev-1 onaylandı"), onayMesaji);
  await a.p.reload();
  ok("Rev-1 geçerli bütçe rozeti", await a.p.getByText("Geçerli bütçe", { exact: true }).first().isVisible());

  console.log("5) Poz Excel aktarımı");
  await a.p.goto(B + "/poz-kutuphanesi");
  await a.p.click("text=Firma Birim Fiyatları 2026");
  await a.p.waitForLoadState("networkidle");
  const [indir] = await Promise.all([a.p.waitForEvent("download"), (async () => { await a.p.click("text=Excel'den içe aktar"); await a.p.click("text=Şablonu indir"); })()]);
  const yol = await indir.path();
  await a.p.setInputFiles("input[name=dosya]", yol);
  await a.p.click("button:has-text('İçe aktar')");
  const im = await mesaj(a.p);
  ok("şablondan 3 poz aktarılır", im.includes("3 poz aktarıldı"), im);
  await a.p.goto(a.p.url() + "?q=15.150.1005");
  ok("aktarılan pozun birim fiyatı bileşenlerden 2.450,00", (await a.p.textContent("main")).includes("2.450,00"));

  console.log("6) Saha mühendisi fiyat göremez, yetkisiz alanlara giremez");
  await a.p.goto(projeUrl);
  await a.p.selectOption("select[name=userId]", { label: "Test Kullanıcı 1" });
  await a.p.click("button:has-text('Ekibe ekle')");
  await mesaj(a.p);
  const saha = oturumlar[1];
  await saha.p.goto(projeUrl + "/kesif");
  await saha.p.click("text=Kaba İnşaat Keşfi");
  await saha.p.waitForLoadState("networkidle");
  const sm = await saha.p.textContent("main");
  ok("saha mühendisi miktarları görür", sm.includes("C30/37"));
  ok("saha mühendisi fiyat/tutar görmez", !sm.includes("₺") && !sm.includes("Birim Fiyat"));
  ok("saha mühendisinde kalem ekleme formu yok", !(await saha.p.locator("text=Kalem ekle").count()));
  await saha.p.goto(B + "/yonetim/kullanicilar");
  ok("saha mühendisi kullanıcı yönetimine giremez", saha.p.url().includes("/yetkisiz"));
  const ziyaretci = oturumlar[2]; // şantiye şefi, projede üye değil
  await ziyaretci.p.goto(projeUrl);
  ok("üye olmayan şantiye şefi projeyi açamaz", ziyaretci.p.url().includes("/yetkisiz"));

  console.log("7) Mobil görünüm");
  const mob = await browser.newContext({ ...devices["iPhone 13"] });
  await mob.addCookies((await a.ctx.cookies()).map((c) => ({ ...c })));
  const mp = await mob.newPage();
  await mp.goto(projeUrl);
  await mp.screenshot({ path: `${SHOTS}/proje-mobil.png`, fullPage: true });
  // Mobil tarayıcı taşmada görünür alanı genişletir; gerçek ekran genişliğiyle karşılaştır
  const tasma = await mp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1);
  for (const yol of ["/", "/projeler", "/cariler", "/yonetim/kullanicilar", "/yonetim/oturumlar"]) {
    await mp.goto(B + yol);
    const t = await mp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1);
    ok(`mobil taşma yok: ${yol}`, !t);
  }
  await mp.goto(projeUrl);
  ok("mobilde yatay taşma yok", !tasma);
  await mp.click('button[aria-label="Menüyü aç"]');
  await mp.screenshot({ path: `${SHOTS}/menu-mobil.png` });
  await a.p.goto(projeUrl);
  await a.p.screenshot({ path: `${SHOTS}/proje-masaustu.png`, fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
