// Depo ve stok: merkez/şantiye stoğu, saha demir girişinin stoğa düşmesi, kullanım/iade, sayım, transfer (sevk-teslim-iptal), maliyet aktarımı, yetki
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5a.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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


const stokMiktar = async (p, depoKod, malzeme) => {
  const s = p.locator(`tr[data-stok="${depoKod}|${malzeme}"] td[data-miktar]`);
  return (await s.count()) ? tl((await s.textContent()).split(" ")[0]) : null;
};
const sec = async (form, name, label) => form.locator(`select[name=${name}]`).selectOption({ label });

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  const proje = sql("select id from projeler where kod='DEMO-01'");

  console.log("1) Merkez depo stoğu (demo)");
  ok("menüde Depo & Stok", (await a.p.locator("nav a:has-text('Depo & Stok')").count()) > 0);
  await a.p.goto(B + "/depo");
  ok("membran 1.200 m²", (await stokMiktar(a.p, "MERKEZ", "Bitümlü membran 3 mm")) === 1200);
  ok("stok değeri 527.000", (await metin(a.p)).includes("527.000,00"));

  console.log("2) Saha demir girişi stoğa düşer");
  await a.p.goto(B + `/projeler/${proje}/demir`);
  if (!(await a.p.locator("input[name=kg_12]").isVisible())) await a.p.click("summary:has-text('Demir')").catch(() => {});
  const df = a.p.locator("form:has(input[name=kg_12])");
  await df.locator("input[name=irsaliyeNo]").fill("DMR-7781");
  await df.locator("input[name=tonFiyati]").fill("25000");
  await df.locator("input[name=kg_12]").fill("2000");
  await df.locator("input[name=kg_16]").fill("3000");
  await isaretle(a.p);
  await df.locator("button[type=submit]").click();
  ok("demir girişi kaydedildi", (await mesaj(a.p)).includes("Demir girişi kaydedildi"));
  ok("şantiye deposu kendiliğinden açıldı", sql("select count(*) from depolar where kod='DEPO-DEMO-01'") === "1");
  await a.p.goto(B + "/depo");
  ok("Ø12 2.000 kg, Ø16 3.000 kg stokta", (await stokMiktar(a.p, "DEPO-DEMO-01", "Nervürlü demir Ø12")) === 2000 && (await stokMiktar(a.p, "DEPO-DEMO-01", "Nervürlü demir Ø16")) === 3000);
  ok("demir kg maliyeti 25 ₺", sql(`select "birimMaliyet" from stok_hareketleri where "kaynakTipi"='DEMIR_GIRISI' limit 1`) === "25.0000");
  const santiye = sql("select id from depolar where kod='DEPO-DEMO-01'");
  const merkez = sql("select id from depolar where kod='MERKEZ'");

  console.log("3) Kullanım ve stok yetersizliği");
  await a.p.click("text=Kullanım / iade");
  const cf = a.p.locator("form:has(select[name=tur])");
  await cf.locator("select[name=depoId]").selectOption(santiye);
  await sec(cf, "malzemeId", "Nervürlü demir Ø12 (kg)");
  await cf.locator("input[name=miktar]").fill("5000");
  await isaretle(a.p);
  await cf.locator("button[type=submit]").click();
  ok("stoktan fazla çıkış engellenir", (await mesaj(a.p)).includes("depoda 2.000 kg var"));
  await cf.locator("input[name=miktar]").fill("500");
  await cf.locator("select[name=taseronCariId]").selectOption({ index: 1 });
  await cf.locator("input[name=aciklama]").fill("A Blok 4. kat kolon");
  await cf.locator("button[type=submit]").click();
  ok("500 kg kullanıma çıkıldı", (await mesaj(a.p)).includes("kullanıma çıkıldı"));
  ok("taşerona verilen kayıtlı", sql(`select count(*) from stok_hareketleri where tip='CIKIS' and "taseronCariId" is not null`) === "1");
  await a.p.reload();
  ok("Ø12 stok 1.500", (await stokMiktar(a.p, "DEPO-DEMO-01", "Nervürlü demir Ø12")) === 1500);
  const maliyetOnce = sql(`select coalesce(sum("tutarTry"),0) from maliyet_hareketleri where "projeId"='${proje}'`);
  ok("kullanım projeye ikinci kez maliyet yazmaz", maliyetOnce === sql(`select coalesce(sum("tutarTry"),0) from maliyet_hareketleri where "projeId"='${proje}'`) && sql(`select count(*) from maliyet_hareketleri where "kaynakTipi"='STOK_CIKIS'`) === "0");

  console.log("4) Saha girişi silinirken stok koruması");
  await a.p.goto(B + `/projeler/${proje}/demir`);
  await isaretle(a.p);
  await a.p.locator("tr:has-text('DMR-7781') button[aria-label=Sil]").click();
  ok("çıkış yapılmış girişin silinmesi engellenir", (await mesaj(a.p)).includes("stok eksiye düşer"));

  console.log("5) Merkezden şantiyeye transfer");
  await a.p.goto(B + "/depo/transferler");
  await a.p.click("text=+ Transfer talebi");
  const tf = a.p.locator("form:has(select[name=t_malzeme])");
  await tf.locator("select[name=kaynakDepoId]").selectOption(merkez);
  await tf.locator("select[name=hedefDepoId]").selectOption(santiye);
  await tf.locator("select[name=t_malzeme]").nth(0).selectOption({ label: "Bitümlü membran 3 mm (m²)" });
  await tf.locator("input[name=t_miktar]").nth(0).fill("300");
  await tf.locator("select[name=t_malzeme]").nth(1).selectOption({ label: "İskele borusu 3 m (adet)" });
  await tf.locator("input[name=t_miktar]").nth(1).fill("100");
  await isaretle(a.p);
  await tf.locator("button[type=submit]").click();
  const m1 = await mesaj(a.p);
  ok("transfer talebi TR-…-0001", /TR-\d{4}-0001/.test(m1));
  await a.p.reload();
  const t1 = sql("select id from depo_transfer_talepleri order by \"createdAt\" limit 1");
  const k = (ad) => sql(`select k.id from depo_transfer_kalemleri k join malzemeler m on m.id=k."malzemeId" where k."talepId"='${t1}' and m.ad='${ad}'`);
  await a.p.fill(`input[name=sevk_${k("İskele borusu 3 m")}]`, "80");
  await isaretle(a.p);
  await a.p.locator(`form:has(input[name=sevk_${k("İskele borusu 3 m")}]) button:has-text('Sevk et')`).click();
  ok("sevk edildi", (await mesaj(a.p)).includes("sevk edildi"));
  await a.p.goto(B + "/depo");
  ok("merkezden düştü (membran 900, boru 720)", (await stokMiktar(a.p, "MERKEZ", "Bitümlü membran 3 mm")) === 900 && (await stokMiktar(a.p, "MERKEZ", "İskele borusu 3 m")) === 720);
  ok("şantiyeye henüz girmedi (yolda)", (await stokMiktar(a.p, "DEPO-DEMO-01", "Bitümlü membran 3 mm")) === null);
  await a.p.goto(B + "/depo/transferler");
  await a.p.fill(`input[name=teslim_${k("İskele borusu 3 m")}]`, "75");
  await isaretle(a.p);
  await a.p.locator(`form:has(input[name=teslim_${k("İskele borusu 3 m")}]) button:has-text('Teslim al')`).click();
  ok("teslimde eksik bildirildi", (await mesaj(a.p)).includes("1 kalemde eksik"));
  await a.p.goto(B + "/depo");
  ok("şantiyede membran 300, boru 75", (await stokMiktar(a.p, "DEPO-DEMO-01", "Bitümlü membran 3 mm")) === 300 && (await stokMiktar(a.p, "DEPO-DEMO-01", "İskele borusu 3 m")) === 75);
  // Maliyet: merkezden gelen malzeme projeye yazılır (300×145 + 75×310)
  ok("transfer maliyeti projeye 66.750 ₺", Number(sql(`select sum("tutarTry") from maliyet_hareketleri where "kaynakTipi"='STOK_CIKIS' and "projeId"='${proje}'`)) === 66750);

  console.log("6) Yetersiz stokla sevk ve sevk iptali");
  await a.p.goto(B + "/depo/transferler");
  await a.p.click("text=+ Transfer talebi");
  await tf.locator("select[name=kaynakDepoId]").selectOption(merkez);
  await tf.locator("select[name=hedefDepoId]").selectOption(santiye);
  await tf.locator("select[name=t_malzeme]").nth(0).selectOption({ label: "İskele kelepçesi (adet)" });
  await tf.locator("input[name=t_miktar]").nth(0).fill("3000");
  await isaretle(a.p);
  await tf.locator("button[type=submit]").click();
  await mesaj(a.p);
  await a.p.reload();
  const t2 = sql("select id from depo_transfer_talepleri order by \"createdAt\" desc limit 1");
  const sf = a.p.locator(`form:has(input[name=id][value='${t2}']):has-text('Sevk et')`);
  await isaretle(a.p);
  await sf.locator("button:has-text('Sevk et')").click();
  ok("stoktan fazla sevk engellenir", (await mesaj(a.p)).includes("depoda 2.500 adet var"));
  await sf.locator("input[name^=sevk_]").fill("1000");
  await sf.locator("button:has-text('Sevk et')").click();
  await mesaj(a.p);
  await a.p.reload();
  await a.p.locator(`form:has(input[name=id][value='${t2}']) button:has-text('Sevki geri al')`).click();
  ok("sevk geri alındı", (await mesaj(a.p)).includes("geri döndü"));
  await a.p.goto(B + "/depo");
  ok("kelepçe merkezde tekrar 2.500", (await stokMiktar(a.p, "MERKEZ", "İskele kelepçesi")) === 2500);

  console.log("7) Sayım ve hareket geçmişi");
  await a.p.click("text=Sayım gir");
  const sy = a.p.locator("form:has(input[name=sayilan])");
  await sy.locator("select[name=depoId]").selectOption(santiye);
  await sec(sy, "malzemeId", "Bitümlü membran 3 mm (m²)");
  await sy.locator("input[name=sayilan]").fill("290");
  await isaretle(a.p);
  await sy.locator("button[type=submit]").click();
  ok("sayım farkı −10", (await mesaj(a.p)).includes("sayım farkı -10"));
  await a.p.reload();
  ok("membran 290", (await stokMiktar(a.p, "DEPO-DEMO-01", "Bitümlü membran 3 mm")) === 290);
  const membran = sql("select id from malzemeler where kod='YLT-001'");
  await a.p.goto(B + `/depo/hareketler?depo=${santiye}&malzeme=${membran}`);
  ok("yürüyen bakiye ve hareket türleri", (await a.p.locator("tr[data-hareket]").count()) === 2 && (await metin(a.p)).includes("Sayım farkı") && (await metin(a.p)).includes("Transfer (gelen)"));
  await isaretle(a.p);
  await a.p.locator("tr[data-hareket=SAYIM_FARKI] button[aria-label=Sil]").click();
  ok("sayım hareketi silinebilir", (await mesaj(a.p)).includes("silindi"));

  console.log("8) Malzeme kartı ve depo tanımı");
  await a.p.goto(B + "/depo/tanimlar");
  await a.p.click("text=+ Malzeme");
  const mf = a.p.locator("details[open] form:has(input[name=grup])");
  await mf.locator("input[name=kod]").fill("ely-010");
  await mf.locator("input[name=ad]").fill("NYM kablo 3x2,5");
  await mf.locator("select[name=birim]").selectOption("MT");
  await mf.locator("input[name=grup]").fill("Elektrik");
  await isaretle(a.p);
  await mf.locator("button[type=submit]").click();
  ok("malzeme kartı eklendi (kod büyük harf)", (await mesaj(a.p)).includes("kaydedildi") && sql("select count(*) from malzemeler where kod='ELY-010'") === "1");
  await a.p.waitForTimeout(800);
  await mf.locator("input[name=kod]").fill("YLT-001");
  await mf.locator("input[name=ad]").fill("Kopya");
  await mf.locator("button[type=submit]").click();
  ok("aynı kod reddedilir", (await mesaj(a.p)).includes("kodu kullanılıyor"));

  console.log("9) Yetki ve mobil");
  await a.p.goto(B + "/yonetim/kullanicilar");
  await a.p.click("text=Yeni Kullanıcı");
  const uf = a.p.locator("details[open] form").first();
  await uf.locator("input[name=adSoyad]").fill("Muhasebe Elif");
  await uf.locator("input[name=eposta]").fill("mu@firma.local");
  await uf.locator("select[name=roleId]").selectOption({ label: "Muhasebe" });
  await uf.locator("input[name=sifre]").fill("Sifre12345");
  await uf.locator("button[type=submit]").click();
  await mesaj(a.p);
  const mu = await giris("mu@firma.local");
  const r = await mu.p.goto(B + "/depo");
  ok("depo yetkisi olmayan göremez", r.status() === 404 || r.status() === 403 || (await mu.p.locator("text=Kullanım / iade").count()) === 0);
  await a.p.goto(B + "/depo");
  await a.p.setViewportSize({ width: 390, height: 844 });
  await a.p.screenshot({ path: `${SHOTS}/depo-mobil.png`, fullPage: true });
  ok("mobilde yatay taşma yok", await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await a.p.setViewportSize({ width: 1440, height: 1000 });
  await a.p.screenshot({ path: `${SHOTS}/depo.png`, fullPage: true });
  await a.p.goto(B + "/depo/transferler");
  await a.p.screenshot({ path: `${SHOTS}/depo-transfer.png`, fullPage: true });

  await browser.close();
  console.log(`\n${gecen} geçti, ${kalan} kaldı`);
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
