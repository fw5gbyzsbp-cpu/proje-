import { d, kurus, Decimal, type SayiGirdi } from "@/lib/para";

export interface KiyasKalem { id: string; miktar: SayiGirdi }
export interface KiyasTeklif {
  id: string;
  vadeGun: number;
  teslimGun: number | null;
  kalemler: { talepKalemiId: string; birimFiyat: SayiGirdi; kdvOrani: SayiGirdi }[];
}

export interface KiyasSonucu {
  /** kalem → { teklifId → {birimFiyat, tutar} } */
  hucre: Map<string, Map<string, { birimFiyat: Decimal; tutar: Decimal }>>;
  /** kalem → en düşük birim fiyatı veren teklif(ler) */
  enUcuzKalem: Map<string, Set<string>>;
  teklifler: Map<string, { tutar: Decimal; kdv: Decimal; toplam: Decimal; eksikKalem: number; tam: boolean }>;
  /** tüm kalemlere fiyat veren teklifler içinde KDV hariç en düşük toplam */
  enUcuzTeklif: string | null;
  /** her kalemi en ucuz tekliften alırsak toplam (yalnızca her kaleme en az bir fiyat varsa) */
  kalemBazliEnIyi: Decimal | null;
}

export function teklifKiyasla(kalemler: KiyasKalem[], teklifler: KiyasTeklif[]): KiyasSonucu {
  const hucre = new Map<string, Map<string, { birimFiyat: Decimal; tutar: Decimal }>>();
  const ozet = new Map<string, { tutar: Decimal; kdv: Decimal; toplam: Decimal; eksikKalem: number; tam: boolean }>();
  for (const k of kalemler) hucre.set(k.id, new Map());
  for (const t of teklifler) {
    let tutar = new Decimal(0), kdv = new Decimal(0), eksik = 0;
    for (const k of kalemler) {
      const tk = t.kalemler.find((x) => x.talepKalemiId === k.id);
      if (!tk || d(tk.birimFiyat).lte(0)) { eksik++; continue; }
      const satir = kurus(d(k.miktar).mul(d(tk.birimFiyat)));
      hucre.get(k.id)!.set(t.id, { birimFiyat: d(tk.birimFiyat), tutar: satir });
      tutar = tutar.add(satir);
      kdv = kdv.add(kurus(satir.mul(d(tk.kdvOrani)).div(100)));
    }
    ozet.set(t.id, { tutar, kdv, toplam: tutar.add(kdv), eksikKalem: eksik, tam: eksik === 0 });
  }
  const enUcuzKalem = new Map<string, Set<string>>();
  let kalemBazliEnIyi: Decimal | null = new Decimal(0);
  for (const k of kalemler) {
    const h = hucre.get(k.id)!;
    if (h.size === 0) { kalemBazliEnIyi = null; enUcuzKalem.set(k.id, new Set()); continue; }
    const min = Decimal.min(...[...h.values()].map((x) => x.birimFiyat));
    enUcuzKalem.set(k.id, new Set([...h.entries()].filter(([, x]) => x.birimFiyat.eq(min)).map(([id]) => id)));
    if (kalemBazliEnIyi) kalemBazliEnIyi = kalemBazliEnIyi.add(kurus(d(k.miktar).mul(min)));
  }
  const tamlar = [...ozet.entries()].filter(([, o]) => o.tam);
  const enUcuzTeklif = tamlar.length ? tamlar.reduce((a, b) => (b[1].tutar.lt(a[1].tutar) ? b : a))[0] : null;
  return { hucre, enUcuzKalem, teklifler: ozet, enUcuzTeklif, kalemBazliEnIyi };
}

export type AsamaDurumu = "tamam" | "aktif" | "bekliyor" | "red";
export interface Asama { ad: string; durum: AsamaDurumu; detay?: string }

/** Talep → Onay → Teklifler → Kıyas/Seçim → Sipariş onayı → Teslim kutucukları */
export function satinalmaAsamalari(p: {
  talepDurum: string;
  onayBekleyen?: string | null;      // "Şantiye Şefi onayında"
  teklifSayisi: number;
  siparis?: { durum: string; onayBekleyen?: string | null; teslimYuzde?: number } | null;
  talepTarihi?: string;
}): Asama[] {
  const s = p.siparis;
  const talepRed = p.talepDurum === "REDDEDILDI";
  const iptal = p.talepDurum === "IPTAL";
  const onaylandi = ["ONAYLANDI", "TEKLIF_TOPLANIYOR", "SIPARISE_DONUSTU"].includes(p.talepDurum);
  const secildi = p.talepDurum === "SIPARISE_DONUSTU" && !!s && s.durum !== "IPTAL";
  const siparisOnayli = !!s && ["ONAYLANDI", "KISMI_TESLIM", "TAMAMLANDI"].includes(s.durum);
  return [
    { ad: "Talep", durum: iptal ? "red" : p.talepDurum === "TASLAK" ? "aktif" : "tamam", detay: iptal ? "İptal" : p.talepDurum === "TASLAK" ? "Taslak" : p.talepTarihi },
    { ad: "Onay", durum: talepRed ? "red" : onaylandi ? "tamam" : p.talepDurum === "ONAYDA" ? "aktif" : "bekliyor", detay: talepRed ? "Reddedildi" : p.talepDurum === "ONAYDA" ? p.onayBekleyen ?? "Onayda" : onaylandi ? "Onaylandı" : undefined },
    { ad: "Teklifler", durum: !onaylandi ? "bekliyor" : p.teklifSayisi > 0 ? "tamam" : "aktif", detay: onaylandi ? (p.teklifSayisi ? `${p.teklifSayisi} teklif` : "Teklif bekleniyor") : undefined },
    { ad: "Kıyas / Seçim", durum: secildi ? "tamam" : onaylandi && p.teklifSayisi > 0 ? "aktif" : "bekliyor", detay: secildi ? "Seçildi" : onaylandi && p.teklifSayisi > 0 ? "Seçim bekliyor" : undefined },
    { ad: "Sipariş", durum: !s ? "bekliyor" : s.durum === "IPTAL" ? "red" : siparisOnayli ? "tamam" : "aktif", detay: !s ? undefined : s.durum === "IPTAL" ? "Reddedildi / iptal" : siparisOnayli ? "Onaylandı" : s.onayBekleyen ?? "Onayda" },
    { ad: "Teslim", durum: !siparisOnayli ? "bekliyor" : s!.durum === "TAMAMLANDI" ? "tamam" : "aktif", detay: !siparisOnayli ? undefined : s!.durum === "TAMAMLANDI" ? "Tamamlandı" : `%${s!.teslimYuzde ?? 0} teslim` },
  ];
}
