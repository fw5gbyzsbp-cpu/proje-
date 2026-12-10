// İş programı: demo program, kritik yol, bağımlılıkla tarih kayması, döngü engeli, ilerleme, imalattan ilerleme, S-eğrisi, Gantt
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5c.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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
const hucre = async (p, kod, attr) => p.locator(`tr[data-aktivite='${kod}'] td[data-${attr}]`).getAttribute(`data-${attr}`);
const ekle = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  const proje = sql("select id from projeler where kod='DEMO-01'");
  const P = B + `/projeler/${proje}/is-programi`;

  console.log("1) Demo program ve kritik yol");
  await a.p.goto(B + `/projeler/${proje}`);
  ok("proje kısayolu", (await a.p.locator("a:has-text('İş Programı')").count()) === 1);
  await a.p.goto(P);
  ok("10 aktivite", (await a.p.locator("tr[data-aktivite]").count()) === 10);
  ok("hafriyat 10.03–03.04", (await hucre(a.p, "A-110", "bas")) === "2026-03-10" && (await hucre(a.p, "A-110", "bit")) === "2026-04-03");
  ok("kalıp hafriyattan sonra (FS)", (await hucre(a.p, "A-120", "bas")) === "2026-04-04");
  ok("beton kalıptan 10 gün sonra (SS+10)", (await hucre(a.p, "A-150", "bas")) === "2026-04-14");
  ok("özet tarihleri alt işlerden", (await hucre(a.p, "A-100", "bas")) === "2026-03-10" && (await hucre(a.p, "A-100", "bit")) === (await hucre(a.p, "A-150", "bit")));
  const kritik = async (kod) => (await a.p.locator(`tr[data-aktivite='${kod}'] :text-is('kritik')`).count()) > 0;
  ok("beton ve sıva kritik yolda", (await kritik("A-150")) && (await kritik("A-230")));
  ok("donatı kritik değil (bolluğu var)", !(await kritik("A-130")));
  ok("sıva plana göre geride", (await a.p.locator("tr[data-aktivite='A-230'] :text-is('geride')").count()) === 1);
  const gercek0 = Number(await a.p.locator("[data-gercek-yuzde]").getAttribute("data-gercek-yuzde"));
  const plan0 = Number(await a.p.locator("[data-plan-yuzde]").getAttribute("data-plan-yuzde"));
  ok("gerçekleşen planın gerisinde", gercek0 > 50 && gercek0 < plan0, `${gercek0} / ${plan0}`);
  ok("Gantt 10 satır", (await a.p.locator("[data-gantt-satir]").count()) === 10);
  await a.p.locator("svg[aria-label^='Planlanan']").hover({ position: { x: 200, y: 100 } });
  ok("S-eğrisi üzerine gelince değer", (await a.p.locator("text=/Planlanan %/").count()) > 0);
  await a.p.screenshot({ path: path.join(SHOTS, "is-programi.png"), fullPage: true });

  console.log("2) Aktivite ekle, bağla → tarih kayar");
  await a.p.click("summary:has-text('+ Aktivite')");
  let f = a.p.locator("form:has(input[name=sureGun])").first();
  await f.locator("input[name=kod]").fill("a-240");
  await f.locator("input[name=ad]").fill("Şap");
  await f.locator("select[name=parentId]").selectOption({ label: "A-200 Duvar ve sıva" });
  await f.locator("input[name=planBaslangic]").fill(bugun);
  await f.locator("input[name=sureGun]").fill("20");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("aktivite eklendi (kod büyük harf)", (await mesaj(a.p)).includes("A-240 Şap kaydedildi"));
  await a.p.waitForTimeout(800);
  await a.p.reload();
  const sivaBit = await hucre(a.p, "A-230", "bit");
  f = a.p.locator("form:has(select[name=oncekiId])");
  await f.locator("select[name=oncekiId]").selectOption({ label: "A-230 İç cephe sıva" });
  await f.locator("select[name=sonrakiId]").selectOption({ label: "A-240 Şap" });
  await f.locator("input[name=gecikmeGun]").fill("2");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("bağlandı", (await mesaj(a.p)).includes("A-230 → A-240 bağlandı"));
  await a.p.waitForTimeout(800);
  await a.p.reload();
  ok("şap = sıva bitişi + 3 gün", (await hucre(a.p, "A-240", "bas")) === ekle(sivaBit, 3), await hucre(a.p, "A-240", "bas"));
  ok("özet A-200 şapla uzadı", (await hucre(a.p, "A-200", "bit")) === (await hucre(a.p, "A-240", "bit")));
  ok("şap artık kritik", await kritik("A-240"));

  console.log("3) Döngü engeli ve özet kuralları");
  f = a.p.locator("form:has(select[name=oncekiId])");
  await f.locator("select[name=oncekiId]").selectOption({ label: "A-240 Şap" });
  await f.locator("select[name=sonrakiId]").selectOption({ label: "A-110 Hafriyat" });
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("döngü reddedildi", (await mesaj(a.p)).includes("döngü"));
  ok("hafriyat yerinde kaldı", (await hucre(a.p, "A-110", "bas")) === "2026-03-10");
  ok("özet ilerleme listesinde yok", (await a.p.locator("form:has(select[name=aktiviteId]) option:has-text('A-100')").count()) === 0);
  ok("özette sil düğmesi yok", (await a.p.locator("tr[data-aktivite='A-200'] button[aria-label=Sil]").count()) === 0);

  console.log("4) İlerleme");
  const gercekOnce = Number(await a.p.locator("[data-gercek-yuzde]").getAttribute("data-gercek-yuzde"));
  ok("bağsız şap eklemek ağırlık tabanını bozmadı", Math.abs(gercekOnce - gercek0) < 3, `${gercek0} → ${gercekOnce}`);
  f = a.p.locator("form:has(input[name=yuzde])");
  await f.locator("select[name=aktiviteId]").selectOption(sql(`select id from aktiviteler where kod='A-230' and "projeId"='${proje}'`));
  await f.locator("input[name=yuzde]").fill("10");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("ilerleme geriye düşemez", (await mesaj(a.p)).includes("geriye düşemez"));
  await f.locator("input[name=yuzde]").fill("45");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("%45 kaydedildi", (await mesaj(a.p)).includes("%45 ilerleme kaydedildi"));
  await a.p.waitForTimeout(800);
  await a.p.reload();
  ok("tabloda %45", (await hucre(a.p, "A-230", "gercek")) === "45.0");
  const gercek1 = Number(await a.p.locator("[data-gercek-yuzde]").getAttribute("data-gercek-yuzde"));
  ok("proje gerçekleşeni arttı", gercek1 > gercekOnce, `${gercekOnce} → ${gercek1}`);

  console.log("5) İmalattan ilerleme");
  const sivaKalem = sql(`select k.id from kesif_kalemleri k join kesif_revizyonlari r on r.id=k."revizyonId" join kesifler ks on ks.id=r."kesifId" where r."gecerliButce" and ks."projeId"='${proje}' and k."pozNo"='15.275.1101'`);
  sql(`insert into imalat_kayitlari (id,"projeId",tarih,"kesifKalemiId",tanim,birim,miktar,"updatedAt") values (gen_random_uuid(),'${proje}','${gun(-1)}','${sivaKalem}','İç sıva','M2',8050,now())`);
  await isaretle(a.p);
  await a.p.locator("button:has-text('İmalattan ilerleme al')").first().click();
  ok("imalattan güncellendi", (await mesaj(a.p)).includes("imalat kayıtlarından güncellendi"));
  await a.p.waitForTimeout(800);
  await a.p.reload();
  ok("sıva %70 (8.050 / 11.500)", (await hucre(a.p, "A-230", "gercek")) === "70.0");
  ok("gerçek başlangıç işlendi", sql(`select "gercekBaslangic" from aktiviteler where kod='A-230' and "projeId"='${proje}'`) === "2026-12-01");

  console.log("6) Düzenle ve sil");
  await a.p.click("tr[data-aktivite='A-130'] a:has-text('Düzenle')");
  await a.p.waitForSelector("#duzenle form");
  f = a.p.locator("#duzenle form");
  await f.locator("input[name=sureGun]").fill("50");
  await isaretle(a.p);
  await f.locator("button[type=submit]").click();
  ok("düzenlendi", (await mesaj(a.p)).includes("A-130 Donatı Ø8-Ø12 kaydedildi"));
  await a.p.goto(P);
  ok("donatı süresi 50 gün", (await hucre(a.p, "A-130", "bit")) === ekle(await hucre(a.p, "A-130", "bas"), 49));
  await isaretle(a.p);
  await a.p.locator("tr[data-aktivite='A-240'] td:last-child button[aria-label=Sil]").click();
  ok("şap silindi", (await mesaj(a.p)).includes("A-240 silindi"));
  await a.p.waitForTimeout(800);
  await a.p.reload();
  ok("özet tekrar kısaldı", (await hucre(a.p, "A-200", "bit")) === sivaBit);

  console.log("7) Boş proje ve mobil");
  const yeni = sql("select id from projeler where kod<>'DEMO-01' limit 1");
  if (yeni) { await a.p.goto(B + `/projeler/${yeni}/is-programi`); ok("boş program mesajı", (await metin(a.p)).includes("Henüz iş programı yok")); }
  await a.p.setViewportSize({ width: 390, height: 844 });
  await a.p.goto(P);
  ok("mobilde sayfa taşmıyor (Gantt kendi içinde kayar)", await a.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await a.p.screenshot({ path: path.join(SHOTS, "is-programi-mobil.png"), fullPage: true });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
