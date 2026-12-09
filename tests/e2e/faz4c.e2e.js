// İK uçtan uca: özet uyarıları, özlük, belge süresi, izin talep/onay/bakiye, organizasyon, bordro aktarım işareti, yetki
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz4c.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  const kullanici = async (ad, eposta, rol) => {
    await a.p.goto(B + "/yonetim/kullanicilar");
    await a.p.click("text=Yeni Kullanıcı");
    const f = a.p.locator("details[open] form").first();
    await f.locator("input[name=adSoyad]").fill(ad);
    await f.locator("input[name=eposta]").fill(eposta);
    await f.locator("select[name=roleId]").selectOption({ label: rol });
    await f.locator("input[name=sifre]").fill("Sifre12345");
    await f.locator("button[type=submit]").click();
    return (await mesaj(a.p)).includes("eklendi");
  };
  ok("İK kullanıcısı", await kullanici("İK Zeynep", "ik@firma.local", "İnsan Kaynakları"));
  ok("şef kullanıcısı", await kullanici("Şef Ali", "sef@firma.local", "Şantiye Şefi"));

  console.log("1) İK özeti (demo)");
  const ik = await giris("ik@firma.local");
  ok("menüde İnsan Kaynakları", (await ik.p.locator("nav a:has-text('İnsan Kaynakları')").count()) > 0);
  await ik.p.goto(B + "/ik");
  let t = await metin(ik.p);
  ok("aktif personel 9 (6 kadrolu, 3 taşeron)", t.includes("6 kadrolu · 3 taşeron"));
  ok("süresi geçmiş operatör belgesi", (await ik.p.locator("tr[data-belge-uyari='Kazıcı yükleyici operatör belgesi']", { hasText: "5 gün geçti" }).count()) === 1);
  ok("yaklaşan İSG ve MYK belgesi", (await ik.p.locator("tr[data-belge-uyari='Temel İSG eğitimi (16 saat)']", { hasText: "12 gün kaldı" }).count()) === 1 && t.includes("Duvarcı MYK belgesi"));
  ok("sağlık raporu (200 gün) uyarıda değil", !t.includes("İşe giriş sağlık raporu"));
  ok("SGK eksiği: Mustafa Şahin", (await ik.p.locator("[data-sgk-eksik='Mustafa Şahin']").count()) === 1);
  ok("ceza uyarısı", t.includes("idari para cezasına"));
  await ik.p.screenshot({ path: `${SHOTS}/ik-ozet.png`, fullPage: true });

  console.log("2) İzin onayı");
  await isaretle(ik.p);
  await ik.p.locator("tr[data-izin='Mehmet Kaya'] button[data-karar=ONAYLA]").click();
  await ik.p.waitForTimeout(1500);
  ok("mazeret izni onaylandı", sql("select durum from izin_kayitlari where tur='MAZERET'") === "ONAYLANDI");

  console.log("3) Özlük sayfası ve yıllık izin bakiyesi");
  const ahmetId = sql("select id from personeller where \"adSoyad\"='Ahmet Yılmaz'");
  await ik.p.goto(B + `/personel/${ahmetId}`);
  t = await metin(ik.p);
  ok("kıdem 7 yıl", t.includes("7 yıl"));
  // 2019-05-15 → 7 tam yıl: 14×4 + 20×3 = 116; 11 gün kullanılmış → 105
  ok("bakiye 105 gün (hak 116, kullanılan 11)", t.includes("105 gün") && t.includes("Hak 116 · kullanılan 11"));
  await ik.p.click("text=+ İzin talebi");
  const iz = ik.p.locator("details[open] form:has(input[name=baslangic])");
  await iz.locator("select[name=tur]").selectOption("YILLIK");
  await iz.locator("input[name=baslangic]").fill("2027-01-04"); // Pazartesi
  await iz.locator("input[name=bitis]").fill("2027-01-10");     // Pazar → 6 gün
  await isaretle(ik.p);
  await iz.locator("button[type=submit]").click();
  ok("yıllık izin talebi 6 gün (pazar hariç)", (await mesaj(ik.p)).includes("6 günlük izin talebi"));
  await ik.p.waitForTimeout(800); // form sıfırlaması bitsin
  await iz.locator("input[name=baslangic]").fill("2027-01-08");
  await iz.locator("input[name=bitis]").fill("2027-01-12");
  await iz.locator("button[type=submit]").click();
  ok("çakışan izin reddedilir", (await mesaj(ik.p)).includes("başka bir izin kaydı var"));
  await ik.p.reload();
  ok("bekleyen 6 gün gösteriliyor", (await metin(ik.p)).includes("bekleyen 6"));
  await ik.p.locator("tr[data-izin-satir=YILLIK]:has(button[data-karar=ONAYLA]) button[data-karar=ONAYLA]").click();
  await ik.p.waitForTimeout(1500);
  await ik.p.reload();
  ok("onay sonrası bakiye 99", (await metin(ik.p)).includes("99 gün"));

  console.log("4) Belge ekleme ve özlük düzenleme");
  await ik.p.click("text=+ Belge ekle");
  const bf = ik.p.locator("details[open] form:has(input[name=gecerlilikBitis])");
  await bf.locator("select[name=tur]").selectOption("SAGLIK_RAPORU");
  await bf.locator("input[name=ad]").fill("Periyodik sağlık muayenesi");
  await bf.locator("input[name=verilisTarihi]").fill(gun(-365));
  await bf.locator("input[name=gecerlilikBitis]").fill(gun(-1));
  await isaretle(ik.p);
  await bf.locator("button[type=submit]").click();
  ok("belge eklendi", (await mesaj(ik.p)).includes("eklendi"));
  await ik.p.waitForTimeout(800);
  await bf.locator("input[name=ad]").fill("Hatalı belge");
  await bf.locator("input[name=verilisTarihi]").fill(gun(0));
  await bf.locator("input[name=gecerlilikBitis]").fill(gun(-10));
  await bf.locator("button[type=submit]").click();
  ok("bitiş < veriliş reddedilir", (await mesaj(ik.p)).includes("veriliş tarihinden önce"));
  await ik.p.reload();
  ok("yeni belge 'geçti' rozetli", (await ik.p.locator("tr[data-belge='Periyodik sağlık muayenesi']", { hasText: "1 gün geçti" }).count()) === 1);
  await ik.p.click("text=Özlük bilgilerini düzenle");
  const oz = ik.p.locator("details[open] form:has(input[name=sgkCikisKodu])");
  await oz.locator("input[name=acilDurumKisi]").fill("Ayşe Yılmaz");
  await oz.locator("input[name=acilDurumTelefon]").fill("05321112233");
  await oz.locator("input[name=sgkCikisTarihi]").fill(gun(0));
  await isaretle(ik.p);
  await oz.locator("button[type=submit]").click();
  ok("SGK çıkışında kod zorunlu", (await mesaj(ik.p)).includes("çıkış kodunu"));
  await oz.locator("input[name=sgkCikisTarihi]").fill("");
  await oz.locator("button[type=submit]").click();
  ok("özlük kaydedildi", (await mesaj(ik.p)).includes("kaydedildi") && sql("select \"acilDurumKisi\" from personeller where id='" + ahmetId + "'") === "Ayşe Yılmaz");
  await ik.p.screenshot({ path: `${SHOTS}/ik-ozluk.png`, fullPage: true });

  console.log("5) Organizasyon");
  await ik.p.goto(B + "/ik/organizasyon");
  ok("demo birimler ağaçta", (await ik.p.locator("[data-birim='DEMO-01 Şantiye Ekibi']").count()) === 1);
  const yf = ik.p.locator("form:has(input[name=ad])").first();
  await yf.locator("input[name=ad]").fill("Satınalma");
  await yf.locator("select[name=parentId]").selectOption({ label: "Genel Müdürlük" });
  await isaretle(ik.p);
  await yf.locator("button[type=submit]").click();
  ok("birim eklendi", (await mesaj(ik.p)).includes("Satınalma kaydedildi"));
  await ik.p.reload();
  // Genel Müdürlük'ü kendi alt birimine bağlamaya çalış → döngü
  const gmSatir = ik.p.locator("li[data-birim='Genel Müdürlük'] > details");
  await gmSatir.locator("summary span.font-medium").click();
  const gmForm = gmSatir.locator("form:has(input[name=ad])");
  await gmForm.locator("select[name=parentId]").selectOption({ label: "Teknik Ofis" });
  await gmForm.locator("button[type=submit]").click();
  ok("döngülü bağlama reddedilir", (await mesaj(ik.p)).includes("kendi altına"));
  await gmSatir.locator("summary button[aria-label=Sil]").click();
  ok("dolu birim silinemez", (await mesaj(ik.p)).includes("alt birim var"));

  console.log("6) Bordro aktarım işareti");
  const proje = sql("select id from projeler where kod='DEMO-01'");
  sql(`insert into aylik_puantaj_kapanislari (id, "projeId", yil, ay) values (gen_random_uuid(), '${proje}', 2026, 11)`);
  await ik.p.goto(B + "/ik");
  const ks = ik.p.locator("tr[data-kapanis='DEMO-01-2026-11']");
  ok("kapanış listede, bordro bekliyor", (await ks.locator("text=Bekliyor").count()) === 1);
  await ks.locator("text=Aktarıldı işaretle").click();
  await ik.p.waitForTimeout(1500);
  ok("bordroya aktarıldı işaretlendi", sql(`select "bordroyaAktarildi" is not null from aylik_puantaj_kapanislari where ay=11`) === "t");
  const csv = await ik.ctx.request.get(B + `/api/puantaj/aylik?projeId=${proje}&ay=2026-11&bicim=bordro`);
  ok("aktarım dosyası indirilebilir", csv.ok() && (csv.headers()["content-type"] || "").includes("text/csv"));

  console.log("7) Liste sayfaları ve yetki");
  await ik.p.goto(B + "/ik/belgeler?durum=gecmis");
  t = await metin(ik.p);
  ok("geçmiş filtre: 2 belge", t.includes("Kazıcı yükleyici operatör belgesi") && t.includes("Periyodik sağlık muayenesi") && !t.includes("Temel İSG"));
  await ik.p.goto(B + "/ik/izinler");
  ok("izin listesi", (await ik.p.locator("tr[data-izin='Ahmet Yılmaz']").count()) >= 2);
  const sef = await giris("sef@firma.local");
  const r = await sef.p.goto(B + "/ik");
  ok("şantiye şefi İK'yı göremez", r.status() === 404 || r.status() === 403 || (await sef.p.locator("text=Belge uyarıları").count()) === 0);
  await sef.p.goto(B + `/personel/${ahmetId}`);
  ok("şef özlüğü görür ama düzenleyemez", (await sef.p.locator("text=Kıdem").count()) === 1 && (await sef.p.locator("text=Özlük bilgilerini düzenle").count()) === 0);
  await ik.p.goto(B + "/ik");
  await ik.p.setViewportSize({ width: 390, height: 844 });
  await ik.p.screenshot({ path: `${SHOTS}/ik-mobil.png`, fullPage: true });
  ok("mobilde yatay taşma yok", await ik.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  await browser.close();
  console.log(`\n${gecen} geçti, ${kalan} kaldı`);
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
