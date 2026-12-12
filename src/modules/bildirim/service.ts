import "server-only";
import { prisma } from "@/lib/prisma";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { erisilebilirProjeIdleri, projeYetkisiVar, yetkiVar } from "@/modules/yetki/guard";
import { bekleyenOnaylar } from "@/modules/onay/service";
import { faturaOdemeleri } from "@/modules/finans/service";
import { stokDurumu } from "@/modules/stok/service";
import { alacaklar } from "@/modules/satis/service";
import { d, formatPara } from "@/lib/para";

export type BildirimSeviye = "kritik" | "uyari" | "bilgi";
export type BildirimKategori = "Onay" | "Finans" | "İK" | "Saha" | "Depo" | "Satış" | "Rapor" | "Lisans";
export interface Bildirim { anahtar: string; seviye: BildirimSeviye; kategori: BildirimKategori; baslik: string; detay?: string; href: string; tarih?: Date }

const GUN = 86_400_000;
const bugun = () => { const t = new Date(); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())); };
const tr = (t: Date) => t.toLocaleDateString("tr-TR", { timeZone: "UTC" });
const kalan = (t: Date) => Math.round((t.getTime() - bugun().getTime()) / GUN);
const sure = (t: Date) => { const k = kalan(t); return k < 0 ? `${-k} gün gecikti` : k === 0 ? "bugün" : `${k} gün kaldı`; };

/**
 * Kullanıcının yetkilerine göre hesaplanan bildirimler (tablo tutulmaz; her açılışta güncel durumdan üretilir):
 * onay bekleyen belgeler, vadesi gelen çek/fatura, biten teminat, süresi dolan personel belgesi, bekleyen izin,
 * dün yazılmamış günlük rapor.
 */
export async function bildirimler(u: OturumKullanicisi): Promise<Bildirim[]> {
  const b = bugun();
  const liste: Bildirim[] = [];
  const projeIdleri = erisilebilirProjeIdleri(u);
  const projeKosulu = projeIdleri === "TUMU" ? {} : { id: { in: projeIdleri } };
  const finans = yetkiVar(u, "finans:goruntule");
  const ik = yetkiVar(u, "ik:yonet");

  const [onaylar, cekler, faturalar, teminatlar, belgeler, izinler, projeler, gelenRaporlar] = await Promise.all([
    bekleyenOnaylar(u),
    finans ? prisma.cekSenet.findMany({ where: { durum: { in: ["PORTFOYDE", "TAHSILE_VERILDI"] }, vade: { lte: new Date(b.getTime() + 7 * GUN) } }, include: { cari: { select: { unvan: true } } }, orderBy: { vade: "asc" } }) : [],
    finans ? prisma.fatura.findMany({ where: { vadeTarihi: { lte: new Date(b.getTime() + 7 * GUN) } }, include: { cari: { select: { unvan: true } } }, orderBy: { vadeTarihi: "asc" } }) : [],
    finans ? prisma.teminatMektubu.findMany({ where: { durum: "AKTIF", vadeTarihi: { lte: new Date(b.getTime() + 30 * GUN) } }, include: { cari: { select: { unvan: true } } } }) : [],
    ik ? prisma.personelBelgesi.findMany({ where: { gecerlilikBitis: { lte: new Date(b.getTime() + 30 * GUN) }, personel: { deletedAt: null, aktif: true } }, include: { personel: { select: { id: true, adSoyad: true } } }, orderBy: { gecerlilikBitis: "asc" } }) : [],
    ik ? prisma.izinKaydi.count({ where: { durum: { in: ["TASLAK", "ONAYDA"] }, personel: { deletedAt: null } } }) : 0,
    prisma.proje.findMany({ where: { deletedAt: null, durum: "DEVAM_EDIYOR", ...projeKosulu }, select: { id: true, kod: true, ad: true } }),
    prisma.raporGonderimi.findMany({ where: { aliciId: u.id, okunduAt: null }, include: { gonderen: { select: { adSoyad: true } } }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);

  for (const r of gelenRaporlar) liste.push({ anahtar: `rapor-${r.id}`, seviye: "uyari", kategori: "Rapor", baslik: `${r.gonderen.adSoyad} size gönderdi: ${r.baslik}`, detay: [r.altBaslik, r.not].filter(Boolean).join(" · ") || undefined, href: `/raporlar/ac/${r.id}`, tarih: r.createdAt });
  for (const o of onaylar) liste.push({ anahtar: `onay-${o.id}`, seviye: "uyari", kategori: "Onay", baslik: `Onayınızı bekliyor: ${o.ozet}`, href: "/onaylarim", tarih: o.createdAt });

  for (const c of cekler) {
    const alinan = c.yon === "GELIR";
    liste.push({ anahtar: `cek-${c.id}`, seviye: kalan(c.vade) < 0 ? "kritik" : "uyari", kategori: "Finans", baslik: `${alinan ? "Tahsil edilecek" : "Ödenecek"} ${c.tur === "CEK" ? "çek" : "senet"} ${c.no}: ${formatPara(c.tutar)}`, detay: `${c.cari.unvan} · vade ${tr(c.vade)} (${sure(c.vade)})`, href: "/finans/cek-senet", tarih: c.vade });
  }
  if (faturalar.length) {
    const odenen = await faturaOdemeleri(faturalar.map((f) => f.id));
    for (const f of faturalar) {
      const k = d(f.toplamTutar).sub(f.tevkifatTutari).sub(odenen.get(f.id) ?? 0);
      if (k.lte(0.009) || !f.vadeTarihi) continue;
      const satis = f.yon === "SATIS";
      liste.push({ anahtar: `fatura-${f.id}`, seviye: kalan(f.vadeTarihi) < 0 ? "kritik" : "uyari", kategori: "Finans", baslik: `${satis ? "Tahsilatı gelen" : "Ödemesi gelen"} fatura ${f.faturaNo}: ${formatPara(k)}`, detay: `${f.cari.unvan} · vade ${tr(f.vadeTarihi)} (${sure(f.vadeTarihi)})`, href: `/finans/faturalar`, tarih: f.vadeTarihi });
    }
  }
  for (const t of teminatlar) {
    if (!t.vadeTarihi) continue;
    liste.push({ anahtar: `teminat-${t.id}`, seviye: kalan(t.vadeTarihi) < 7 ? "kritik" : "uyari", kategori: "Finans", baslik: `Teminat mektubu ${t.mektupNo} süresi doluyor`, detay: `${t.cari.unvan} · ${formatPara(t.tutar)} · ${tr(t.vadeTarihi)} (${sure(t.vadeTarihi)})`, href: "/finans/teminat", tarih: t.vadeTarihi });
  }
  for (const x of belgeler) {
    const k = kalan(x.gecerlilikBitis!);
    liste.push({ anahtar: `belge-${x.id}`, seviye: k < 0 ? "kritik" : "uyari", kategori: "İK", baslik: `${x.personel.adSoyad}: ${x.ad} ${k < 0 ? "süresi doldu" : "süresi doluyor"}`, detay: `${tr(x.gecerlilikBitis!)} (${sure(x.gecerlilikBitis!)})`, href: `/personel/${x.personel.id}`, tarih: x.gecerlilikBitis! });
  }
  if (izinler) liste.push({ anahtar: "izin", seviye: "bilgi", kategori: "İK", baslik: `${izinler} izin talebi onay bekliyor`, href: "/ik" });

  // Eksi stok: kayıtlardan fazla çıkış/sayım hatası
  if (yetkiVar(u, "depo:yonet")) {
    const eksi = (await stokDurumu(projeIdleri === "TUMU" ? {} : { depo: { OR: [{ projeId: null }, { projeId: { in: projeIdleri } }] } })).filter((x) => x.miktar.lt(0));
    if (eksi.length) liste.push({ anahtar: "eksi-stok", seviye: "uyari", kategori: "Depo", baslik: `${eksi.length} kalemde eksi stok var`, detay: "Sayım veya eksik giriş kontrol edin", href: "/depo" });
  }
  // Satış: vadesi geçmiş taksitler (alıcı başına tek satır) ve süresi dolan rezervasyonlar
  const satisProjeleri = projeler.filter((p) => projeYetkisiVar(u, p.id, "satis:yonet")).map((p) => p.id);
  if (satisProjeleri.length) {
    const gec = (await alacaklar(satisProjeleri, b)).filter((t) => t.durum === "GECIKTI");
    const satisa = new Map<string, typeof gec>();
    for (const t of gec) satisa.set(t.satis.id, [...(satisa.get(t.satis.id) ?? []), t]);
    for (const [id, l] of satisa) {
      const top = l.reduce((x, y) => x.add(y.kalan), d(0));
      liste.push({ anahtar: `taksit-${id}`, seviye: "kritik", kategori: "Satış", baslik: `${l[0].satis.bolum.kod} gecikmiş ödeme: ${formatPara(top)}`, detay: `${l[0].satis.cari.unvan} · ${l.length} taksit · ilk vade ${tr(l[0].vadeTarihi)} (${sure(l[0].vadeTarihi)})`, href: `/satis/${id}`, tarih: l[0].vadeTarihi });
    }
    const rez = await prisma.bolumSatisi.findMany({ where: { durum: "REZERVE", rezervasyonBitis: { lte: new Date(b.getTime() + 2 * GUN) }, bolum: { projeId: { in: satisProjeleri } } }, include: { bolum: { select: { kod: true } }, cari: { select: { unvan: true } } } });
    for (const r of rez) liste.push({ anahtar: `rez-${r.id}`, seviye: kalan(r.rezervasyonBitis!) < 0 ? "kritik" : "uyari", kategori: "Satış", baslik: `${r.bolum.kod} rezervasyonu ${kalan(r.rezervasyonBitis!) < 0 ? "süresi doldu" : "bitiyor"}`, detay: `${r.cari.unvan} · ${tr(r.rezervasyonBitis!)} (${sure(r.rezervasyonBitis!)})`, href: `/satis/${r.id}`, tarih: r.rezervasyonBitis! });
  }
  // Dün (pazar değilse) günlük raporu yazılmamış projeler
  const dun = new Date(b.getTime() - GUN);
  const raporcu = projeler.filter((p) => projeYetkisiVar(u, p.id, "gunluk-rapor:yonet") || projeYetkisiVar(u, p.id, "saha:kilitli-duzenle"));
  if (dun.getUTCDay() !== 0 && raporcu.length) {
    const yazilan = new Set((await prisma.gunlukRapor.findMany({ where: { tarih: dun, projeId: { in: raporcu.map((p) => p.id) } }, select: { projeId: true } })).map((r) => r.projeId));
    for (const p of raporcu.filter((p) => !yazilan.has(p.id))) {
      liste.push({ anahtar: `rapor-${p.id}`, seviye: "bilgi", kategori: "Saha", baslik: `${p.kod}: ${tr(dun)} günlük raporu yazılmadı`, detay: p.ad, href: `/projeler/${p.id}/gunluk-rapor?tarih=${dun.toISOString().slice(0, 10)}` });
    }
  }
  const sira = { kritik: 0, uyari: 1, bilgi: 2 };
  return liste.sort((a, b) => sira[a.seviye] - sira[b.seviye] || (a.tarih?.getTime() ?? 0) - (b.tarih?.getTime() ?? 0));
}
