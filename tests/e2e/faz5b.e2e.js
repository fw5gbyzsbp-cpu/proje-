// Malzeme mutabakatı (taşeron sarfiyat normu, verilen/iade, kümülatif kesinti, hakedişe bağlama, geri alma) ve proje beton/demir karşılaştırması
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5b.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  const proje = sql("select id from projeler where kod='DEMO-01'");
  const sz = sql("select id from sozlesmeler where tip='TASERON' limit 1");
  const bimsKalem = sql(`select id from sozlesme_kalemleri where "sozlesmeId"='${sz}' and tanim like '19%bims%'`);
  const bims = sql("select id from malzemeler where kod='DUV-BIMS-19'");
  const taseron = sql(`select "cariId" from sozlesmeler where id='${sz}'`);
  const metraj = Number(sql(`select coalesce(sum(miktar),0) from yesil_defter_kayitlari where "sozlesmeKalemiId"='${bimsKalem}'`));
  ok("demo: 19'luk bims kaleminde metraj var", metraj > 0, metraj);

  console.log("1) Hazırlık: şantiye deposu, bims girişi, taşerona çıkış");
  if (sql("select count(*) from depolar where kod='DEPO-DEMO-01'") === "0") {
    await a.p.goto(B + "/depo/tanimlar");
    await a.p.click("summary:has-text('+ Depo')");
    const f = a.p.locator("form:has(select[name=projeId]):has(input[name=kod])").first();
    await f.locator("input[name=kod]").fill("DEPO-DEMO-01");
    await f.locator("input[name=ad]").fill("Demo şantiye deposu");
    await f.locator("select[name=projeId]").selectOption(proje);
    await isaretle(a.p);
    await f.locator("button[type=submit]").click();
    ok("şantiye deposu açıldı", (await mesaj(a.p)).includes("kaydedildi"));
  }
  const depo = sql("select id from depolar where kod='DEPO-DEMO-01'");
  await a.p.goto(B + "/depo");
  await a.p.click("summary:has-text('Elle giriş')");
  let f = a.p.locator("form:has(input[name=birimMaliyet])");
  await f.locator("select[name=depoId]").selectOption(depo);
  await f.locator("select[name=malzemeId]").selectOption(bims);
  await f.locator("input[name=miktar]").fill("6000");
  await f.locator("input[name=birimMaliyet]").fill("18,5");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("6.000 bims girildi", (await mesaj(a.p)).includes("girildi"));
  await a.p.click("summary:has-text('Kullanım / iade')");
  f = a.p.locator("form:has(select[name=tur])");
  await f.locator("select[name=depoId]").selectOption(depo);
  await f.locator("select[name=malzemeId]").selectOption(bims);
  await f.locator("input[name=miktar]").fill("5800");
  await f.locator("select[name=taseronCariId]").selectOption(taseron);
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("taşerona 5.800 çıkış", (await mesaj(a.p)).includes("kullanıma çıkıldı"));

  console.log("2) Sarfiyat normu");
  await a.p.goto(B + `/sozlesmeler/${sz}`);
  ok("sözleşmede mutabakat bağlantısı", (await a.p.locator("a:has-text('Malzeme mutabakatı')").count()) === 1);
  await a.p.click("a:has-text('Malzeme mutabakatı')");
  await a.p.waitForURL(`**/sozlesmeler/${sz}/mutabakat`);
  ok("norm yok uyarısı", (await metin(a.p)).includes("Henüz norm yok"));
  ok("güncel durumda verilen bims görünüyor", (await a.p.locator("tr[data-mutabakat='DUV-BIMS-19']").count()) === 1);
  f = a.p.locator("form:has(input[name=birimBasinaMiktar])");
  await f.locator("select[name=sozlesmeKalemiId]").selectOption(bimsKalem);
  await f.locator("select[name=malzemeId]").selectOption(bims);
  await f.locator("input[name=birimBasinaMiktar]").fill("10");
  await f.locator("input[name=fireOrani]").fill("3");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("norm kaydedildi", (await mesaj(a.p)).includes("normu kaydedildi"));
  await a.p.waitForTimeout(800);
  const teorik = metraj * 10, fire = teorik * 0.03, fazla = 5800 - teorik - fire;
  const kesinti1 = Math.round(fazla * 18.5 * 100) / 100;
  await a.p.reload();
  const fz = Number(await a.p.locator("tr[data-mutabakat='DUV-BIMS-19'] td[data-fazla]").first().getAttribute("data-fazla"));
  ok(`fazla kullanım ${fazla}`, Math.abs(fz - fazla) < 0.01, fz);
  ok("bugün yapılsa kesinti", (await metin(a.p)).includes(kesinti1.toLocaleString("tr-TR", { minimumFractionDigits: 2 })), kesinti1);

  console.log("3) Mutabakat ve hakediş");
  f = a.p.locator("form:has(input[name=donemBit])");
  await f.locator("input[name=aciklama]").fill("1. hakediş mutabakatı");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  const m1 = await mesaj(a.p);
  ok("mutabakat hazırlandı", m1.includes("Mutabakat hazırlandı") && m1.includes(kesinti1.toLocaleString("tr-TR", { minimumFractionDigits: 2 })), m1);
  await a.p.waitForTimeout(800); await a.p.reload();
  ok("ikinci taslak açılamaz (form gizli)", (await a.p.locator("form:has(input[name=donemBit])").count()) === 0);
  const mid = sql(`select id from malzeme_mutabakatlari where "sozlesmeId"='${sz}'`);
  let kart = a.p.locator(`[data-mutabakat-id='${mid}']`);
  await isaretle(a.p);
  await kart.locator("button:has-text('Onayla')").click();
  ok("kesinti varken hakedişsiz onay reddedilir", (await mesaj(a.p)).includes("kesileceği hakedişi seçin"));

  await a.p.goto(B + `/sozlesmeler/${sz}`);
  f = a.p.locator("form:has(input[name=donemBitis])");
  await f.locator("input[name=donemBitis]").fill(bugun);
  await f.locator("button[type=submit]").click();
  await a.p.waitForURL(/\/hakedis\//, { timeout: 20000 });
  const hid = a.p.url().split("/hakedis/")[1];
  ok("1. hakediş açıldı", !!hid);

  await a.p.goto(B + `/sozlesmeler/${sz}/mutabakat`);
  kart = a.p.locator(`[data-mutabakat-id='${mid}']`);
  await kart.locator("select[name=hakedisId]").selectOption(hid);
  await isaretle(a.p);
  await kart.locator("button:has-text('Onayla')").click();
  ok("onaylandı ve hakedişe işlendi", (await mesaj(a.p)).includes("hakedişe kesinti olarak işlendi"));
  const hk = () => Number(sql(`select coalesce(sum(tutar),0) from hakedis_kesintileri where "hakedisId"='${hid}' and aciklama like 'Malzeme mutabakatı%'`));
  ok("hakedişte malzeme kesintisi", Math.abs(hk() - kesinti1) < 0.01, hk());
  const net1 = Number(sql(`select "odenecekNetTutar" from hakedisler where id='${hid}'`));
  await a.p.goto(B + `/sozlesmeler/${sz}/hakedis/${hid}`);
  ok("hakediş sayfasında görünüyor", (await metin(a.p)).includes("Malzeme mutabakatı"));

  console.log("4) Taşerondan iade → geri al, yeniden hesapla, tekrar onayla");
  await a.p.goto(B + "/depo");
  await a.p.click("summary:has-text('Elle giriş')");
  f = a.p.locator("form:has(input[name=birimMaliyet])");
  await f.locator("select[name=depoId]").selectOption(depo);
  await f.locator("select[name=malzemeId]").selectOption(bims);
  await f.locator("input[name=miktar]").fill("100");
  await f.locator("select[name=taseronCariId]").selectOption(taseron);
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("taşerondan 100 iade girildi", (await mesaj(a.p)).includes("girildi"));
  await a.p.goto(B + `/sozlesmeler/${sz}/mutabakat`);
  kart = a.p.locator(`[data-mutabakat-id='${mid}']`);
  ok("onaylı mutabakat dondurulmuş (iade yok)", (await kart.locator("td[data-fazla]").first().getAttribute("data-fazla")) === fazla.toFixed(3).replace(/\.?0+$/, "") || Math.abs(Number(await kart.locator("td[data-fazla]").first().getAttribute("data-fazla")) - fazla) < 0.01);
  await isaretle(a.p);
  await kart.locator("button:has-text('Onayı geri al')").click();
  ok("onay geri alındı", (await mesaj(a.p)).includes("taslağa döndü"));
  ok("hakedişten kesinti kalktı", hk() === 0);
  await isaretle(a.p);
  await kart.locator("button:has-text('Yeniden hesapla')").click();
  ok("yeniden hesaplandı", (await mesaj(a.p)).includes("yeniden hesaplandı"));
  await a.p.waitForTimeout(800);
  await a.p.reload();
  kart = a.p.locator(`[data-mutabakat-id='${mid}']`);
  const fazla2 = fazla - 100, kesinti2 = Math.round(fazla2 * 18.5 * 100) / 100;
  ok("iade düşüldü", Math.abs(Number(await kart.locator("td[data-fazla]").first().getAttribute("data-fazla")) - fazla2) < 0.01);
  await kart.locator("select[name=hakedisId]").selectOption(hid);
  await isaretle(a.p);
  await kart.locator("button:has-text('Onayla')").click();
  await mesaj(a.p);
  ok(`hakediş kesintisi ${kesinti2}`, Math.abs(hk() - kesinti2) < 0.01, hk());
  const net2 = Number(sql(`select "odenecekNetTutar" from hakedisler where id='${hid}'`));
  ok("net ödeme iade kadar arttı", Math.abs(net2 - net1 - (kesinti1 - kesinti2)) < 0.02, `${net1} → ${net2}`);

  console.log("5) Kümülatif: sonraki mutabakat önce kesileni düşer");
  sql(`update malzeme_mutabakatlari set "donemBit"='${gun(-1)}' where id='${mid}'`);
  await a.p.reload();
  f = a.p.locator("form:has(input[name=donemBit])");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  const m2 = await mesaj(a.p);
  ok("ikinci mutabakatta yeni kesinti yok", m2.includes("kesinti 0,00"), m2);
  const mid2 = sql(`select id from malzeme_mutabakatlari where "sozlesmeId"='${sz}' and durum='TASLAK'`);
  kart = a.p.locator(`[data-mutabakat-id='${mid}']`);
  ok("önceki onay artık geri alınamaz", (await kart.locator("button:has-text('Onayı geri al')").count()) === 0);
  await isaretle(a.p);
  await a.p.locator(`[data-mutabakat-id='${mid2}'] button[aria-label=Sil], [data-mutabakat-id='${mid2}'] button:has-text('Sil')`).first().click();
  ok("taslak silindi", (await mesaj(a.p)).includes("silindi"));

  console.log("6) Taşeron olmayan sözleşmede sayfa yok");
  const diger = sql("select id from sozlesmeler where tip<>'TASERON' limit 1");
  if (diger) { const r = await a.p.goto(B + `/sozlesmeler/${diger}/mutabakat`); ok("404", r.status() === 404); }
  await a.p.setViewportSize({ width: 1440, height: 1000 });
  await a.p.goto(B + `/sozlesmeler/${sz}/mutabakat`);
  await a.p.screenshot({ path: path.join(SHOTS, "mutabakat.png"), fullPage: true });

  console.log("7) Beton & demir karşılaştırma");
  const bk = sql(`select k.id from kesif_kalemleri k join kesif_revizyonlari r on r.id=k."revizyonId" join kesifler ks on ks.id=r."kesifId" where r."gecerliButce" and ks."projeId"='${proje}' and k.tanim like 'C30%'`);
  sql(`insert into beton_girisleri (id,"projeId",tarih,"irsaliyeNo","betonSinifi","miktarM3","dokumMahalli","kesifKalemiId","birimFiyat","kdvOrani",tutar,"kdvTutari","toplamTutar","updatedAt") values (gen_random_uuid(),'${proje}','${gun(-2)}','B-1','C30/37',120,'Temel','${bk}',3000,20,360000,72000,432000,now()),(gen_random_uuid(),'${proje}','${gun(-1)}','B-2','C30/37',30,'Perde',null,3000,20,90000,18000,108000,now())`);
  sql(`insert into imalat_kayitlari (id,"projeId",tarih,"kesifKalemiId",tanim,birim,miktar,"updatedAt") values (gen_random_uuid(),'${proje}','${gun(-1)}','${bk}','Temel betonu','M3',115,now())`);
  await a.p.goto(B + `/projeler/${proje}`);
  ok("proje kısayolu", (await a.p.locator("a:has-text('Beton & Demir Karşılaştırma')").count()) === 1);
  await a.p.goto(B + `/projeler/${proje}/malzeme-karsilastirma`);
  const sat = a.p.locator("tr[data-beton^='C30']");
  ok("C30 kalemi gelen 120 m³", (await sat.locator("td[data-gelen]").getAttribute("data-gelen")) === "120");
  ok("fire %4,3 (120 / 115)", (await sat.locator("[data-fire]").getAttribute("data-fire")) === "4.3");
  ok("kalemsiz beton ayrı satırda", (await metin(a.p)).includes("Keşif kalemi seçilmeden girilen beton"));
  ok("demir keşif 275 ton", (await metin(a.p)).includes("275 ton"));
  await a.p.screenshot({ path: path.join(SHOTS, "karsilastirma.png"), fullPage: true });
  await a.p.setViewportSize({ width: 390, height: 844 });
  await a.p.goto(B + `/sozlesmeler/${sz}/mutabakat`);
  ok("mobilde taşma yok", await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await a.p.screenshot({ path: path.join(SHOTS, "mutabakat-mobil.png"), fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
