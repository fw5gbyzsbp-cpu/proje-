import { d, kurus, Decimal, type SayiGirdi } from "@/lib/para";

/** Ağaç hesabı için minimum kalem şekli (Prisma Decimal veya string kabul eder) */
export interface KalemGirdi {
  id: string;
  parentId: string | null;
  siraNo: number;
  grup: boolean;
  miktar: SayiGirdi;
  birimFiyat: SayiGirdi;
  tutar: SayiGirdi;
  malzemeBirimFiyat: SayiGirdi;
  iscilikBirimFiyat: SayiGirdi;
  taseronBirimFiyat: SayiGirdi;
  makineBirimFiyat: SayiGirdi;
}

export interface Bilesenler {
  malzeme: Decimal;
  iscilik: Decimal;
  taseron: Decimal;
  makine: Decimal;
  kirilimsiz: Decimal; // bileşeni girilmemiş kalemlerin tutarı
  toplam: Decimal;
}

const sifir = (): Bilesenler => ({ malzeme: d(0), iscilik: d(0), taseron: d(0), makine: d(0), kirilimsiz: d(0), toplam: d(0) });

export function kalemBilesenleri(k: KalemGirdi): Bilesenler {
  if (k.grup) return sifir();
  const m = d(k.miktar);
  const malzeme = kurus(m.mul(d(k.malzemeBirimFiyat)));
  const iscilik = kurus(m.mul(d(k.iscilikBirimFiyat)));
  const taseron = kurus(m.mul(d(k.taseronBirimFiyat)));
  const makine = kurus(m.mul(d(k.makineBirimFiyat)));
  const toplam = d(k.tutar);
  const kirilimli = malzeme.add(iscilik).add(taseron).add(makine);
  // yuvarlama farkı varsa kırılımsıza yazılır, toplam her zaman kalem tutarına eşit
  return { malzeme, iscilik, taseron, makine, kirilimsiz: toplam.sub(kirilimli), toplam };
}

export function bilesenTopla(a: Bilesenler, b: Bilesenler): Bilesenler {
  return {
    malzeme: a.malzeme.add(b.malzeme), iscilik: a.iscilik.add(b.iscilik), taseron: a.taseron.add(b.taseron),
    makine: a.makine.add(b.makine), kirilimsiz: a.kirilimsiz.add(b.kirilimsiz), toplam: a.toplam.add(b.toplam),
  };
}

export interface AgacDugumu<T extends KalemGirdi> {
  kalem: T;
  numara: string;   // "1", "1.2", "1.2.3"
  derinlik: number;
  bilesen: Bilesenler; // grup ise alt kalemlerin toplamı
  cocuklar: AgacDugumu<T>[];
}

/** Düz kalem listesinden numaralı ağaç + grup toplamları */
export function agacKur<T extends KalemGirdi>(kalemler: T[]): AgacDugumu<T>[] {
  const cocuk = new Map<string | null, T[]>();
  const idler = new Set(kalemler.map((k) => k.id));
  for (const k of kalemler) {
    const p = k.parentId && idler.has(k.parentId) ? k.parentId : null;
    (cocuk.get(p) ?? cocuk.set(p, []).get(p)!).push(k);
  }
  const kur = (parentId: string | null, onEk: string, derinlik: number): AgacDugumu<T>[] =>
    (cocuk.get(parentId) ?? [])
      .sort((a, b) => a.siraNo - b.siraNo)
      .map((k, i) => {
        const numara = onEk ? `${onEk}.${i + 1}` : `${i + 1}`;
        const cocuklar = kur(k.id, numara, derinlik + 1);
        const bilesen = k.grup ? cocuklar.reduce((t, c) => bilesenTopla(t, c.bilesen), sifir()) : kalemBilesenleri(k);
        return { kalem: k, numara, derinlik, bilesen, cocuklar };
      });
  return kur(null, "", 0);
}

export function agaciDuzlestir<T extends KalemGirdi>(agac: AgacDugumu<T>[]): AgacDugumu<T>[] {
  return agac.flatMap((n) => [n, ...agaciDuzlestir(n.cocuklar)]);
}

export function toplamBilesen<T extends KalemGirdi>(agac: AgacDugumu<T>[]): Bilesenler {
  return agac.reduce((t, n) => bilesenTopla(t, n.bilesen), sifir());
}

export interface KarsilastirmaSatiri {
  durum: "AYNI" | "DEGISTI" | "YENI" | "SILINDI";
  pozNo: string | null;
  tanim: string;
  eskiMiktar: Decimal | null;
  yeniMiktar: Decimal | null;
  eskiBirimFiyat: Decimal | null;
  yeniBirimFiyat: Decimal | null;
  eskiTutar: Decimal;
  yeniTutar: Decimal;
  fark: Decimal;
}

type KarsiKalem = KalemGirdi & { pozNo: string | null; tanim: string; oncekiKalemId: string | null };

/** Rev-A → Rev-B karşılaştırması. Eşleştirme: oncekiKalemId (kopyalamada set edilir) */
export function revizyonKarsilastir(eski: KarsiKalem[], yeni: KarsiKalem[]): KarsilastirmaSatiri[] {
  const eskiMap = new Map(eski.filter((k) => !k.grup).map((k) => [k.id, k]));
  const eslesen = new Set<string>();
  const satirlar: KarsilastirmaSatiri[] = [];
  for (const y of yeni.filter((k) => !k.grup)) {
    const e = y.oncekiKalemId ? eskiMap.get(y.oncekiKalemId) : undefined;
    if (e) eslesen.add(e.id);
    const eskiTutar = e ? d(e.tutar) : d(0);
    const yeniTutar = d(y.tutar);
    const degisti = e && (!d(e.miktar).eq(d(y.miktar)) || !d(e.birimFiyat).eq(d(y.birimFiyat)));
    satirlar.push({
      durum: !e ? "YENI" : degisti ? "DEGISTI" : "AYNI",
      pozNo: y.pozNo, tanim: y.tanim,
      eskiMiktar: e ? d(e.miktar) : null, yeniMiktar: d(y.miktar),
      eskiBirimFiyat: e ? d(e.birimFiyat) : null, yeniBirimFiyat: d(y.birimFiyat),
      eskiTutar, yeniTutar, fark: yeniTutar.sub(eskiTutar),
    });
  }
  for (const e of eskiMap.values()) {
    if (eslesen.has(e.id)) continue;
    satirlar.push({
      durum: "SILINDI", pozNo: e.pozNo, tanim: e.tanim,
      eskiMiktar: d(e.miktar), yeniMiktar: null, eskiBirimFiyat: d(e.birimFiyat), yeniBirimFiyat: null,
      eskiTutar: d(e.tutar), yeniTutar: d(0), fark: d(e.tutar).neg(),
    });
  }
  return satirlar;
}
