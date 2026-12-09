// Sözleşme → yeşil defter → hakediş uçtan uca (kümülatif yöntem, kesintiler, onay, maliyet, Excel, ikinci hakediş)
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz4a.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const icmal = async (p, ad) => {
  const satir = p.locator("dl div", { hasText: ad }).first();
  return tl(await satir.locator("dd").textContent());
};

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));

  console.log("0) Kullanıcılar, ekip, onay kuralları");
  for (const [ad, ep, rol] of [["Şef Ali", "sef@firma.local", "Şantiye Şefi"], ["PM Ayşe", "pm@firma.local", "Proje Müdürü"], ["GM Kemal", "gm@firma.local", "Genel Müdür / Firma Sahibi"]]) {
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
  const projeId = a.p.url().split("/").pop();
  for (const ad of ["Şef Ali", "PM Ayşe"]) {
    await a.p.selectOption("select[name=userId]", { label: ad });
    await a.p.click("button:has-text('Ekibe ekle')");
    await mesaj(a.p);
  }
  ok("proje sayfasında Sözleşme & Hakediş kısayolu", (await a.p.locator("a:has-text('Sözleşme & Hakediş')").count()) > 0);
  await a.p.goto(B + "/yonetim/onay-kurallari");
  const kur = await metin(a.p);
  ok("varsayılan sözleşme ve hakediş onay kuralları", kur.includes("Sözleşme onayı") && kur.includes("Hakediş onayı") && kur.includes("500.000,00"));
  await a.p.click("button[title='Çıkış yap']");
  await a.ctx.close();

  console.log("1) Demo taşeron sözleşmesi ve yeşil defter");
  const pm = await giris("pm@firma.local");
  await pm.p.goto(`${B}/projeler/${projeId}/sozlesmeler`);
  ok("listede SZ-2026-0001 onaylı", (await metin(pm.p)).includes("SZ-2026-0001") && (await metin(pm.p)).includes("Onaylandı"));
  await pm.p.click("text=SZ-2026-0001");
  await pm.p.waitForURL(/sozlesmeler\/[0-9a-f-]+$/);
  const sozUrl = pm.p.url(), sozId = sozUrl.split("/").pop();
  const s1 = await metin(pm.p);
  ok("detay: kalemler, yeşil defter (4 satır), avans", s1.includes("Sözleşme kalemleri") && (await pm.p.locator("text=Demo metraj").count()) === 4 && s1.includes("Sözleşme avansı"));
  const bedel = Number(sql(`select "sozlesmeBedeli" from sozlesmeler where id='${sozId}'`));
  const avans = Number(sql(`select sum(tutar) from avanslar where "sozlesmeId"='${sozId}'`));
  ok("avans %10", Math.abs(avans - Math.round(bedel * 0.1)) < 1, `${avans} / ${bedel}`);

  console.log("2) Şef yeşil deftere ölçülü metraj girer");
  const sef = await giris("sef@firma.local");
  await sef.p.goto(sozUrl);
  const ilkKalem = await sef.p.locator("select[name=sozlesmeKalemiId] option").nth(1).getAttribute("value");
  await sef.p.selectOption("select[name=sozlesmeKalemiId]", ilkKalem);
  await sef.p.fill("input[name=tarih]", gun(-1));
  await sef.p.fill("input[name=mahal]", "1. kat döşeme");
  await sef.p.fill("input[name=adet]", "2");
  await sef.p.fill("input[name=en]", "4,5");
  await sef.p.fill("input[name=boy]", "10");
  await sef.p.click("form:has(select[name=sozlesmeKalemiId]) button:has-text('Ekle')");
  ok("2 × 4,5 × 10 = 90 metraj", (await mesaj(sef.p)).includes("90"));
  ok("şef sözleşme şartlarını düzenleyemez (onaylı)", (await sef.p.locator("input[name=konu]").count()) === 0);

  console.log("3) Taşeron adam-gün puantajı ve kesintisi (ek iş)");
  await sef.p.goto(`${B}/projeler/${projeId}/taseron?tarih=${gun(-2)}`);
  await sef.p.locator("form:has(input[name=kisiSayisi]) select[name=taseronCariId]").selectOption({ label: "Usta Kaba İnşaat Taşeronluk" });
  await sef.p.fill("input[name=kisiSayisi]", "4");
  await sef.p.fill("input[name=adamGunFiyati]", "1500");
  await sef.p.click("form:has(input[name=kisiSayisi]) button:has-text('Ekle')");
  await mesaj(sef.p);
  const kesintiForm = sef.p.locator("form:has(select[name=tip])");
  if (await kesintiForm.count()) {
    await kesintiForm.locator("select[name=taseronCariId]").selectOption({ label: "Usta Kaba İnşaat Taşeronluk" });
    await kesintiForm.locator("select[name=tip]").selectOption("YEMEK");
    await kesintiForm.locator("input[name=aciklama]").fill("Öğle yemeği");
    await kesintiForm.locator("input[name=birimFiyat]").fill("800");
    await kesintiForm.locator("button[type=submit]").click();
    await mesaj(sef.p);
  }
  const puantaj = sql(`select count(*) from taseron_iscilik_puantajlari where "projeId"='${projeId}'`);
  ok("taşeron puantajı kaydedildi", puantaj === "1");

  console.log("4) PM 1. hakedişi hazırlar");
  await pm.p.goto(sozUrl);
  await pm.p.fill("input[name=donemBitis]", gun(0));
  await isaretle(pm.p);
  await pm.p.click("button:has-text('1. hakedişi hazırla')");
  await pm.p.waitForURL(/hakedis\/[0-9a-f-]+$/);
  const h1 = pm.p.url(), h1Id = h1.split("/").pop();
  const hm = await metin(pm.p);
  ok("icmal + kesintiler", hm.includes("Hakediş icmali") && hm.includes("Avans mahsubu") && hm.includes("Teminat kesintisi") && hm.includes("KDV tevkifatı"));
  ok("ek iş (adam-gün 6.000) ve taşeron kesintisi bağlandı", hm.includes("Ek iş") && hm.includes("6.000,00"));
  const buDonem = await icmal(pm.p, "Bu dönem iş tutarı");
  const kalemToplam = Number(sql(`select sum("buDonemTutar") from hakedis_kalemleri where "hakedisId"='${h1Id}'`));
  ok("bu dönem = kalemler + ek iş", Math.abs(buDonem - (kalemToplam + 6000)) < 0.02, `${buDonem} vs ${kalemToplam}+6000`);
  const kdv = await icmal(pm.p, "KDV (%20)");
  ok("KDV %20", Math.abs(kdv - buDonem * 0.2) < 0.02, `${kdv}`);
  const mahsup = Number(sql(`select tutar from hakedis_kesintileri where "hakedisId"='${h1Id}' and tip='AVANS_MAHSUBU'`));
  ok("avans mahsubu %10", Math.abs(mahsup - Math.min(buDonem * 0.1, avans)) < 0.02, `${mahsup}`);
  const tevk = Number(sql(`select tutar from hakedis_kesintileri where "hakedisId"='${h1Id}' and tip='KDV_TEVKIFATI'`));
  ok("KDV tevkifatı 4/10", Math.abs(tevk - kdv * 0.4) < 0.02, `${tevk}`);
  const net1 = await icmal(pm.p, "Ödenecek net tutar");

  await pm.p.selectOption("select[name=tip]", "CEZA");
  await pm.p.fill("form:has(select[name=tip]) input[name=aciklama]", "İSG ihlali");
  await pm.p.fill("form:has(select[name=tip]) input[name=tutar]", "1000");
  await pm.p.click("button:has-text('+ Kesinti')");
  await mesaj(pm.p);
  await pm.p.reload();
  ok("elle ceza kesintisi neti 1.000 azaltır", Math.abs((await icmal(pm.p, "Ödenecek net tutar")) - (net1 - 1000)) < 0.02);

  // Kümülatif miktarı elle düzelt (ilk kalem +10)
  const kumInput = pm.p.locator("input[name^=kum_]").first();
  const eskiKum = Number(await kumInput.inputValue());
  await kumInput.fill(String(eskiKum + 10).replace(".", ","));
  await pm.p.click("button:has-text('Kaydet ve yeniden hesapla')");
  await mesaj(pm.p);
  await pm.p.reload();
  ok("elle düzeltilen kalem işaretlendi", (await pm.p.locator("tr:has(input[name^=kum_]) span:has-text('elle')").count()) === 1);
  await pm.p.click("button:has-text('Yeşil defterden yeniden al')");
  await mesaj(pm.p);
  await pm.p.reload();
  ok("yeşil defterden yeniden alınca elle işareti kalkar", (await pm.p.locator("tr:has(input[name^=kum_]) span:has-text('elle')").count()) === 0);
  await pm.p.screenshot({ path: `${SHOTS}/hakedis-masaustu.png`, fullPage: true });

  console.log("5) Excel");
  const [dl] = await Promise.all([pm.p.waitForEvent("download"), pm.p.click("a:has-text('Excel')")]);
  const dosya = path.join(SHOTS, await dl.suggestedFilename());
  await dl.saveAs(dosya);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(dosya);
  ok("Excel: cetvel + icmal + yeşil defter", wb.worksheets.map((w) => w.name).join("|") === "Hakediş Cetveli|Hakediş İcmali|Yeşil Defter");
  ok("Excel cetvel formüllü", String(wb.getWorksheet("Hakediş Cetveli").getCell("J6").formula || "").includes("ROUND"));

  console.log("6) Onay: PM (≤ 500.000) → GM");
  await isaretle(pm.p);
  await pm.p.click("button:has-text('Onaya gönder')");
  ok("onaya gönderildi (Proje Müdürü)", (await mesaj(pm.p)).includes("onaya gönderildi"));
  await pm.p.reload();
  ok("onaydaki hakedişte düzenleme kapalı", (await pm.p.locator("input[name^=kum_]").count()) === 0);
  await pm.p.goto(B + "/onaylarim");
  ok("onaylarım: hakediş görünür ve bağlantı doğru", (await pm.p.locator(`a[href$='/hakedis/${h1Id}']`).count()) > 0);
  await pm.p.goto(h1);
  await isaretle(pm.p);
  await pm.p.click("button:has-text('Onayla')");
  const pmKarar = await mesaj(pm.p);
  const tutar = buDonem;
  if (tutar <= 500000) ok("PM limit içinde son onay", pmKarar.includes("onaylandı"), pmKarar);
  else {
    ok("PM onayı → sıradaki Genel Müdür", pmKarar.includes("Genel Müdür"), pmKarar);
    const gm = await giris("gm@firma.local");
    await gm.p.goto(h1);
    await isaretle(gm.p);
    await gm.p.click("button:has-text('Onayla')");
    ok("GM onayladı", (await mesaj(gm.p)).includes("onaylandı"));
    await gm.p.click("button[title='Çıkış yap']").catch(() => {});
    await gm.ctx.close();
  }
  const maliyet = Number(sql(`select coalesce(sum(tutar),0) from maliyet_hareketleri where "kaynakTipi"='HAKEDIS' and "kaynakId"='${h1Id}'`));
  ok("onaylanan hakediş maliyete yazıldı (yalnız kalem işi; puantaj zaten yazılı)", Math.abs(maliyet - kalemToplam) < 0.02, `${maliyet} vs ${kalemToplam}`);

  console.log("7) Kilitli dönem ve 2. hakediş");
  await sef.p.goto(sozUrl);
  await sef.p.selectOption("select[name=sozlesmeKalemiId]", ilkKalem);
  await sef.p.fill("input[name=tarih]", gun(-1));
  await sef.p.fill("input[name=miktar]", "5");
  await sef.p.click("form:has(select[name=sozlesmeKalemiId]) button:has-text('Ekle')");
  ok("onaylı dönemin içine metraj girilemez", (await mesaj(sef.p)).includes("kapsıyor"));
  await sef.p.fill("input[name=tarih]", gun(3));
  await sef.p.fill("input[name=miktar]", "25");
  await sef.p.click("form:has(select[name=sozlesmeKalemiId]) button:has-text('Ekle')");
  ok("sonraki döneme metraj girildi", (await mesaj(sef.p)).includes("25"));

  await pm.p.goto(sozUrl);
  await pm.p.fill("input[name=donemBitis]", gun(5));
  await pm.p.click("button:has-text('2. hakedişi hazırla')");
  await pm.p.waitForURL(/hakedis\/[0-9a-f-]+$/);
  const h2Id = pm.p.url().split("/").pop();
  const onceki = Number(sql(`select "oncekiIsTutari" from hakedisler where id='${h2Id}'`));
  const h1Kum = Number(sql(`select "kumulatifIsTutari" from hakedisler where id='${h1Id}'`));
  ok("2. hakedişin öncekisi = 1. hakedişin kümülatifi", Math.abs(onceki - h1Kum) < 0.02, `${onceki} vs ${h1Kum}`);
  const bf = Number(sql(`select "birimFiyat" from sozlesme_kalemleri where id='${ilkKalem}'`));
  const bd2 = Number(sql(`select "buDonemIsTutari" from hakedisler where id='${h2Id}'`));
  ok("2. hakediş bu dönem = 25 × birim fiyat", Math.abs(bd2 - 25 * bf) < 0.02, `${bd2} vs ${25 * bf}`);
  await pm.p.click("button[title='Sil']");
  await pm.p.waitForURL(sozUrl);
  ok("son taslak hakediş silinebilir; metrajlar serbest kalır", sql(`select count(*) from yesil_defter_kayitlari y join sozlesme_kalemleri k on k.id=y."sozlesmeKalemiId" where k."sozlesmeId"='${sozId}' and y."hakedisId" is null`) === "1");

  console.log("8) Ödendi");
  const gm = await giris("gm@firma.local");
  await gm.p.goto(h1);
  await isaretle(gm.p);
  await gm.p.click("button:has-text('Ödendi olarak işaretle')");
  ok("GM ödendi işaretledi", (await mesaj(gm.p)).includes("ödendi"));
  await gm.p.goto(sozUrl);
  ok("sözleşme özetinde ödenen net", (await metin(gm.p)).includes("Ödenen (net)"));

  console.log("9) Keşiften işveren sözleşmesi + GM onayı");
  await pm.p.goto(`${B}/projeler/${projeId}/sozlesmeler`);
  await pm.p.click("summary:has-text('Yeni sözleşme')");
  await pm.p.selectOption("select[name=tip]", "ISVEREN");
  await pm.p.selectOption("select[name=cariId]", { label: "Örnek Yapı Kooperatifi" });
  await pm.p.fill("input[name=konu]", "A Blok kaba inşaat");
  await pm.p.selectOption("select[name=kaynak]", "kesif");
  await pm.p.selectOption("select[name=fiyatKolonu]", "toplam");
  await pm.p.fill("input[name=teminatOrani]", "3");
  await pm.p.click("button:has-text('Sözleşmeyi oluştur')");
  await pm.p.waitForURL(/sozlesmeler\/[0-9a-f-]+$/);
  const isv = pm.p.url();
  const kalemSay = Number(sql(`select count(*) from sozlesme_kalemleri where "sozlesmeId"='${isv.split("/").pop()}'`));
  ok("keşiften 8 kalem kopyalandı", kalemSay === 8, String(kalemSay));
  ok("taslak: kalem eklenebilir", (await pm.p.locator("button:has-text('+ Kalem ekle')").count()) === 1);
  await isaretle(pm.p);
  await pm.p.click("button:has-text('Onaya gönder')");
  ok("sözleşme Genel Müdür onayına gitti", (await mesaj(pm.p)).includes("Genel Müdür"));
  await gm.p.goto(B + "/onaylarim");
  await isaretle(gm.p);
  await gm.p.locator("form:has(input[name=onayTalebiId])").last().locator("button:has-text('Onayla')").click();
  ok("GM sözleşmeyi onayladı", (await mesaj(gm.p)).includes("onaylandı"));
  ok("işveren sözleşmesi onaylı", sql(`select durum from sozlesmeler where id='${isv.split("/").pop()}'`) === "ONAYLANDI");

  await pm.p.goto(h1);
  await pm.p.setViewportSize({ width: 390, height: 844 });
  await pm.p.screenshot({ path: `${SHOTS}/hakedis-mobil.png`, fullPage: true });
  ok("mobilde yatay taşma yok", await pm.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await pm.p.goto(B + "/sozlesmeler");
  ok("genel sözleşme listesi", (await metin(pm.p)).includes("SZ-2026-0002"));

  await browser.close();
  console.log(`\n${gecen} geçti, ${kalan} kaldı`);
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
