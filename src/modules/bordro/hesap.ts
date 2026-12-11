/**
 * Bordro hesabı (taslak; muhasebeci kontrol eder). Saf ve test edilebilir.
 *
 *   SGK işçi payı + işsizlik işçi payı  = (brüt, SGK tavanına kadar) × oran
 *   GV matrahı = brüt − SGK işçi − işsizlik işçi ;  gelir vergisi yıl içi kümülatif matraha göre dilimli
 *   Asgari ücret istisnası: asgari ücretin GV'si (kendi kümülatifiyle) ve damga vergisi düşülür
 *   Damga vergisi = brüt × damga oranı (asgari ücret kısmı istisna)
 *   İşveren maliyeti = brüt + SGK işveren (teşvik indirimi sonrası) + işsizlik işveren
 */
import { d, kurus, type SayiGirdi } from "@/lib/para";

export type Dilim = { ust: number | null; oran: number }; // ust null = son dilim; oran yüzde
export type BordroParam = {
  asgariBrut: number; sgkTavanKatsayi: number; sgkIsci: number; issizlikIsci: number; sgkIsveren: number; tesvikPuan: number; issizlikIsveren: number;
  damga: number; dilimler: Dilim[];
};

/** Varsayılanlar 2025 mevzuatıdır; yeni yıl için Bordro → Parametreler'den güncelleyin. */
export const PARAM_2025: BordroParam = {
  asgariBrut: 26005.5, sgkTavanKatsayi: 7.5, sgkIsci: 14, issizlikIsci: 1, sgkIsveren: 20.75, tesvikPuan: 5, issizlikIsveren: 2, damga: 0.759,
  dilimler: [{ ust: 158000, oran: 15 }, { ust: 330000, oran: 20 }, { ust: 1200000, oran: 27 }, { ust: 4300000, oran: 35 }, { ust: null, oran: 40 }],
};

/** Kümülatif matrah için toplam gelir vergisi */
export function vergi(matrah: SayiGirdi, dilimler: Dilim[]) {
  let kalan = d(matrah), alt = d(0), top = d(0);
  for (const x of dilimler) {
    if (kalan.lte(0)) break;
    const genislik = x.ust === null ? kalan : d(x.ust).sub(alt);
    const pay = kalan.lt(genislik) ? kalan : genislik;
    top = top.add(pay.mul(x.oran).div(100));
    kalan = kalan.sub(pay);
    if (x.ust !== null) alt = d(x.ust);
  }
  return top;
}

export type BordroSonuc = {
  brut: string; sgkMatrahi: string; sgkIsci: string; issizlikIsci: string; gvMatrahi: string; gelirVergisi: string; gvIstisna: string; damga: string; damgaIstisna: string;
  net: string; sgkIsveren: string; issizlikIsveren: string; maliyet: string; kumulatifMatrah: string;
};

/**
 * @param oncekiMatrah yıl içinde önceki aylardaki toplam GV matrahı (bu işyerinde)
 * @param ay 1–12 (asgari ücret istisnasının kümülatifi için)
 * @param gunOrani tam ay = 1; eksik günlü çalışmada asgari ücret istisnası gün oranında
 */
export function brutNet(brut: SayiGirdi, oncekiMatrah: SayiGirdi, ay: number, p: BordroParam, gunOrani = 1): BordroSonuc {
  const B = kurus(brut);
  const tavan = d(p.asgariBrut).mul(p.sgkTavanKatsayi);
  const sgkMatrahi = B.gt(tavan) ? tavan : B;
  const sgkI = kurus(sgkMatrahi.mul(p.sgkIsci).div(100)), issI = kurus(sgkMatrahi.mul(p.issizlikIsci).div(100));
  const gvMatrahi = B.sub(sgkI).sub(issI);
  const onceki = d(oncekiMatrah);
  const gv = kurus(vergi(onceki.add(gvMatrahi), p.dilimler).sub(vergi(onceki, p.dilimler)));
  // Asgari ücretin GV'si: asgari matrah, ayın kendi kümülatifiyle
  const asgariMatrah = d(p.asgariBrut).mul(1 - (p.sgkIsci + p.issizlikIsci) / 100);
  const asgariAylik = asgariMatrah.mul(gunOrani);
  const gvIst = kurus(vergi(asgariMatrah.mul(ay - 1).add(asgariAylik), p.dilimler).sub(vergi(asgariMatrah.mul(ay - 1), p.dilimler)));
  const gvIstisna = gvIst.gt(gv) ? gv : gvIst;
  const damgaHam = kurus(B.mul(p.damga).div(100));
  const damgaIst = kurus(d(p.asgariBrut).mul(gunOrani).mul(p.damga).div(100));
  const damgaIstisna = damgaIst.gt(damgaHam) ? damgaHam : damgaIst;
  const gelirVergisi = gv.sub(gvIstisna), damga = damgaHam.sub(damgaIstisna);
  const net = B.sub(sgkI).sub(issI).sub(gelirVergisi).sub(damga);
  const sgkV = kurus(sgkMatrahi.mul(p.sgkIsveren - p.tesvikPuan).div(100)), issV = kurus(sgkMatrahi.mul(p.issizlikIsveren).div(100));
  const f = (x: ReturnType<typeof d>) => x.toFixed(2);
  return {
    brut: f(B), sgkMatrahi: f(sgkMatrahi), sgkIsci: f(sgkI), issizlikIsci: f(issI), gvMatrahi: f(gvMatrahi), gelirVergisi: f(gelirVergisi), gvIstisna: f(gvIstisna),
    damga: f(damga), damgaIstisna: f(damgaIstisna), net: f(net), sgkIsveren: f(sgkV), issizlikIsveren: f(issV), maliyet: f(B.add(sgkV).add(issV)), kumulatifMatrah: f(onceki.add(gvMatrahi)),
  };
}

/** Net ücretten brüte (ikili arama, kuruş hassasiyetinde) */
export function netBrut(net: SayiGirdi, oncekiMatrah: SayiGirdi, ay: number, p: BordroParam, gunOrani = 1) {
  const hedef = d(net);
  let alt = hedef, ust = hedef.mul(2).add(1000);
  for (let i = 0; i < 80 && ust.sub(alt).gt(0.001); i++) {
    const orta = alt.add(ust).div(2);
    if (d(brutNet(orta, oncekiMatrah, ay, p, gunOrani).net).lt(hedef)) alt = orta; else ust = orta;
  }
  // Kuruşa yuvarlanmış brüt, neti en az hedef yapacak şekilde
  let b = kurus(ust);
  while (d(brutNet(b.sub(0.01), oncekiMatrah, ay, p, gunOrani).net).gte(hedef)) b = b.sub(0.01);
  return brutNet(b, oncekiMatrah, ay, p, gunOrani);
}
