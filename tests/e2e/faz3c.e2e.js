// Satın alma uçtan uca: talep → çok adımlı onay → 3 teklif kıyas → sipariş onayı (tutar limiti) → kısmi/tam teslim → maliyet
// Kullanım: BASE_URL=http://localhost:3100 node tests/e2e/faz3c.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
const { chromium, devices } = require("playwright");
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
const asama = (p, ad) => p.getAttribute(`[data-asama="${ad}"]`, "data-durum");

let browser;
async function giris(eposta, sifre = "Sifre12345") {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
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

// Lisans en fazla 5 eş zamanlı oturuma izin verir: işi biten kullanıcı çıkış yapar
async function cikis(k) {
  await k.p.setViewportSize({ width: 1440, height: 1000 });
  await k.p.goto(B + "/");
  await k.p.click("button[title='Çıkış yap']");
  await k.p.waitForURL(/giris/);
  await k.ctx.close();
}

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));

  console.log("0) Kullanıcılar ve proje ekibi");
  const kullanicilar = [["Müh Burak", "muh@firma.local", "Saha Mühendisi"], ["Şef Ali", "sef@firma.local", "Şantiye Şefi"], ["PM Ayşe", "pm@firma.local", "Proje Müdürü"], ["GM Kemal", "gm@firma.local", "Genel Müdür / Firma Sahibi"], ["SA Can", "sa@firma.local", "Satın Alma Uzmanı"]];
  for (const [ad, ep, rol] of kullanicilar) {
    await a.p.goto(B + "/yonetim/kullanicilar");
    await a.p.click("text=Yeni Kullanıcı");
    const f = a.p.locator("details[open] form").first();
    await f.locator("input[name=adSoyad]").fill(ad);
    await f.locator("input[name=eposta]").fill(ep);
    await f.locator("select[name=roleId]").selectOption({ label: rol });
    await f.locator("input[name=sifre]").fill("Sifre12345");
    await f.locator("button[type=submit]").click();
    if (!(await mesaj(a.p)).includes("eklendi")) ok(`${ad} eklenemedi`, false);
  }
  await a.p.goto(B + "/projeler");
  await a.p.click("text=Demo Konut Projesi – A Blok");
  await a.p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const proje = a.p.url(), projeId = proje.split("/").pop();
  for (const ad of ["Müh Burak", "Şef Ali", "PM Ayşe", "SA Can"]) {
    await a.p.selectOption("select[name=userId]", { label: ad });
    await a.p.click("button:has-text('Ekibe ekle')");
    await mesaj(a.p);
  }
  await a.p.goto(B + "/yonetim/onay-kurallari");
  const kurallar = await metin(a.p);
  ok("varsayılan onay kuralları (talep: Şef → PM; sipariş: PM ≤ 250.000 → GM)", kurallar.includes("Satın alma talebi onayı") && kurallar.includes("Sipariş onayı") && kurallar.includes("250.000,00"));

  console.log("1) Saha mühendisi talep açar");
  const muh = await giris("muh@firma.local");
  await muh.p.goto(`${B}/satinalma/yeni?projeId=${projeId}`);
  const tanim = muh.p.locator("input[name=k_tanim]"), miktar = muh.p.locator("input[name=k_miktar]"), birim = muh.p.locator("select[name=k_birim]");
  await tanim.nth(0).fill("Ø12 nervürlü demir"); await miktar.nth(0).fill("12"); await birim.nth(0).selectOption("TON");
  await tanim.nth(1).fill("Çimento CEM I 42,5 (torba)"); await miktar.nth(1).fill("200"); await birim.nth(1).selectOption("ADET");
  await muh.p.fill("input[name=aciklama]", "B Blok 4. kat döşeme");
  await muh.p.click("button:has-text('Onaya gönder')");
  await muh.p.waitForURL(/satinalma\/[0-9a-f-]+$/);
  const talep = muh.p.url();
  ok("talep oluştu ve Şantiye Şefi onayında", (await asama(muh.p, "Onay")) === "aktif" && (await muh.p.textContent(`[data-asama="Onay"]`)).includes("Şantiye Şefi onayında"));
  ok("mühendis onaylayamaz", (await muh.p.locator("button:has-text('Onayla')").count()) === 0);
  await muh.p.setViewportSize({ width: 390, height: 844 });
  await muh.p.screenshot({ path: `${SHOTS}/talep-mobil.png`, fullPage: true });

  console.log("2) Talep onayı: Şef → PM");
  const sef = await giris("sef@firma.local");
  ok("şefin menüsünde 1 onay rozeti", (await sef.p.textContent("[data-menu-rozet='/onaylarim']").catch(() => "")) === "1");
  await sef.p.goto(B + "/onaylarim");
  await isaretle(sef.p);
  await sef.p.click("button:has-text('Onayla')");
  ok("şef onayladı → sıradaki Proje Müdürü", (await mesaj(sef.p)).includes("sıradaki onay: Proje Müdürü"));
  const pm = await giris("pm@firma.local");
  await pm.p.goto(talep);
  await pm.p.fill("textarea[name=aciklama]", "Uygun");
  await isaretle(pm.p);
  await pm.p.click("button:has-text('Onayla')");
  ok("PM onayladı → talep onaylandı", (await mesaj(pm.p)).includes("Talep onaylandı"));

  console.log("3) Satın alma: 3 teklif ve kıyas");
  const sa = await giris("sa@firma.local");
  const teklifGir = async (tedarikci, demir, cimento, vade, teslim) => {
    await sa.p.goto(talep);
    if (!(await sa.p.locator("select[name=tedarikciId]").isVisible())) await sa.p.click("summary:has-text('Tedarikçi teklifi gir')");
    await sa.p.selectOption("select[name=tedarikciId]", { label: tedarikci });
    const f = sa.p.locator("form:has(select[name=tedarikciId])");
    const fiyatlar = f.locator("input[name^=fiyat_]");
    if (demir) await fiyatlar.nth(0).fill(demir);
    if (cimento) await fiyatlar.nth(1).fill(cimento);
    await f.locator("input[name=vadeGun]").fill(vade);
    await f.locator("input[name=teslimGun]").fill(teslim);
    await isaretle(sa.p);
    await f.locator("button:has-text('Teklifi kaydet')").click();
    return mesaj(sa.p);
  };
  ok("teklif A (Çelik Demir)", (await teklifGir("Çelik Demir Ticaret A.Ş.", "28.500", "310", "30", "3")).includes("kaydedildi"));
  ok("teklif B (Akdeniz)", (await teklifGir("Akdeniz Hazır Beton Ltd.", "28.200", "335", "60", "5")).includes("kaydedildi"));
  ok("teklif C (yalnız demir)", (await teklifGir("Usta Kaba İnşaat Taşeronluk", "27.900", "", "0", "1")).includes("1 kalem fiyatsız"));
  await sa.p.reload();
  let m = await metin(sa.p);
  ok("★ en ucuz tam teklif: Çelik Demir (404.000,00)", m.includes("★ Çelik Demir Ticaret A.Ş.") && m.includes("404.000,00"));
  ok("kalem bazında en ucuz hücreler: demir C, çimento A", (await sa.p.locator("[data-en-ucuz]").count()) === 2);
  ok("eksik teklif işaretli ve tasarruf ipucu (7.200,00)", m.includes("1 kalem eksik") && m.includes("7.200,00"));
  ok("aşamalar: Teklifler tamam, Kıyas aktif", (await asama(sa.p, "Teklifler")) === "tamam" && (await asama(sa.p, "Kıyas / Seçim")) === "aktif");
  await sa.p.screenshot({ path: `${SHOTS}/kiyas.png`, fullPage: true });
  const secB = sa.p.locator("form:has(input[name=gerekce])").nth(0);
  await isaretle(sa.p);
  await secB.locator("button:has-text('Bu teklifi seç')").click();
  ok("en ucuz olmayan seçimde gerekçe zorunlu", (await mesaj(sa.p)).includes("gerekçesini yazın"));
  await sa.p.reload();
  const formA = sa.p.locator("td form:not(:has(input[name=gerekce]))").first();
  await isaretle(sa.p);
  await formA.locator("button:has-text('Bu teklifi seç')").click();
  ok("A seçildi → sipariş Proje Müdürü onayında", (await mesaj(sa.p)).includes("Proje Müdürü onayına"));

  console.log("4) Sipariş onayı: 404.000 > 250.000 → PM ve GM");
  await cikis(muh); // 6. kişi (GM) için yer aç
  await pm.p.goto(B + "/onaylarim");
  await isaretle(pm.p);
  await pm.p.click("button:has-text('Onayla')");
  ok("PM onayladı → limit aşıldığı için Genel Müdür", (await mesaj(pm.p)).includes("sıradaki onay: Genel Müdür"));
  const gm = await giris("gm@firma.local");
  await gm.p.goto(B + "/onaylarim");
  ok("GM (proje üyesi değil) onay listesinde görür", (await metin(gm.p)).includes("Çelik Demir Ticaret A.Ş."));
  await isaretle(gm.p);
  await gm.p.click("button:has-text('Onayla')");
  ok("GM onayladı → sipariş onaylandı", (await mesaj(gm.p)).includes("onaylandı"));
  await cikis(gm);

  console.log("5) Teslim: kısmi ve tam");
  await sef.p.goto(talep);
  const teslim = sef.p.locator("input[name^=teslim_]");
  await teslim.nth(0).fill("7");
  await teslim.nth(1).fill("200");
  await sef.p.fill("input[name=irsaliyeNo]", "IRS-501");
  await isaretle(sef.p);
  await sef.p.click("button:has-text('Teslim al')");
  ok("kısmi teslim", (await mesaj(sef.p)).includes("Kısmi teslim"));
  await sef.p.reload();
  ok("Teslim aşaması aktif (%)", (await asama(sef.p, "Teslim")) === "aktif" && (await sef.p.textContent(`[data-asama="Teslim"]`)).includes("teslim"));
  await sef.p.fill("input[name^=teslim_]", "6");
  await sef.p.fill("input[name=irsaliyeNo]", "IRS-502");
  await isaretle(sef.p);
  await sef.p.click("button:has-text('Teslim al')");
  ok("kalandan fazla teslim reddedilir", (await mesaj(sef.p)).includes("kalan sipariş miktarı"));
  await sef.p.fill("input[name^=teslim_]", "5");
  await sef.p.click("button:has-text('Teslim al')");
  ok("tam teslim → tamamlandı", (await mesaj(sef.p)).includes("tamamlandı"));
  await sef.p.reload();
  ok("tüm aşamalar tamam", (await sef.p.locator("[data-durum=tamam]").count()) === 6);
  await sef.p.screenshot({ path: `${SHOTS}/tamamlandi.png`, fullPage: true });
  await a.p.goto(proje);
  ok("maliyet: Malzeme gerçekleşen 404.000,00", (await metin(a.p)).includes("404.000,00"));

  console.log("6) Küçük sipariş limitte biter, ret senaryosu");
  let muh2 = await giris("muh@firma.local");
  Object.assign(muh, muh2);
  await muh.p.goto(`${B}/satinalma/yeni?projeId=${projeId}`);
  await muh.p.locator("input[name=k_tanim]").nth(0).fill("Dere kumu");
  await muh.p.locator("input[name=k_miktar]").nth(0).fill("10");
  await muh.p.locator("select[name=k_birim]").nth(0).selectOption("M3");
  await muh.p.click("button:has-text('Onaya gönder')");
  await muh.p.waitForURL(/satinalma\/[0-9a-f-]+$/);
  const talep2 = muh.p.url();
  for (const kisi of [sef, pm]) { await kisi.p.goto(talep2); await isaretle(kisi.p); await kisi.p.click("button:has-text('Onayla')"); await mesaj(kisi.p); }
  await sa.p.goto(talep2);
  await sa.p.selectOption("select[name=tedarikciId]", { label: "Akdeniz Hazır Beton Ltd." });
  await sa.p.fill("input[name^=fiyat_]", "750");
  await isaretle(sa.p);
  await sa.p.click("button:has-text('Teklifi kaydet')");
  await mesaj(sa.p);
  await sa.p.reload();
  await isaretle(sa.p);
  await sa.p.click("button:has-text('Bu teklifi seç')");
  await mesaj(sa.p);
  await pm.p.goto(talep2);
  await isaretle(pm.p);
  await pm.p.click("button:has-text('Onayla')");
  ok("7.500 ₺ sipariş PM onayıyla biter (GM'ye gitmez)", (await mesaj(pm.p)).includes("onaylandı"));
  await cikis(sa);
  const gm2 = await giris("gm@firma.local");
  await gm2.p.goto(B + "/onaylarim");
  ok("GM'nin onay listesi boş", (await metin(gm2.p)).includes("Onayınızı bekleyen bir şey yok"));
  await cikis(gm2);

  await muh.p.goto(`${B}/satinalma/yeni?projeId=${projeId}`);
  await muh.p.locator("input[name=k_tanim]").nth(0).fill("Lazer metre");
  await muh.p.locator("input[name=k_miktar]").nth(0).fill("1");
  await muh.p.click("button:has-text('Onaya gönder')");
  await muh.p.waitForURL(/satinalma\/[0-9a-f-]+$/);
  const talep3 = muh.p.url();
  await sef.p.goto(talep3);
  await isaretle(sef.p);
  await sef.p.click("button:has-text('Reddet')");
  ok("ret nedeni zorunlu", (await mesaj(sef.p)).includes("Ret nedenini"));
  await sef.p.fill("textarea[name=aciklama]", "Depoda var");
  await sef.p.click("button:has-text('Reddet')");
  await mesaj(sef.p);
  await sef.p.reload();
  ok("reddedilen talepte Onay kutusu kırmızı ve gerekçe görünür", (await asama(sef.p, "Onay")) === "red" && (await metin(sef.p)).includes("Depoda var"));

  console.log("7) Liste sayaçları ve mobil");
  await a.p.goto(B + "/satinalma");
  const sayac = async (k) => Number(await a.p.textContent(`[data-sayac=${k}] .rakam`));
  ok("sayaçlar: tamamlanan 1, teslim bekleyen 1, red 1", (await sayac("biten")) === 1 && (await sayac("teslim")) === 1 && (await sayac("red")) === 1, [await sayac("biten"), await sayac("teslim"), await sayac("red")]);
  await a.p.screenshot({ path: `${SHOTS}/liste.png`, fullPage: true });
  const mob = await browser.newContext({ ...devices["iPhone 13"] });
  await mob.addCookies(await a.ctx.cookies());
  const mp = await mob.newPage();
  for (const yol of ["/satinalma", talep.replace(B, ""), "/onaylarim", "/yonetim/onay-kurallari"]) {
    await mp.goto(B + yol);
    ok(`mobil taşma yok: ${yol.replace(/[0-9a-f-]{36}/, ":id")}`, !(await mp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1)));
  }
  await mp.goto(talep);
  await mp.screenshot({ path: `${SHOTS}/detay-mobil.png`, fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
