// Paket 3A-2 uçtan uca: beton, demir, bims girişleri, imalat ve ilerleme fişi, maliyet defteri, ÇEVRİMDIŞI çalışma
// Kullanım: BASE_URL=http://localhost:3100 node tests/e2e/faz3b.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const bugun = new Date().toISOString().slice(0, 10);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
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
  await p.goto(B + "/projeler");
  await p.click("text=Demo Konut Projesi – A Blok");
  await p.waitForURL(/projeler\/[0-9a-f-]+$/);
  const proje = p.url();

  console.log("1) Beton: art arda mikser");
  await p.goto(`${proje}/beton`);
  await p.fill("input[name=irsaliyeNo]", "B-1001");
  await p.fill("input[name=plaka]", "34 abc 1");
  await p.fill("input[name=miktarM3]", "9,5");
  await p.fill("input[name=dokumMahalli]", "B Blok 3. kat döşeme");
  await p.selectOption("select[name=tedarikciId]", { label: "Akdeniz Hazır Beton Ltd." });
  await p.fill("input[name=birimFiyat]", "2.450");
  await isaretle(p);
  await p.click("button:has-text('Kaydet')");
  ok("1. mikser", (await mesaj(p)).includes("Mikser kaydedildi"));
  await p.waitForFunction(() => document.querySelector("input[name=irsaliyeNo]").value === "", null, { timeout: 5000 }).catch(() => {});
  ok("sonraki mikser için irsaliye/m³ temizlendi, mahal ve fiyat korundu", (await p.inputValue("input[name=irsaliyeNo]")) === "" && (await p.inputValue("input[name=dokumMahalli]")) === "B Blok 3. kat döşeme" && (await p.inputValue("input[name=birimFiyat]")) === "2.450");
  await p.fill("input[name=irsaliyeNo]", "B-1002");
  await p.fill("input[name=miktarM3]", "9,5");
  await p.click("button:has-text('Kaydet')");
  ok("2. mikser", (await mesaj(p)).includes("B-1002"));
  await p.reload();
  let m = await metin(p);
  ok("özet: 2 mikser · 19 m³", m.includes("B Blok 3. kat döşeme · C30: 2 mikser · 19 m³"));
  ok("maliyet 2 × 9,5 × 2.450 = 46.550,00 ₺, plaka büyük harf", m.includes("46.550,00") && m.includes("34 ABC 1"));

  console.log("2) Demir: çap bazında");
  await p.goto(`${proje}/demir`);
  await p.fill("input[name=irsaliyeNo]", "D-55");
  await p.fill("input[name=tonFiyati]", "28.500");
  await p.fill("input[name=kg_8]", "1250");
  await p.fill("input[name=kg_12]", "3480,5");
  await p.fill("input[name=kg_20]", "2100");
  await isaretle(p);
  await p.click("button:has-text('Kaydet')");
  ok("demir irsaliyesi", (await mesaj(p)).includes("Demir girişi kaydedildi"));
  await p.reload();
  m = await metin(p);
  ok("6,8305 t × 28.500 = 194.669,25 ₺", m.includes("194.669,25"));
  ok("çap dağılımı görünür (Ø12: 3.480,5 kg)", m.includes("Ø12: 3.480,5 kg"));

  console.log("3) Bims: paletten adet");
  await p.goto(`${proje}/duvar`);
  await p.selectOption("select[name=malzemeId]", { label: "Bims blok 19'luk (palet 120 ad.)" });
  await p.fill("input[name=paletAdedi]", "12");
  await p.fill("input[name=birimFiyat]", "18,5");
  await isaretle(p);
  await p.click("button:has-text('Kaydet')");
  ok("12 palet × 120 = 1.440 adet", (await mesaj(p)).includes("1.440 adet"));
  await p.reload();
  m = await metin(p);
  ok("tutar 26.640,00 ₺ ve ≈ 144 m² duvar", m.includes("26.640,00") && m.includes("144 m² duvar"));

  console.log("4) İmalat ve ilerleme fişi");
  await p.goto(`${proje}/imalat`);
  const kalemSec = async () => p.selectOption("select[name=kesifKalemiId]", { label: await p.evaluate(() => [...document.querySelectorAll("select[name=kesifKalemiId] option")].find((o) => o.textContent.includes("19'luk bims")).textContent) });
  await kalemSec();
  await p.fill("input[name=mahal]", "A Blok 2. kat");
  await p.fill("input[name=olcuAdet]", "2");
  await p.fill("input[name=olcuEn]", "4,5");
  await p.fill("input[name=olcuYukseklik]", "2,8");
  await isaretle(p);
  await p.click("form:has(input[name=olcuEn]) button:has-text('Kaydet')");
  ok("ölçüden miktar: 2 × 4,5 × 2,8 = 25,2", (await mesaj(p)).includes("25,2"));
  // Kayıttan sonra form temizlenir; ikinci kaydı temizlik bittikten sonra yaz
  await p.waitForFunction(() => document.querySelector("input[name=olcuEn]")?.value === "");
  await p.waitForTimeout(500);
  await kalemSec();
  await p.fill("input[name=miktar]", "150");
  await p.click("form:has(input[name=olcuEn]) button:has-text('Kaydet')");
  await mesaj(p);
  await p.reload();
  ok("kalem ilerlemesi 175,2 / 3.600 = %4,87", (await metin(p)).includes("%4,87"));
  await p.click("summary:has-text('Fiş oluştur')");
  await p.click("button:has-text('Oluştur')");
  ok("ilerleme fişi 1 (2 kayıt)", (await mesaj(p)).includes("İlerleme fişi 1 oluşturuldu (2 imalat kaydı)"));
  await p.reload();
  await p.click("button[aria-label='Fiş 1 onayla']");
  ok("fiş onaylandı", (await mesaj(p)).includes("onaylandı"));
  await p.reload();
  ok("onaylı fişteki kayıtlar silinemez", (await p.locator("table button[aria-label=Sil]").count()) === 0);

  console.log("5) Maliyet defteri → bütçe");
  await p.goto(proje);
  ok("Malzeme gerçekleşen 46.550 + 194.669,25 + 26.640 = 267.859,25", (await metin(p)).includes("267.859,25"));

  console.log("6) Çevrimdışı çalışma");
  ok("manifest ve sw.js oturumsuz erişilebilir", (await (await browser.newContext()).request.get(B + "/manifest.webmanifest")).status() === 200);
  await p.goto(`${proje}/beton`);
  await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true), null, { timeout: 15000 });
  await p.reload(); // servis çalışanı artık sayfayı kontrol ediyor → sayfa önbelleğe girer
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  await p.goto(`${proje}/puantaj`);
  await p.goto(`${proje}/beton`);
  ok("servis çalışanı aktif", await p.evaluate(() => !!navigator.serviceWorker.controller));

  await ctx.setOffline(true);
  await p.reload();
  ok("internet yokken beton sayfası açılıyor", (await metin(p)).includes("Beton Girişi") && (await metin(p)).includes("B-1002"));
  await p.waitForSelector("[data-cevrimdisi-durum]");
  ok("çevrimdışı bandı görünüyor", (await p.textContent("[data-cevrimdisi-durum]")).includes("Çevrimdışı"));
  await p.fill("input[name=irsaliyeNo]", "B-2001");
  await p.fill("input[name=miktarM3]", "8");
  await isaretle(p);
  await p.click("button:has-text('Kaydet')");
  ok("kayıt telefonda saklandı", (await mesaj(p)).includes("telefonda saklandı"));
  await p.goto(`${proje}/puantaj`);
  ok("internet yokken puantaj sayfası açılıyor", (await metin(p)).includes("Günlük Puantaj"));
  await p.click("button:has-text('Boşlara “Çalıştı”')");
  await isaretle(p);
  await p.click("button:has-text('Puantajı kaydet')");
  await mesaj(p);
  await p.waitForSelector("[data-bekleyen='2']", { timeout: 10000 }).catch(() => {});
  ok("2 kayıt gönderilmeyi bekliyor", (await p.locator("[data-bekleyen='2']").count()) === 1);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: `${SHOTS}/cevrimdisi-mobil.png` });
  await p.setViewportSize({ width: 1440, height: 1000 });

  await ctx.setOffline(false);
  await p.waitForFunction(() => !document.querySelector("[data-bekleyen]"), null, { timeout: 30000 }).catch(() => {});
  ok("internet gelince kuyruk boşaldı", (await p.locator("[data-bekleyen]").count()) === 0);
  await p.goto(`${proje}/beton`);
  m = await metin(p);
  ok("çevrimdışı mikser sunucuda (3 mikser)", m.includes("B-2001") && m.includes("3 mikser"));
  await p.goto(`${proje}/puantaj`);
  ok("çevrimdışı puantaj sunucuda (9 demo personeli çalıştı)", (await metin(p)).includes("Çalışan9 kişi"));

  console.log("7) Senkronizasyon güvenliği");
  const id = await p.evaluate(() => crypto.randomUUID());
  const cihaz = await p.evaluate(() => localStorage.getItem("erp-cihaz"));
  const govde = (irs, tarih, mid = id) => ({ data: { istemciMutasyonId: mid, eylem: "betonEkle", istemciZamani: Date.now(), cihazId: cihaz, girdiler: [["projeId", proje.split("/").pop()], ["tarih", tarih], ["irsaliyeNo", irs], ["miktarM3", "5"], ["betonSinifi", "C30"], ["dokumMahalli", "Test"], ["birimFiyat", "2450"], ["kdvOrani", "20"]] } });
  const r1 = await (await p.request.post(B + "/api/sync/push", govde("B-3001", bugun))).json();
  const r2 = await (await p.request.post(B + "/api/sync/push", govde("B-3001", bugun))).json();
  ok("aynı kayıt iki kez gönderilince bir kez uygulanır", r1.ok && r2.ok && r2.tekrar === true);
  await p.goto(`${proje}/beton`);
  ok("B-3001 tek satır (gelen mikser 4)", (await metin(p)).includes("Gelen mikser4") && (await p.locator("td", { hasText: "B-3001" }).count()) === 1);
  const ileri = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const r3 = await (await p.request.post(B + "/api/sync/push", govde("B-9999", ileri, await p.evaluate(() => crypto.randomUUID())))).json();
  ok("kurala aykırı kayıt (ileri tarih) reddedilir", r3.ok === false && /İleri tarihli/.test(r3.mesaj));
  const r4 = await (await browser.newContext()).request.post(B + "/api/sync/push", govde("B-8888", bugun, await p.evaluate(() => crypto.randomUUID())));
  ok("oturumsuz senkronizasyon 401", r4.status() === 401);

  console.log("8) Mobil");
  const mob = await browser.newContext({ ...devices["iPhone 13"] });
  await mob.addCookies(await ctx.cookies());
  const mp = await mob.newPage();
  for (const yol of ["beton", "demir", "duvar", "imalat"]) {
    await mp.goto(`${proje}/${yol}`);
    ok(`mobil taşma yok: ${yol}`, !(await mp.evaluate(() => document.documentElement.scrollWidth > screen.width + 1)));
  }
  await mp.goto(`${proje}/beton`);
  await mp.screenshot({ path: `${SHOTS}/beton-mobil.png`, fullPage: true });
  await mp.goto(`${proje}/demir`);
  await mp.screenshot({ path: `${SHOTS}/demir-mobil.png`, fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
