/**
 * Kurulum verisi: sistem rolleri, ilk admin, meslekler, şirket ayarları.
 *   npm run seed            → zorunlu veri
 *   npm run seed -- --demo  → + demo proje, cariler, poz kütüphanesi, keşif
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { SISTEM_ROLLERI, SURUM_YETKI_EKLERI } from "../src/modules/yetki/katalog";
import { sahaGirisleriniStogaAktar } from "../src/modules/stok/aktar";
import { gunNo, gunTarih, planla } from "../src/modules/program/hesap";
import { ayEkle, kdvHesapla, odemePlani } from "../src/modules/satis/hesap";

const prisma = new PrismaClient();
const DEMO = process.argv.includes("--demo");

async function main() {
  for (const [kod, r] of Object.entries(SISTEM_ROLLERI)) {
    await prisma.role.upsert({
      where: { kod },
      create: { kod, ad: r.ad, yetkiler: r.yetkiler, sistemRolu: true },
      // Admin her zaman tüm yetkilere sahip; diğer rollerde müşterinin değişikliği korunur
      update: kod === "ADMIN" ? { yetkiler: r.yetkiler } : {},
    });
  }
  // Yeni sürüm yetkilerini mevcut sistem rollerine bir kez ekle
  const ayarlar = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  const uygulanan = new Set(ayarlar?.uygulananYetkiSurumleri ?? []);
  for (const [surum, yetkiler] of Object.entries(SURUM_YETKI_EKLERI)) {
    if (uygulanan.has(surum)) continue;
    for (const [kod, r] of Object.entries(SISTEM_ROLLERI)) {
      const rol = await prisma.role.findUnique({ where: { kod } });
      const eklenecek = yetkiler.filter((y) => r.yetkiler.includes(y) && !rol?.yetkiler.includes(y));
      if (rol && eklenecek.length) await prisma.role.update({ where: { kod }, data: { yetkiler: [...rol.yetkiler, ...eklenecek] } });
    }
    uygulanan.add(surum);
  }

  const admin = await prisma.role.findUniqueOrThrow({ where: { kod: "ADMIN" } });

  // Varsayılan onay kuralları (yalnızca hiç kural yoksa)
  if ((await prisma.onayRotasi.count()) === 0) {
    const rol = async (kod: string) => (await prisma.role.findUniqueOrThrow({ where: { kod } })).id;
    await prisma.onayRotasi.create({
      data: { ad: "Satın alma talebi onayı", belgeTipi: "SATIN_ALMA_TALEBI", adimlar: { create: [{ sira: 1, roleId: await rol("SANTIYE_SEFI") }, { sira: 2, roleId: await rol("PROJE_MUDURU") }] } },
    });
    await prisma.onayRotasi.create({
      data: { ad: "Sipariş onayı", belgeTipi: "SIPARIS", adimlar: { create: [{ sira: 1, roleId: await rol("PROJE_MUDURU"), limitTutar: 250000 }, { sira: 2, roleId: await rol("GENEL_MUDUR") }] } },
    });
    console.log("✔ Varsayılan onay kuralları: talep (Şantiye Şefi → Proje Müdürü), sipariş (Proje Müdürü ≤ 250.000 ₺ → Genel Müdür)");
  }

  // Sözleşme ve hakediş kuralları (bu belge tipi için kural yoksa; eski kurulumlara da eklenir)
  {
    const rol = async (kod: string) => (await prisma.role.findUniqueOrThrow({ where: { kod } })).id;
    if (!(await prisma.onayRotasi.count({ where: { belgeTipi: "SOZLESME" } }))) {
      await prisma.onayRotasi.create({ data: { ad: "Sözleşme onayı", belgeTipi: "SOZLESME", adimlar: { create: [{ sira: 1, roleId: await rol("GENEL_MUDUR") }] } } });
    }
    if (!(await prisma.onayRotasi.count({ where: { belgeTipi: "HAKEDIS" } }))) {
      await prisma.onayRotasi.create({ data: { ad: "Hakediş onayı", belgeTipi: "HAKEDIS", adimlar: { create: [{ sira: 1, roleId: await rol("PROJE_MUDURU"), limitTutar: 500000 }, { sira: 2, roleId: await rol("GENEL_MUDUR") }] } } });
      console.log("✔ Onay kuralları: sözleşme (Genel Müdür), hakediş (Proje Müdürü ≤ 500.000 ₺ → Genel Müdür)");
    }
  }

  const eposta = (process.env.ADMIN_EPOSTA ?? "admin@firma.local").toLowerCase();
  const sifre = process.env.ADMIN_SIFRE ?? "Admin12345";
  const varMi = await prisma.user.findUnique({ where: { eposta } });
  if (!varMi) {
    await prisma.user.create({ data: { eposta, adSoyad: "Sistem Yöneticisi", roleId: admin.id, sifreHash: await hash(sifre, { memoryCost: 19456, timeCost: 2, parallelism: 1 }) } });
    console.log(`✔ Admin oluşturuldu: ${eposta}${process.env.NODE_ENV === "production" ? "" : ` / ${sifre}`}  (ilk girişte şifreyi değiştirin)`);
  }

  await prisma.sirketAyarlari.upsert({
    where: { id: 1 },
    create: { id: 1, unvan: process.env.SIRKET_UNVANI ?? "Firma Adı İnşaat A.Ş.", uygulananYetkiSurumleri: [...uygulanan] },
    update: { uygulananYetkiSurumleri: [...uygulanan] },
  });

  for (const ad of ["Kalıpçı", "Demirci", "Duvarcı", "Sıvacı", "Düz İşçi", "Formen", "Operatör", "Elektrikçi", "Tesisatçı", "Boyacı", "Seramikçi", "İskeleci", "Kaynakçı", "Şoför"]) {
    await prisma.meslek.upsert({ where: { ad }, create: { ad, varsayilanBilesen: ad === "Operatör" ? "MAKINE" : "ISCILIK" }, update: {} });
  }

  if (DEMO) await demo();
  // Sürüm güncellemesi: stok modülünden önce girilmiş demir/bims kayıtları şantiye deposuna işlenir
  const aktarilan = await sahaGirisleriniStogaAktar(prisma);
  if (aktarilan) console.log(`✔ ${aktarilan} saha malzeme girişi stoğa aktarıldı.`);
  if (DEMO) await demoDepo();
}

/** Depo demo: merkez depo ve oradaki genel malzemeler (şantiyeye transfer denemesi için) */
async function demoDepo() {
  if (await prisma.depo.findUnique({ where: { kod: "MERKEZ" } })) return;
  const depo = await prisma.depo.create({ data: { kod: "MERKEZ", ad: "Merkez Depo (Tuzla)" } });
  const grup = await prisma.malzemeGrubu.upsert({ where: { ad: "Yalıtım ve İskele" }, create: { ad: "Yalıtım ve İskele" }, update: {} });
  const kart = (kod: string, ad: string, birim: "M2" | "ADET" | "KG") => prisma.malzeme.upsert({ where: { kod }, create: { kod, ad, grupId: grup.id, birim }, update: {} });
  const membran = await kart("YLT-001", "Bitümlü membran 3 mm", "M2");
  const boru = await kart("ISK-001", "İskele borusu 3 m", "ADET");
  const kelepce = await kart("ISK-002", "İskele kelepçesi", "ADET");
  const t = new Date(); t.setUTCHours(0, 0, 0, 0);
  const once = new Date(t.getTime() - 20 * 86_400_000);
  await prisma.stokHareketi.createMany({
    data: [
      { depoId: depo.id, malzemeId: membran.id, tip: "GIRIS", tarih: once, miktar: 1200, birimMaliyet: 145, kaynakTipi: "MANUEL", aciklama: "Açılış stoku" },
      { depoId: depo.id, malzemeId: boru.id, tip: "GIRIS", tarih: once, miktar: 800, birimMaliyet: 310, kaynakTipi: "MANUEL", aciklama: "Açılış stoku" },
      { depoId: depo.id, malzemeId: kelepce.id, tip: "GIRIS", tarih: once, miktar: 2500, birimMaliyet: 42, kaynakTipi: "MANUEL", aciklama: "Açılış stoku" },
    ],
  });
  console.log("✔ Demo merkez depo ve stok.");
}

async function demo() {
  if (await prisma.proje.findUnique({ where: { kod: "DEMO-01" } })) {
    await demoTeklif();
    await demoSaha();
    await demoSozlesme();
    await demoFinans();
    await demoIk();
    await demoIsProgrami();
    await demoSatis();
    return console.log("• Demo veri zaten var.");
  }
  const [isveren, beton, demir, taseron] = await Promise.all([
    prisma.cari.create({ data: { kod: "120.01.001", unvan: "Örnek Yapı Kooperatifi", tipler: ["ISVEREN"], vergiNo: "1234567890" } }),
    prisma.cari.create({ data: { kod: "320.01.001", unvan: "Akdeniz Hazır Beton Ltd.", tipler: ["TEDARIKCI"] } }),
    prisma.cari.create({ data: { kod: "320.01.002", unvan: "Çelik Demir Ticaret A.Ş.", tipler: ["TEDARIKCI"] } }),
    prisma.cari.create({ data: { kod: "320.02.001", unvan: "Usta Kaba İnşaat Taşeronluk", tipler: ["TASERON"] } }),
  ]);
  void beton; void demir; void taseron;

  const kut = await prisma.pozKutuphanesi.create({ data: { ad: "Firma Birim Fiyatları 2026", yil: 2026 } });
  const pozlar = [
    ["15.150.1005", "C30/37 hazır beton dökülmesi (pompalı)", "M3", 1800, 250, 0, 300],
    ["15.160.1003", "Ø8-Ø12 nervürlü betonarme çeliği (kesme, bükme, yerleştirme)", "TON", 24500, 0, 4000, 0],
    ["15.160.1004", "Ø14-Ø32 nervürlü betonarme çeliği (kesme, bükme, yerleştirme)", "TON", 24000, 0, 3500, 0],
    ["15.180.1003", "Plywood ile düz yüzeyli betonarme kalıbı", "M2", 180, 0, 320, 0],
    ["FRM-BIMS-19", "19'luk bims blok ile duvar örülmesi", "M2", 260, 0, 160, 0],
    ["FRM-BIMS-13", "13.5'luk bims blok ile duvar örülmesi", "M2", 210, 0, 150, 0],
    ["15.275.1101", "Kaba ve ince sıva (iç cephe)", "M2", 95, 0, 140, 0],
    ["FRM-HAFR", "Kazı (makineli, her derinlikte)", "M3", 0, 0, 0, 120],
  ] as const;
  const pozMap: Record<string, string> = {};
  for (const [pozNo, tanim, birim, m, i, t, mk] of pozlar) {
    const p = await prisma.poz.create({ data: { kutuphaneId: kut.id, pozNo, tanim, birim, malzemeFiyat: m, iscilikFiyat: i, taseronFiyat: t, makineFiyat: mk, birimFiyat: m + i + t + mk } });
    pozMap[pozNo] = p.id;
  }

  const proje = await prisma.proje.create({
    data: { kod: "DEMO-01", ad: "Demo Konut Projesi – A Blok", isverenCariId: isveren.id, il: "İstanbul", ilce: "Kartal", baslangic: new Date("2026-03-01"), planlananBitis: new Date("2027-09-30") },
  });
  const kesif = await prisma.kesif.create({ data: { projeId: proje.id, ad: "Kaba İnşaat Keşfi" } });
  const rev = await prisma.kesifRevizyonu.create({ data: { kesifId: kesif.id, revizyonNo: 0, aciklama: "Sözleşme keşfi" } });

  const grup = (siraNo: number, tanim: string, parentId?: string) =>
    prisma.kesifKalemi.create({ data: { revizyonId: rev.id, parentId, siraNo, grup: true, tanim, birim: "GOTURU", miktar: 0, birimFiyat: 0, tutar: 0 } });
  const kalem = async (parentId: string, siraNo: number, pozNo: string, miktar: number) => {
    const p = await prisma.poz.findUniqueOrThrow({ where: { id: pozMap[pozNo] } });
    await prisma.kesifKalemi.create({
      data: {
        revizyonId: rev.id, parentId, siraNo, pozId: p.id, pozNo, tanim: p.tanim, birim: p.birim, miktar,
        malzemeBirimFiyat: p.malzemeFiyat, iscilikBirimFiyat: p.iscilikFiyat, taseronBirimFiyat: p.taseronFiyat, makineBirimFiyat: p.makineFiyat,
        birimFiyat: p.birimFiyat, tutar: p.birimFiyat.mul(miktar).toDecimalPlaces(2),
      },
    });
  };
  const hafriyat = await grup(1, "Hafriyat");
  await kalem(hafriyat.id, 1, "FRM-HAFR", 4200);
  const betonarme = await grup(2, "Betonarme");
  await kalem(betonarme.id, 1, "15.180.1003", 9800);
  await kalem(betonarme.id, 2, "15.150.1005", 2350);
  await kalem(betonarme.id, 3, "15.160.1003", 85);
  await kalem(betonarme.id, 4, "15.160.1004", 190);
  const duvar = await grup(3, "Duvar ve Sıva");
  await kalem(duvar.id, 1, "FRM-BIMS-19", 3600);
  await kalem(duvar.id, 2, "FRM-BIMS-13", 2100);
  await kalem(duvar.id, 3, "15.275.1101", 11500);
  await prisma.kesifRevizyonu.update({ where: { id: rev.id }, data: { durum: "ONAYLANDI", gecerliButce: true, onaylanmaTarihi: new Date() } });
  console.log("✔ Demo proje, cariler, poz kütüphanesi ve onaylı keşif (Rev-0) oluşturuldu.");
  await demoTeklif();
  await demoSaha();
  await demoSozlesme();
  await demoFinans();
  await demoIk();
  await demoIsProgrami();
  await demoSatis();
}

/** İş programı demo: özet başlıklar, keşfe bağlı iş kalemleri, bağımlılıklar ve geçmiş ilerleme kayıtları */
/** Satış demo: A Blok bağımsız bölümleri (8 kat × 3 daire + 2 dükkân), bir satış ve bir rezervasyon (tahsilat yok) */
async function demoSatis() {
  const proje = await prisma.proje.findUnique({ where: { kod: "DEMO-01" } });
  if (!proje || (await prisma.bagimsizBolum.count({ where: { projeId: proje.id } }))) return;
  const bolumler: Prisma.BagimsizBolumCreateManyInput[] = [
    { projeId: proje.id, kod: "A-D1", blok: "A", kat: "Zemin", katSira: 0, no: "D1", tip: "DUKKAN", brutM2: 145, netM2: 128, cephe: "Cadde", listeFiyati: 9_800_000 },
    { projeId: proje.id, kod: "A-D2", blok: "A", kat: "Zemin", katSira: 0, no: "D2", tip: "DUKKAN", brutM2: 110, netM2: 96, cephe: "Cadde", listeFiyati: 7_600_000 },
  ];
  const tipler = [["3+1", 145, 122, "Güney"], ["2+1", 105, 88, "Doğu"], ["3+1", 150, 126, "Batı"]] as const;
  let no = 1;
  for (let kat = 1; kat <= 8; kat++) for (const [oda, brut, net, cephe] of tipler) {
    const fiyat = Math.round((brut * 52_000 * (1 + (kat - 1) * 0.015)) / 10_000) * 10_000;
    bolumler.push({ projeId: proje.id, kod: `A-${no}`, blok: "A", kat: String(kat), katSira: kat, no: String(no), tip: "DAIRE", odaSayisi: oda, brutM2: brut, netM2: net, cephe, listeFiyati: fiyat, durum: kat === 8 && no % 3 === 0 ? "ARSA_SAHIBI" : "SATISTA" });
    no++;
  }
  await prisma.bagimsizBolum.createMany({ data: bolumler });
  const admin = await prisma.user.findFirst({ where: { eposta: "admin@firma.local" } });
  const bugun = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const satislar = [
    { kod: "A-5", unvan: "Mehmet Kaya", tel: "0532 410 22 18", durum: "SATILDI" as const, fiyat: 7_900_000, pesinat: 2_000_000, taksit: 24 },
    { kod: "A-11", unvan: "Zeynep Arslan", tel: "0544 908 31 60", durum: "REZERVE" as const, fiyat: 5_800_000, pesinat: 250_000, taksit: 12 },
  ];
  let sira = 1;
  for (const x of satislar) {
    const b = await prisma.bagimsizBolum.findUniqueOrThrow({ where: { projeId_kod: { projeId: proje.id, kod: x.kod } } });
    const c = await prisma.cari.create({ data: { kod: `MUS-${String(sira).padStart(4, "0")}`, unvan: x.unvan, tipler: ["MUSTERI"], telefon: x.tel } });
    const { fiyat, kdv, toplam } = kdvHesapla(x.fiyat, 1);
    const plan = odemePlani({ toplam, pesinat: x.pesinat, pesinatTarihi: bugun, taksitSayisi: x.taksit, ilkVade: ayEkle(bugun, 1), periyotAy: 1, araOdemeler: [], kredi: null });
    await prisma.bolumSatisi.create({
      data: {
        no: `ST-${bugun.getUTCFullYear()}-${String(sira).padStart(4, "0")}`, bolumId: b.id, cariId: c.id, tarih: bugun, durum: x.durum, satisFiyati: fiyat, kdvOrani: 1, kdvTutari: kdv, toplamTutar: toplam,
        rezervasyonBitis: x.durum === "REZERVE" ? new Date(bugun.getTime() + 7 * 86_400_000) : null, olusturanId: admin?.id ?? null,
        taksitler: { create: plan.map((p, i) => ({ siraNo: i + 1, tur: p.tur, vadeTarihi: p.vade, tutar: p.tutar, aciklama: p.aciklama ?? null })) },
      },
    });
    await prisma.bagimsizBolum.update({ where: { id: b.id }, data: { durum: x.durum === "SATILDI" ? "SATILDI" : "REZERVE" } });
    sira++;
  }
  console.log(`✔ Demo satış: ${bolumler.length} bağımsız bölüm, 1 satış, 1 rezervasyon.`);
}

async function demoIsProgrami() {
  const proje = await prisma.proje.findUnique({ where: { kod: "DEMO-01" } });
  if (!proje || (await prisma.aktivite.count({ where: { projeId: proje.id } }))) return;
  const kalemler = await prisma.kesifKalemi.findMany({ where: { grup: false, revizyon: { gecerliButce: true, kesif: { projeId: proje.id } } } });
  const kalem = (poz: string) => kalemler.find((k) => k.pozNo === poz)?.id ?? null;
  const T = (s: string) => new Date(`${s}T00:00:00Z`);
  const liste: [string, string, string | null, string | null, number][] = [
    ["A-100", "Kaba inşaat", null, null, 1],
    ["A-110", "Hafriyat", "A-100", "FRM-HAFR", 25],
    ["A-120", "Betonarme kalıbı", "A-100", "15.180.1003", 120],
    ["A-130", "Donatı Ø8-Ø12", "A-100", "15.160.1003", 110],
    ["A-140", "Donatı Ø14-Ø32", "A-100", "15.160.1004", 110],
    ["A-150", "Beton dökümü", "A-100", "15.150.1005", 120],
    ["A-200", "Duvar ve sıva", null, null, 1],
    ["A-210", "19'luk bims duvar", "A-200", "FRM-BIMS-19", 60],
    ["A-220", "13,5'luk bims duvar", "A-200", "FRM-BIMS-13", 45],
    ["A-230", "İç cephe sıva", "A-200", "15.275.1101", 75],
  ];
  const id = new Map<string, string>();
  let sira = 0;
  for (const [kod, ad, ust, poz, sure] of liste) {
    const a = await prisma.aktivite.create({ data: { projeId: proje.id, kod, ad, parentId: ust ? id.get(ust)! : null, kesifKalemiId: poz ? kalem(poz) : null, planBaslangic: T("2026-03-10"), planBitis: T("2026-03-10"), sureGun: sure, siraNo: ++sira } });
    id.set(kod, a.id);
  }
  const bag: [string, string, "FS" | "SS", number][] = [
    ["A-110", "A-120", "FS", 0], ["A-120", "A-130", "SS", 5], ["A-120", "A-140", "SS", 5], ["A-120", "A-150", "SS", 10],
    ["A-150", "A-210", "FS", -30], ["A-210", "A-220", "SS", 15], ["A-220", "A-230", "FS", 0],
  ];
  for (const [o, s2, tip, g] of bag) await prisma.aktiviteBagimliligi.create({ data: { oncekiId: id.get(o)!, sonrakiId: id.get(s2)!, tip, gecikmeGun: g } });
  // Tarihleri bağımlılıklardan hesapla (uygulamadaki ile aynı hesap)
  const yaprak = liste.filter(([k]) => !liste.some(([, , ust]) => ust === k));
  const sonuc = planla(yaprak.map(([k, , , , sure]) => ({ id: k, bas: gunNo(T("2026-03-10")), sure })), bag.map(([o, s2, tip, g]) => ({ oncekiId: o, sonrakiId: s2, tip, gecikmeGun: g })));
  for (const [k, r] of sonuc) await prisma.aktivite.update({ where: { id: id.get(k)! }, data: { planBaslangic: gunTarih(r.bas), planBitis: gunTarih(r.bit) } });
  for (const ust of ["A-100", "A-200"]) {
    const alt = liste.filter(([, , u]) => u === ust).map(([k]) => sonuc.get(k)!);
    const b = Math.min(...alt.map((x) => x.bas)), e = Math.max(...alt.map((x) => x.bit));
    await prisma.aktivite.update({ where: { id: id.get(ust)! }, data: { planBaslangic: gunTarih(b), planBitis: gunTarih(e), sureGun: e - b + 1 } });
  }
  const ilerleme: [string, string, number][] = [
    ["A-110", "2026-03-25", 50], ["A-110", "2026-04-10", 100],
    ["A-120", "2026-05-15", 30], ["A-120", "2026-07-01", 70], ["A-120", "2026-08-20", 100],
    ["A-130", "2026-05-20", 25], ["A-130", "2026-07-10", 70], ["A-130", "2026-08-15", 100],
    ["A-140", "2026-05-20", 20], ["A-140", "2026-07-10", 65], ["A-140", "2026-08-15", 100],
    ["A-150", "2026-06-15", 40], ["A-150", "2026-09-01", 80], ["A-150", "2026-09-30", 100],
    ["A-210", "2026-09-15", 35], ["A-210", "2026-11-25", 80],
    ["A-220", "2026-10-01", 20], ["A-220", "2026-11-25", 50],
    ["A-230", "2026-12-01", 20],
  ];
  for (const [k, t, y] of ilerleme) await prisma.ilerlemeKaydi.create({ data: { aktiviteId: id.get(k)!, tarih: T(t), fizikselYuzde: y, aciklama: "Demo" } });
  for (const [k] of yaprak) {
    const kayit = ilerleme.filter(([x]) => x === k);
    if (!kayit.length) continue;
    const son = kayit.at(-1)!;
    await prisma.aktivite.update({ where: { id: id.get(k)! }, data: { gercekBaslangic: T(kayit[0][1]), gercekBitis: son[2] >= 100 ? T(son[1]) : null } });
  }
  console.log("✔ Demo iş programı (10 aktivite, 7 bağımlılık) oluşturuldu.");
}

/** İK demo: organizasyon, belge süreleri (biri geçmiş, biri yaklaşan), SGK eksiği, bekleyen izin */
async function demoIk() {
  if (await prisma.orgBirimi.count()) return;
  const proje = await prisma.proje.findUnique({ where: { kod: "DEMO-01" } });
  const kisi = (ad: string) => prisma.personel.findFirst({ where: { adSoyad: ad } });
  const [ahmet, mehmet, hasan, ali, mustafa, ibrahim, veli] = await Promise.all(["Ahmet Yılmaz", "Mehmet Kaya", "Hasan Demir", "Ali Çelik", "Mustafa Şahin", "İbrahim Aydın", "Veli Arslan"].map(kisi));
  if (!proje || !ahmet || !mehmet || !hasan || !ali || !mustafa || !ibrahim || !veli) return;
  const gun = (g: number) => { const t = new Date(); t.setUTCHours(0, 0, 0, 0); return new Date(t.getTime() + g * 86_400_000); };
  const gm = await prisma.orgBirimi.create({ data: { ad: "Genel Müdürlük", siraNo: 0 } });
  await prisma.orgBirimi.create({ data: { ad: "Teknik Ofis", parentId: gm.id, siraNo: 1 } });
  const santiye = await prisma.orgBirimi.create({ data: { ad: "DEMO-01 Şantiye Ekibi", parentId: gm.id, projeId: proje.id, siraNo: 2 } });
  await prisma.personel.update({ where: { id: ahmet.id }, data: { iseGiris: new Date("2019-05-15"), sgkGirisTarihi: new Date("2019-05-15"), dogumTarihi: new Date("1982-04-10"), orgBirimiId: santiye.id } });
  for (const k of [mehmet, hasan, ali, ibrahim]) await prisma.personel.update({ where: { id: k.id }, data: { sgkGirisTarihi: k.iseGiris, orgBirimiId: santiye.id, yoneticiPersonelId: ahmet.id } });
  await prisma.personel.update({ where: { id: mustafa.id }, data: { orgBirimiId: santiye.id, yoneticiPersonelId: ahmet.id } });
  await prisma.personelBelgesi.createMany({
    data: [
      { personelId: ahmet.id, tur: "ISG_EGITIMI", ad: "Temel İSG eğitimi (16 saat)", verilisTarihi: gun(-353), gecerlilikBitis: gun(12) },
      { personelId: ibrahim.id, tur: "OPERATOR_BELGESI", ad: "Kazıcı yükleyici operatör belgesi", belgeNo: "OPR-55821", verilisTarihi: gun(-1830), gecerlilikBitis: gun(-5) },
      { personelId: mehmet.id, tur: "SAGLIK_RAPORU", ad: "İşe giriş sağlık raporu", verilisTarihi: gun(-160), gecerlilikBitis: gun(200) },
      { personelId: veli.id, tur: "MESLEKI_YETERLILIK", ad: "Duvarcı MYK belgesi", belgeNo: "MYK-12/3344", verilisTarihi: gun(-400), gecerlilikBitis: gun(25) },
    ],
  });
  await prisma.izinKaydi.create({ data: { personelId: mehmet.id, tur: "MAZERET", baslangic: gun(3), bitis: gun(4), gun: 2, durum: "ONAYDA", aciklama: "Düğün" } });
  await prisma.izinKaydi.create({ data: { personelId: ahmet.id, tur: "YILLIK", baslangic: new Date("2026-08-03"), bitis: new Date("2026-08-15"), gun: 11, durum: "ONAYLANDI" } });
  console.log("✔ Demo İK: organizasyon, belgeler, izinler.");
}

/** Finans demo: banka hesabı, kasa, alınan çek, verilen teminat mektubu, vadeli alış faturası */
async function demoFinans() {
  if (await prisma.bankaHesabi.count()) return;
  const proje = await prisma.proje.findUnique({ where: { kod: "DEMO-01" } });
  const isveren = await prisma.cari.findFirst({ where: { tipler: { has: "ISVEREN" } } });
  const beton = await prisma.cari.findFirst({ where: { unvan: { contains: "Beton" } } });
  if (!proje || !isveren || !beton) return;
  const gun = (g: number) => { const t = new Date(); t.setUTCHours(0, 0, 0, 0); return new Date(t.getTime() + g * 86_400_000); };
  const banka = await prisma.bankaHesabi.create({ data: { ad: "Ziraat TL Ticari", banka: "Ziraat Bankası", sube: "Kartal", paraBirimi: "TRY", acilisBakiyesi: 2_500_000, muhasebeKodu: "102.01.001" } });
  await prisma.kasa.create({ data: { ad: "Şantiye Kasası", projeId: proje.id, acilisBakiyesi: 50_000, muhasebeKodu: "100.01.002" } });
  await prisma.cekSenet.create({ data: { tur: "CEK", yon: "GELIR", no: "AB-0045871", banka: "İş Bankası", cariId: isveren.id, projeId: proje.id, duzenleme: gun(-5), vade: gun(25), tutar: 1_200_000, aciklama: "Avans çeki" } });
  await prisma.teminatMektubu.create({ data: { yon: "VERILEN", tur: "KESIN", mektupNo: "TM-2026-118", banka: "Ziraat Bankası", bankaHesabiId: banka.id, cariId: isveren.id, projeId: proje.id, tutar: 3_500_000, duzenlemeTarihi: gun(-60), vadeTarihi: gun(45), komisyonOrani: 2.5 } });
  await prisma.fatura.create({
    data: {
      faturaNo: "AHB2026000123", yon: "ALIS", tarih: gun(-10), vadeTarihi: gun(20), cariId: beton.id, projeId: proje.id, tutar: 185_000, kdvTutari: 37_000, toplamTutar: 222_000,
      kalemler: { create: [{ siraNo: 1, tanim: "C30/37 hazır beton", birim: "M3", miktar: 50, birimFiyat: 3_700, kdvOrani: 20, tutar: 185_000, kdvTutari: 37_000 }] },
    },
  });
  console.log("✔ Demo finans: banka hesabı, kasa, alınan çek, teminat mektubu, alış faturası.");
}

/** Sözleşme demo: onaylı taşeron sözleşmesi, avans ve yeşil defter metrajları (hakediş kullanıcı hazırlar) */
async function demoSozlesme() {
  const proje = await prisma.proje.findUnique({ where: { kod: "DEMO-01" } });
  if (!proje || (await prisma.sozlesme.count({ where: { projeId: proje.id } }))) return;
  const taseron = await prisma.cari.findFirstOrThrow({ where: { tipler: { has: "TASERON" } } });
  const kk = await prisma.kesifKalemi.findMany({ where: { grup: false, taseronBirimFiyat: { gt: 0 }, revizyon: { gecerliButce: true, kesif: { projeId: proje.id } } }, orderBy: [{ siraNo: "asc" }] });
  if (!kk.length) return;
  const yil = new Date().getFullYear();
  const s = await prisma.sozlesme.create({
    data: {
      no: `SZ-${yil}-0001`, projeId: proje.id, cariId: taseron.id, tip: "TASERON", konu: "Kaba inşaat işçiliği (kalıp, demir, beton, duvar)",
      imzaTarihi: new Date("2026-03-05"), baslangic: new Date("2026-03-10"), bitis: new Date("2027-03-31"), sozlesmeBedeli: 0,
      kdvOrani: 20, teminatOrani: 5, avansMahsupOrani: 10, stopajOrani: 0, tevkifatOrani: "4/10", durum: "ONAYLANDI",
      kalemler: { create: kk.map((k, i) => ({ siraNo: i + 1, pozNo: k.pozNo, tanim: k.tanim, birim: k.birim, miktar: k.miktar, birimFiyat: k.taseronBirimFiyat, tutar: k.taseronBirimFiyat.mul(k.miktar).toDecimalPlaces(2), kesifKalemiId: k.id })) },
    },
    include: { kalemler: { orderBy: { siraNo: "asc" } } },
  });
  const bedel = s.kalemler.reduce((t, k) => t.add(k.tutar), new Prisma.Decimal(0));
  await prisma.sozlesme.update({ where: { id: s.id }, data: { sozlesmeBedeli: bedel } });
  await prisma.avans.create({ data: { sozlesmeId: s.id, yon: "VERILEN", tarih: new Date("2026-03-12"), tutar: bedel.mul(0.1).toDecimalPlaces(0), aciklama: "Sözleşme avansı (%10)" } });
  const metraj: [number, string, number][] = [[0, "Bodrum kat", 0.12], [0, "Zemin kat", 0.1], [1, "Temel + bodrum", 0.15], [2, "Bodrum kat", 0.2]];
  for (const [i, mahal, oran] of metraj) {
    const k = s.kalemler[i];
    if (!k) continue;
    await prisma.yesilDefterKaydi.create({ data: { sozlesmeKalemiId: k.id, tarih: new Date("2026-04-20"), mahal, aciklama: "Demo metraj", miktar: k.miktar.mul(oran).toDecimalPlaces(3) } });
  }
  console.log(`✔ Demo taşeron sözleşmesi (${s.no}), avans ve yeşil defter oluşturuldu.`);
}

/** Saha demo: kadrolu ve taşeron personeli, ekipmanlar */
async function demoSaha() {
  await demoDuvarMalzemeleri();
  if (await prisma.personel.count()) return;
  const meslek = async (ad: string) => (await prisma.meslek.findUniqueOrThrow({ where: { ad } })).id;
  const taseron = await prisma.cari.findFirstOrThrow({ where: { tipler: { has: "TASERON" } } });
  const tedarikci = await prisma.cari.findFirstOrThrow({ where: { tipler: { has: "TEDARIKCI" } } });
  const giris = new Date("2026-03-01");
  const kisiler: [string, string, "GUNLUK" | "SAATLIK" | "AYLIK", number, string | null][] = [
    ["Ahmet Yılmaz", "Formen", "AYLIK", 65000, null],
    ["Mehmet Kaya", "Kalıpçı", "GUNLUK", 2200, null],
    ["Hasan Demir", "Kalıpçı", "GUNLUK", 2200, null],
    ["Ali Çelik", "Demirci", "GUNLUK", 2300, null],
    ["Mustafa Şahin", "Düz İşçi", "GUNLUK", 1600, null],
    ["İbrahim Aydın", "Operatör", "SAATLIK", 260, null],
    ["Veli Arslan", "Duvarcı", "GUNLUK", 2100, taseron.id],
    ["Osman Koç", "Duvarcı", "GUNLUK", 2100, taseron.id],
    ["Yusuf Kurt", "Düz İşçi", "GUNLUK", 1500, taseron.id],
  ];
  for (const [adSoyad, m, ucretTipi, ucret, taseronCariId] of kisiler) {
    await prisma.personel.create({
      data: {
        adSoyad, meslekId: await meslek(m), ucretTipi, taseronCariId, iseGiris: giris,
        gunlukUcret: ucretTipi === "GUNLUK" ? ucret : null, saatlikUcret: ucretTipi === "SAATLIK" ? ucret : null, aylikUcret: ucretTipi === "AYLIK" ? ucret : null,
        yakaTipi: m === "Formen" ? "BEYAZ_YAKA" : "MAVI_YAKA",
      },
    });
  }
  await prisma.ekipman.createMany({
    data: [
      { kod: "EKP-001", ad: "JCB 3CX kazıcı yükleyici", tur: "Kazıcı yükleyici (JCB)", plakaSeriNo: "34 ABC 123", sahiplik: "KIRALIK", cariId: tedarikci.id, birim: "SAAT", birimFiyat: 1500 },
      { kod: "EKP-002", ad: "Potain kule vinç", tur: "Kule vinç", sahiplik: "KIRALIK", cariId: tedarikci.id, birim: "AY", birimFiyat: 180000 },
      { kod: "EKP-003", ad: "Damperli kamyon", tur: "Damperli kamyon", plakaSeriNo: "34 KMN 45", sahiplik: "TASERON", cariId: taseron.id, birim: "SEFER", birimFiyat: 850 },
    ],
  });
  console.log("✔ Demo personel (9) ve ekipman (3) oluşturuldu.");
  await demoDuvarMalzemeleri();
}

/** Teklif aşamasındaki ikinci demo proje: keşif (teklif maliyeti) + dolaylı maliyet planı */
async function demoTeklif() {
  if (await prisma.proje.findUnique({ where: { kod: "DEMO-02" } })) return;
  const isveren = await prisma.cari.findFirstOrThrow({ where: { tipler: { has: "ISVEREN" } } });
  const kut = await prisma.pozKutuphanesi.findFirstOrThrow({ orderBy: { ad: "asc" } });
  const poz = async (pozNo: string) => prisma.poz.findFirstOrThrow({ where: { kutuphaneId: kut.id, pozNo } });
  const proje = await prisma.proje.create({
    data: { kod: "DEMO-02", ad: "Demo Okul Binası (Teklif)", durum: "TEKLIF", isverenCariId: isveren.id, il: "Ankara", ilce: "Çankaya", planlananBitis: new Date("2028-06-30") },
  });
  const kesif = await prisma.kesif.create({ data: { projeId: proje.id, ad: "Teklif Keşfi" } });
  const rev = await prisma.kesifRevizyonu.create({ data: { kesifId: kesif.id, revizyonNo: 0, asama: "TEKLIF", aciklama: "İhale dosyası metrajı" } });
  const grup = await prisma.kesifKalemi.create({ data: { revizyonId: rev.id, siraNo: 1, grup: true, tanim: "Kaba İnşaat", birim: "GOTURU", miktar: 0, birimFiyat: 0, tutar: 0 } });
  let sira = 1;
  for (const [pozNo, miktar] of [["FRM-HAFR", 2600], ["15.180.1003", 6400], ["15.150.1005", 1450], ["15.160.1003", 55], ["15.160.1004", 120], ["FRM-BIMS-19", 2300]] as const) {
    const p = await poz(pozNo);
    await prisma.kesifKalemi.create({
      data: {
        revizyonId: rev.id, parentId: grup.id, siraNo: sira++, pozId: p.id, pozNo, tanim: p.tanim, birim: p.birim, miktar,
        malzemeBirimFiyat: p.malzemeFiyat, iscilikBirimFiyat: p.iscilikFiyat, taseronBirimFiyat: p.taseronFiyat, makineBirimFiyat: p.makineFiyat,
        birimFiyat: p.birimFiyat, tutar: p.birimFiyat.mul(miktar).toDecimalPlaces(2),
      },
    });
  }
  await prisma.dolayliMaliyetPlani.create({
    data: {
      projeId: proje.id, revizyonNo: 0, asama: "TEKLIF", sureAy: 16, aciklama: "Teklif için şantiye giderleri",
      kalemler: {
        create: [
          { siraNo: 1, kategori: "SANTIYE_PERSONELI", tanim: "Şantiye şefi (SGK dahil)", hesapTipi: "AYLIK", aylikTutar: 95000 },
          { siraNo: 2, kategori: "SANTIYE_PERSONELI", tanim: "Saha mühendisi (SGK dahil)", hesapTipi: "AYLIK", aylikTutar: 70000 },
          { siraNo: 3, kategori: "SANTIYE_KURULUM", tanim: "Konteyner, çit, yemekhane kurulumu", hesapTipi: "GOTURU", tutar: 450000 },
          { siraNo: 4, kategori: "ENERJI_SU_ILETISIM", tanim: "Şantiye elektrik ve su", hesapTipi: "AYLIK", aylikTutar: 18000 },
          { siraNo: 5, kategori: "TEMINAT_FINANSMAN", tanim: "Kesin teminat mektubu komisyonu", hesapTipi: "ORAN", oran: 0.6 },
          { siraNo: 6, kategori: "SIGORTA", tanim: "İnşaat all-risk sigortası", hesapTipi: "ORAN", oran: 0.25 },
        ],
      },
    },
  });
  console.log("✔ Teklif aşamasında demo proje (DEMO-02) oluşturuldu.");
}

main().finally(() => prisma.$disconnect());

/** Bims / tuğla / gazbeton kartları (palet içeriği ve m² sarfiyatı ile) */
async function demoDuvarMalzemeleri() {
  const grup = await prisma.malzemeGrubu.upsert({ where: { ad: "Duvar Malzemeleri" }, create: { ad: "Duvar Malzemeleri" }, update: {} });
  const liste: [string, string, number, number][] = [
    ["DUV-BIMS-19", "Bims blok 19'luk", 120, 10],
    ["DUV-BIMS-13", "Bims blok 13,5'luk", 160, 10],
    ["DUV-BIMS-10", "Bims blok 10'luk", 200, 10],
    ["DUV-TUG-85", "Tuğla 8,5'luk (yatay delikli)", 300, 25],
    ["DUV-GAZ-20", "Gazbeton 20'lik", 60, 8],
  ];
  for (const [kod, ad, palet, m2] of liste) {
    await prisma.malzeme.upsert({ where: { kod }, create: { kod, ad, grupId: grup.id, birim: "ADET", paletIcerigi: palet, m2BasinaAdet: m2 }, update: {} });
  }
}
