// Rapor menüsü (modül sayfaları), Gönder düğmesi (her sayfa), Kalibre içi gönderim, gelen raporlar, okundu, WhatsApp özeti, yetki, mobil
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz5g.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
const { chromium } = require("playwright");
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
const sql = (q) => execFileSync("psql", ["-w", "-At", "-h", "localhost", "-U", "erp", "-d", new URL(process.env.DATABASE_URL).pathname.slice(1), "-c", q], { env: { ...process.env, PGPASSWORD: "erp" } }).toString().trim();

let browser;
async function giris(eposta, sifre = "Sifre12345", viewport = { width: 1440, height: 1000 }) {
  const ctx = await browser.newContext({ viewport });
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
const kullaniciEkle = async (a, ad, eposta, rol) => {
  await a.p.goto(B + "/yonetim/kullanicilar");
  await a.p.click("text=Yeni Kullanıcı");
  const g = a.p.locator("details[open] form").first();
  await g.locator("input[name=adSoyad]").fill(ad);
  await g.locator("input[name=eposta]").fill(eposta);
  await g.locator("select[name=roleId]").selectOption({ label: rol });
  await g.locator("input[name=sifre]").fill("Sifre12345");
  await isaretle(a.p);
  await g.locator("button[type=submit]").click();
  await mesaj(a.p);
};
/** Gönder penceresini açar, kişileri seçip not yazar; pencere locator'ını döner */
const pencereAc = async (p) => {
  await p.locator("main [data-rapor-gonder]").first().click();
  const d = p.locator("dialog[open]");
  await d.waitFor();
  await d.locator("input[name=alici]").first().waitFor({ timeout: 10000 }).catch(() => {});
  return d;
};
const gonder = async (p, d, kisiler, not) => {
  for (const k of kisiler) await d.locator(`label:has-text('${k}') input[name=alici]`).check();
  if (not) await d.locator("textarea[name=not]").fill(not);
  await isaretle(p);
  await d.locator("button:has-text('Kalibre')").click();
  return mesaj(p);
};

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  const proje = sql("select id from projeler where kod='DEMO-01'");
  await kullaniciEkle(a, "Patron Bey", "patron@firma.local", "Genel Müdür / Firma Sahibi");
  await kullaniciEkle(a, "Şef Ali", "sef@firma.local", "Şantiye Şefi");
  const sefId = sql("select id from users where eposta='sef@firma.local'");
  sql(`insert into proje_uyeleri ("projeId","userId") values ('${proje}','${sefId}')`);
  ok("kullanıcılar eklendi", sql("select count(*) from users where eposta in ('patron@firma.local','sef@firma.local')") === "2");

  console.log("1) İmalat sayfasında Rapor menüsü");
  const sef = await giris("sef@firma.local");
  const s = sef.p;
  await s.goto(B + `/projeler/${proje}/imalat?tarih=2026-12-09`);
  await s.locator("main [data-rapor-menu] summary").click();
  const menu = s.locator("main [data-rapor-menu]");
  ok("menü açıldı", await menu.locator("a:has-text('Bu hafta')").isVisible());
  const href = async (t) => menu.locator("a").filter({ hasText: t }).first().getAttribute("href");
  ok("seçili gün aralığı", (await href("Seçili gün")).endsWith("/raporlar/imalat?bas=2026-12-09&bit=2026-12-09"), await href("Seçili gün"));
  ok("bu hafta pazartesiden başlar", (await href("Bu hafta")).includes("bas=2026-12-07&bit=2026-12-09"), await href("Bu hafta"));
  ok("bu ay", (await menu.locator("a", { hasText: /^\s*Bu ay\s*$/ }).getAttribute("href")).includes("bas=2026-12-01&bit=2026-12-09"));
  ok("geçen ay", (await href("Geçen ay")).includes("bas=2026-11-01&bit=2026-11-30"), await href("Geçen ay"));
  ok("Excel bağlantısı", (await href("Excel")).startsWith(`/api/rapor/imalat?projeId=${proje}&bas=2026-12-01`));
  ok("günlük faaliyet raporu bağlantısı", (await href("Günlük faaliyet")).endsWith("/gunluk-rapor?tarih=2026-12-09"));
  const x = await s.request.get(B + (await href("Excel")));
  ok("Excel iniyor", x.status() === 200 && (x.headers()["content-type"] || "").includes("spreadsheet"), String(x.status()));
  for (const m of ["beton", "demir", "duvar", "ekipman", "taseron", "puantaj"]) {
    await s.goto(B + `/projeler/${proje}/${m}`);
    ok(`${m} sayfasında Rapor menüsü ve Gönder`, (await s.locator("main [data-rapor-menu]").count()) === 1 && (await s.locator("main [data-rapor-gonder]").count()) === 1);
  }

  console.log("2) Rapordan yöneticiye gönderme");
  await s.goto(B + `/projeler/${proje}/imalat?tarih=2026-12-09`);
  await s.locator("main [data-rapor-menu] summary").click();
  await menu.locator("a", { hasText: /^\s*Bu ay\s*$/ }).click();
  await s.waitForURL(/\/raporlar\/imalat/);
  let d = await pencereAc(s);
  ok("pencere başlığı rapor adı", (await d.textContent()).includes("İmalat Raporu"));
  ok("özette dönem var", (await d.textContent()).includes("Dönem: 01.12.2026 – 09.12.2026"), (await d.locator("ul").textContent().catch(() => "")));
  const kisiler = await d.locator("label:has(input[name=alici])").allTextContents();
  ok("kişi listesinde kendisi yok, yönetici önce", !kisiler.some((k) => k.includes("Şef Ali")) && kisiler[0].includes("Patron Bey"), kisiler.join(" | "));
  ok("kişi seçmeden gönderilemez", await d.locator("button:has-text('Kalibre')").isDisabled());
  const wa = await d.locator("a:has-text('WhatsApp')").getAttribute("href");
  const waMetin = decodeURIComponent(wa.split("text=")[1] || "");
  ok("WhatsApp mesajı başlık, özet ve link içerir", wa.startsWith("https://wa.me/?text=") && waMetin.includes("*İmalat Raporu*") && waMetin.includes("• Dönem:") && waMetin.includes(`${B}/projeler/${proje}/raporlar/imalat?bas=2026-12-01`), waMetin);
  ok("yerel adres uyarısı", (await d.textContent()).includes("yalnızca bu bilgisayarda"));
  const m1 = await gonder(s, d, ["Patron Bey"], "Aralık imalatı, kontrol eder misiniz?");
  ok("gönderildi mesajı", m1.includes("Gönderildi: Patron Bey"), m1);
  const satir = sql(`select href||'|'||baslik||'|'||coalesce("not",'')||'|'||array_length(ozet,1) from rapor_gonderimleri where "gonderenId"='${sefId}'`);
  ok("kayıt: adres, başlık, not, özet", satir.startsWith(`/projeler/${proje}/raporlar/imalat?bas=2026-12-01&bit=2026-12-09|İmalat Raporu|Aralık imalatı`) && Number(satir.split("|")[3]) >= 1, satir);
  await d.locator("button[aria-label=Kapat]").click();
  await s.screenshot({ path: path.join(SHOTS, "rapor-imalat.png"), fullPage: true });

  console.log("3) Günlük faaliyet raporu gönderme");
  await s.goto(B + `/projeler/${proje}/gunluk-rapor`);
  d = await pencereAc(s);
  const dm = await d.textContent();
  ok("günlük rapor özeti: tarih ve kişi", dm.includes("Tarih:") && dm.includes("Sahadaki toplam kişi:"), dm.slice(0, 300));
  ok("günlük rapor gönderildi", (await gonder(s, d, ["Patron Bey", "Sistem Yöneticisi"])).includes("Gönderildi"));
  ok("iki alıcıya iki kayıt", sql(`select count(*) from rapor_gonderimleri where baslik='Günlük Faaliyet Raporu'`) === "2");
  await s.screenshot({ path: path.join(SHOTS, "gonder-penceresi.png") });

  console.log("3b) Günlük rapor: kutular ve boş bölümler kaynak sayfaya götürür");
  await s.goto(B + `/projeler/${proje}/gunluk-rapor?tarih=2026-12-09`);
  ok("kişi kutusu puantaja gider", (await s.locator("main a:has([data-ozet='Sahadaki toplam kişi'])").getAttribute("href")) === `/projeler/${proje}/puantaj?tarih=2026-12-09`);
  for (const [yol, ad] of [["puantaj", "Puantaj"], ["ekipman", "Ekipman"], ["beton", "Beton"], ["imalat", "İmalat"]]) {
    ok(`günlük raporda ${ad} bağlantısı`, (await s.locator(`main a[href='/projeler/${proje}/${yol}?tarih=2026-12-09']`).count()) >= 1);
  }
  await s.locator(`main a[href='/projeler/${proje}/imalat?tarih=2026-12-09']`).first().click();
  await s.waitForURL(/\/imalat\?tarih=2026-12-09/, { timeout: 10000 }).catch(() => {});
  ok("tıklayınca imalat sayfası aynı günle açılır", s.url().endsWith("/imalat?tarih=2026-12-09"), s.url());
  await s.screenshot({ path: path.join(SHOTS, "gunluk-rapor.png"), fullPage: true }).catch(() => {});

  console.log("4) Yönetici tarafı: rozet, bildirim, okundu");
  const pat = await giris("patron@firma.local");
  const p = pat.p;
  ok("menüde Raporlar rozeti 2", (await p.locator("nav a[href='/raporlar']").textContent()).includes("2"), await p.locator("nav a[href='/raporlar']").textContent());
  await p.goto(B + "/bildirimler");
  ok("bildirimlerde Rapor kategorisi", (await p.locator("[data-bildirim='Rapor']").count()) === 2);
  await p.goto(B + "/raporlar");
  ok("gelen 2 yeni rapor", (await p.locator("[data-gelen-rapor=yeni]").count()) === 2);
  ok("not görünüyor", (await p.textContent("main")).includes("Aralık imalatı, kontrol eder misiniz?"));
  ok("proje kısayolları", (await p.locator("main a:has-text('Bugünün günlük raporu')").count()) >= 1);
  ok("Raporlar sayfasında Gönder düğmesi yok", (await p.locator("main [data-rapor-gonder]").count()) === 0);
  await p.screenshot({ path: path.join(SHOTS, "gelen-raporlar.png"), fullPage: true });
  await p.locator("[data-gelen-rapor=yeni] a:has-text('İmalat Raporu')").click();
  await p.waitForURL(/\/raporlar\/imalat\?bas=2026-12-01&bit=2026-12-09/);
  ok("rapor açıldı (yöneticinin yetkisiyle)", (await p.textContent("main")).includes("İmalat Raporu"));
  ok("okundu işaretlendi", sql(`select count(*) from rapor_gonderimleri where baslik='İmalat Raporu' and "okunduAt" is not null`) === "1");
  await p.goto(B + "/raporlar");
  ok("rozet 1'e düştü", (await p.locator("nav a[href='/raporlar']").textContent()).includes("1"));
  await s.goto(B + "/raporlar?sekme=giden");
  ok("gönderen 'Okundu' görür", (await s.textContent("main")).includes("Okundu"));

  console.log("5) Güvenlik");
  const gelenId = sql(`select id from rapor_gonderimleri where "aliciId"=(select id from users where eposta='patron@firma.local') and "okunduAt" is null limit 1`);
  const r1 = await s.request.get(B + `/raporlar/ac/${gelenId}`, { maxRedirects: 0 });
  ok("başkasının raporu açılamaz ve okundu olmaz", r1.status() === 303 && r1.headers().location === "/raporlar" && sql(`select count(*) from rapor_gonderimleri where id='${gelenId}' and "okunduAt" is null`) === "1", `${r1.status()} ${r1.headers().location}`);
  const patronId = sql("select id from users where eposta='patron@firma.local'");
  const kotu = sql(`insert into rapor_gonderimleri (id,"gonderenId","aliciId",baslik,href,ozet) values (gen_random_uuid(),'${sefId}','${patronId}','x','//kotu.example.com','{}') returning id`).split("\n")[0];
  const r2 = await p.request.get(B + `/raporlar/ac/${kotu}`, { maxRedirects: 0 });
  ok("dış adrese yönlendirmez", r2.status() === 303 && r2.headers().location === "/raporlar", r2.headers().location);
  await p.goto(B + "/finans");
  ok("finans sayfasında Gönder düğmesi", (await p.locator("main [data-rapor-gonder]").count()) === 1);
  d = await pencereAc(p);
  ok("finans özeti istatistiklerden gelir", (await d.locator("ul").count()) === 1 && (await d.locator("ul li").count()) >= 2);
  await d.locator("button[aria-label=Kapat]").click();

  console.log("5b) Güncelleme sayfası");
  await a.p.goto(B + "/yonetim/guncelleme");
  ok("menüde Güncelleme", (await a.p.locator("nav a[href='/yonetim/guncelleme']").count()) === 1);
  ok("sürüm kutusu", (await a.p.locator("[data-yuklu-surum]").count()) === 1 && (await a.p.locator("[data-son-surum]").count()) === 1);
  ok("Mac dışında otomatik güncelleme düğmesi yok, adımlar var", (await a.p.locator("button:has-text('Şimdi güncelle')").count()) === 0 && (await a.p.textContent("main")).includes("WINDOWS-KURULUM.bat"));
  await s.goto(B + "/yonetim/guncelleme");
  ok("şantiye şefi güncelleme sayfasına giremez", s.url().includes("/yetkisiz"), s.url());

  console.log("6) Mobil");
  const mob = await giris("sef@firma.local", "Sifre12345", { width: 390, height: 844 });
  for (const u of [`/projeler/${proje}/imalat`, `/raporlar`, `/projeler/${proje}/raporlar`, `/projeler/${proje}/gunluk-rapor`]) {
    await mob.p.goto(B + u);
    ok(`mobilde taşma yok ${u.replace(proje, "…")}`, await mob.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }
  await mob.p.goto(B + `/projeler/${proje}/imalat`);
  await mob.p.locator("main [data-rapor-menu] summary").click();
  const kutu = await mob.p.locator("main [data-rapor-menu] > div").boundingBox();
  ok("rapor menüsü ekrana sığar", kutu && kutu.x >= 0 && kutu.x + kutu.width <= 390, JSON.stringify(kutu));
  await mob.p.screenshot({ path: path.join(SHOTS, "rapor-menu-mobil.png") });
  await mob.p.keyboard.press("Escape");
  await mob.p.goto(B + `/projeler/${proje}/gunluk-rapor`);
  d = await pencereAc(mob.p);
  const pb = await d.boundingBox();
  ok("gönder penceresi ekrana sığar", pb && pb.x >= 0 && pb.x + pb.width <= 390, JSON.stringify(pb));
  await mob.p.screenshot({ path: path.join(SHOTS, "gonder-mobil.png") });

  console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
  await browser.close();
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
