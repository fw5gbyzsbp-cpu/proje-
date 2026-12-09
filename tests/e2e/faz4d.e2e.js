// Yönetici paneli, günlük faaliyet raporu (Word), bildirim merkezi, dış API (anahtar, kapsam, sayfalama)
// Kullanım: BASE_URL=http://localhost:3100 DATABASE_URL=... node tests/e2e/faz4d.e2e.js <lisans.lic> <ekran-klasoru>  (boş DB + seed --demo)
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

const JSZip = require(require.resolve("jszip", { paths: [process.cwd()] }));

(async () => {
  browser = await chromium.launch();
  const a = await giris("admin@firma.local", "Admin12345");
  await a.p.goto(B + "/yonetim/lisans");
  await a.p.fill("textarea[name=icerik]", LIC);
  await a.p.click("text=Lisansı yükle");
  ok("lisans", (await mesaj(a.p)).includes("Lisans yüklendi"));
  await a.p.goto(B + "/yonetim/kullanicilar");
  await a.p.click("text=Yeni Kullanıcı");
  const f = a.p.locator("details[open] form").first();
  await f.locator("input[name=adSoyad]").fill("Patron Kemal");
  await f.locator("input[name=eposta]").fill("gm@firma.local");
  await f.locator("select[name=roleId]").selectOption({ label: "Genel Müdür / Firma Sahibi" });
  await f.locator("input[name=sifre]").fill("Sifre12345");
  await f.locator("button[type=submit]").click();
  ok("genel müdür kullanıcısı", (await mesaj(a.p)).includes("eklendi"));

  const proje = sql("select id from projeler where kod='DEMO-01'");
  const bugun = gun(0);
  const dunPazar = new Date(Date.now() - 86400000).getUTCDay() === 0;
  // Bugün sahada: 3 kadrolu personel + 1 imalat kaydı
  const kisiler = sql(`select id from personeller where "taseronCariId" is null order by "adSoyad" limit 4`).split("\n");
  for (const k of kisiler.slice(0, 3)) sql(`insert into puantajlar (id,"projeId","personelId",tarih,durum,"gunDegeri","fazlaMesaiSaat",yevmiye,"fazlaMesaiSaatUcreti",tutar,"updatedAt") values (gen_random_uuid(),'${proje}','${k}','${bugun}','CALISTI',1,0,2000,375,2000,now())`);
  sql(`insert into imalat_kayitlari (id,"projeId",tarih,tanim,mahal,birim,miktar,"updatedAt") values (gen_random_uuid(),'${proje}','${bugun}','Kolon kalıbı','A Blok 4. kat','M2',86.5,now())`);

  console.log("1) Günlük faaliyet raporu");
  await a.p.goto(B + `/projeler/${proje}`);
  await a.p.click("text=Günlük Rapor");
  await a.p.waitForURL(/gunluk-rapor/);
  let t = await metin(a.p);
  ok("puantajdan 3 kadrolu kişi", t.includes("3 kadrolu"));
  ok("imalat otomatik listelendi", t.includes("Kolon kalıbı") && t.includes("86,5"));
  const rf = a.p.locator("form:has(textarea[name=yapilanIsler])");
  await rf.locator("select[name=havaDurumu]").selectOption("Parçalı bulutlu");
  await rf.locator("input[name=sicaklikMin]").fill("4");
  await rf.locator("input[name=sicaklikMax]").fill("11");
  await isaretle(a.p);
  await rf.locator("button[type=submit]").click();
  ok("rapor kaydedildi", (await mesaj(a.p)).includes("kaydedildi"));
  await a.p.reload();
  await a.p.click("text=Onayla ve kilitle");
  ok("yapılan işler boşken onaylanamaz", (await mesaj(a.p)).includes("Yapılan işler"));
  await rf.locator("textarea[name=yapilanIsler]").fill("• A Blok 4. kat kolon kalıpları kuruldu\n• B Blok sıva devam");
  await rf.locator("textarea[name=isgNotlari]").fill("Kule vinç altında baretsiz çalışan uyarıldı.");
  await rf.locator("button[type=submit]").click();
  await mesaj(a.p);
  await a.p.reload();
  await a.p.click("text=Onayla ve kilitle");
  ok("rapor onaylandı", (await mesaj(a.p)).includes("onaylandı"));
  // Onaydan sonra gelen puantaj onaylı raporu değiştirmez (rakamlar dondurulur)
  sql(`insert into puantajlar (id,"projeId","personelId",tarih,durum,"gunDegeri","fazlaMesaiSaat",yevmiye,"fazlaMesaiSaatUcreti",tutar,"updatedAt") values (gen_random_uuid(),'${proje}','${kisiler[3]}','${bugun}','CALISTI',1,0,2000,375,2000,now())`);
  await a.p.reload();
  t = await metin(a.p);
  ok("onaylı rapor dondurulmuş (hâlâ 3 kişi)", t.includes("3 kadrolu") && t.includes("Onaylı rapor kilitlidir"));
  ok("onaylıyken form kilitli", await a.p.locator("textarea[name=yapilanIsler]").isDisabled());
  await a.p.screenshot({ path: `${SHOTS}/gunluk-rapor.png`, fullPage: true });

  const w = await a.ctx.request.get(B + `/api/gunluk-rapor?projeId=${proje}&tarih=${bugun}`);
  ok("Word dosyası", w.ok() && (w.headers()["content-type"] || "").includes("wordprocessingml"));
  const zip = await JSZip.loadAsync(await w.body());
  const xml = await zip.file("word/document.xml").async("string");
  ok("Word içeriği: başlık, yapılan işler, İSG, imalat", xml.includes("GÜNLÜK FAALİYET RAPORU") && xml.includes("kolon kalıpları kuruldu") && xml.includes("baretsiz") && xml.includes("Kolon kalıbı"));
  ok("Word: hava ve kişi sayısı", xml.includes("Parçalı bulutlu") && xml.includes("4…11 °C") && xml.includes("3 (3 kadrolu"));
  fs.writeFileSync(`${SHOTS}/gunluk-rapor.docx`, await w.body());

  await a.p.click("text=Onayı geri al");
  ok("onay geri alındı", (await mesaj(a.p)).includes("geri alındı"));
  await a.p.reload();
  ok("geri alınca güncel rakam (4 kişi)", (await metin(a.p)).includes("4 kadrolu"));
  await a.p.click("text=Onayla ve kilitle");
  await mesaj(a.p);

  console.log("2) Bildirim merkezi");
  await a.p.goto(B + "/bildirimler");
  t = await metin(a.p);
  ok("süresi geçen belge kritik bildirim", t.includes("İbrahim Aydın: Kazıcı yükleyici operatör belgesi süresi doldu"));
  ok("bekleyen izin bildirimi", t.includes("izin talebi onay bekliyor"));
  ok("dünkü rapor eksik bildirimi", dunPazar || t.includes("günlük raporu yazılmadı"));
  ok("menüde bildirim rozeti", Number((await a.p.locator("nav a:has-text('Bildirimler') span").last().textContent()) || 0) >= 2);
  await a.p.click("a:has-text('İK (')");
  await a.p.waitForURL(/k=/);
  ok("kategori filtresi", (await a.p.locator("[data-bildirim]").count()) === (await a.p.locator("[data-bildirim='İK']").count()));
  // Belge yenilenince bildirim kalkar
  sql(`update personel_belgeleri set "gecerlilikBitis"='${gun(400)}' where ad='Kazıcı yükleyici operatör belgesi'`);
  await a.p.reload();
  ok("belge yenilenince bildirim kalkar", !(await metin(a.p)).includes("operatör belgesi süresi doldu"));

  console.log("3) Yönetici paneli");
  const gm = await giris("gm@firma.local");
  t = await metin(gm.p);
  ok("yönetici özeti görünüyor", (await gm.p.locator("section[aria-label='Yönetici özeti']").count()) === 1);
  ok("bugün sahada 4 kişi", t.includes("4 kişi"));
  ok("nakit 2.550.000", t.includes("2.550.000,00"));
  ok("30 günlük beklenen kalemler (çek, fatura)", t.includes("AB-0045871") && t.includes("AHB2026000123"));
  const satir = gm.p.locator("tr[data-panel-proje='DEMO-01']");
  ok("DEMO-01 satırı", (await satir.count()) === 1);
  ok("dünkü rapor durumu", dunPazar ? (await satir.textContent()).includes("Pazar") : (await satir.textContent()).includes("Yazılmadı"));
  await gm.p.screenshot({ path: `${SHOTS}/yonetici-paneli.png`, fullPage: true });

  console.log("4) Dış API");
  await a.p.goto(B + "/yonetim/api");
  await a.p.fill("input[name=ad]", "Logo aktarımı");
  await a.p.check("input[value='fatura:read']");
  await a.p.check("input[value='proje:read']");
  await a.p.click("text=Anahtar oluştur");
  await a.p.waitForSelector("[data-yeni-anahtar]");
  const anahtar = (await a.p.textContent("[data-yeni-anahtar]")).trim();
  ok("anahtar bir kez gösterildi", anahtar.startsWith("klb_") && sql("select count(*) from api_anahtarlari where \"anahtarHash\" is not null") === "1");
  ok("veritabanında düz anahtar yok", sql(`select count(*) from api_anahtarlari where "anahtarHash"='${anahtar}' or "onEk"='${anahtar}'`) === "0");
  const api = (yol, k = anahtar) => a.ctx.request.get(B + yol, { headers: k ? { Authorization: `Bearer ${k}` } : {} });
  let r = await api("/api/v1/faturalar");
  let j = await r.json();
  ok("faturalar: 1 kayıt, kalemleriyle", r.status() === 200 && j.veri.length === 1 && j.veri[0].faturaNo === "AHB2026000123" && j.veri[0].kalemler.length === 1 && j.veri[0].toplamTutar === "222000");
  r = await api("/api/v1/cariler");
  ok("kapsam dışı kaynak 403", r.status() === 403);
  r = await api("/api/v1/projeler", null);
  ok("anahtarsız 401", r.status() === 401);
  r = await api("/api/v1/projeler", "klb_yanlisanahtar1234567890abcd");
  ok("yanlış anahtar 401", r.status() === 401);
  r = await api("/api/v1/yok");
  ok("bilinmeyen kaynak 404", r.status() === 404);
  // Sayfalama: limit=1 ile tüm projeleri sayfa sayfa gez
  sql(`insert into projeler (id,kod,ad,durum,"updatedAt") values (gen_random_uuid(),'API-02','API Test Projesi','DEVAM_EDIYOR',now())`);
  r = await api("/api/v1/projeler?limit=1");
  j = await r.json();
  ok("sayfalama: limit=1 → sonraki var", j.veri.length === 1 && j.sonraki);
  const gorulen = new Set(j.veri.map((x) => x.id));
  for (let s = j.sonraki, n = 0; s && n < 20; n++) { const jj = await (await api(`/api/v1/projeler?limit=1&sonra=${s}`)).json(); jj.veri.forEach((x) => gorulen.add(x.id)); s = jj.sonraki; }
  ok("tüm sayfalar gezildi, tekrar yok", gorulen.size === Number(sql("select count(*) from projeler where \"deletedAt\" is null")));
  await a.p.reload();
  ok("son kullanım yazıldı", !(await a.p.locator("tr[data-api-anahtar='Logo aktarımı']").textContent()).includes("—"));
  await a.p.locator("tr[data-api-anahtar='Logo aktarımı'] button:has-text('İptal et')").click();
  await a.p.waitForTimeout(1200);
  r = await api("/api/v1/faturalar");
  ok("iptal edilen anahtar 401", r.status() === 401);

  console.log("5) Yetki ve mobil");
  const sef = await (async () => {
    await a.p.goto(B + "/yonetim/kullanicilar");
    await a.p.click("text=Yeni Kullanıcı");
    const g = a.p.locator("details[open] form").first();
    await g.locator("input[name=adSoyad]").fill("Şef Ali");
    await g.locator("input[name=eposta]").fill("sef@firma.local");
    await g.locator("select[name=roleId]").selectOption({ label: "Şantiye Şefi" });
    await g.locator("input[name=sifre]").fill("Sifre12345");
    await g.locator("button[type=submit]").click();
    await mesaj(a.p);
    return giris("sef@firma.local");
  })();
  ok("şef ana sayfasında yönetici özeti yok", (await sef.p.locator("section[aria-label='Yönetici özeti']").count()) === 0);
  const r2 = await sef.p.goto(B + "/yonetim/api");
  ok("şef API sayfasını göremez", r2.status() === 404 || r2.status() === 403 || (await sef.p.locator("text=Anahtar oluştur").count()) === 0);
  const wd = await sef.ctx.request.get(B + `/api/gunluk-rapor?projeId=${proje}&tarih=${bugun}`);
  ok("projeye üye olmayan şef Word alamaz", wd.status() === 403);
  await gm.p.goto(B + "/");
  await gm.p.setViewportSize({ width: 390, height: 844 });
  await gm.p.screenshot({ path: `${SHOTS}/yonetici-mobil.png`, fullPage: true });
  ok("mobilde yatay taşma yok", await gm.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

  await browser.close();
  console.log(`\n${gecen} geçti, ${kalan} kaldı`);
  process.exit(kalan ? 1 : 0);
})().catch(async (e) => { console.error(e); await browser?.close(); process.exit(1); });
