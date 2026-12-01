import "server-only";
import type { Prisma } from "@prisma/client";
import { d, kurus } from "@/lib/para";
import { agacKur, toplamBilesen, type AgacDugumu } from "@/modules/kesif/hesap";
import { dolayliToplam } from "@/modules/dolayli/hesap";
import { IslemHatasi } from "@/modules/yetki/guard";
import { teklifCetveli, teklifOzeti } from "./hesap";

export interface TeklifGirdisi {
  projeId: string;
  revizyonIdleri: string[];
  dolayliPlanId: string | null;
  riskOrani: string;
  karOrani: string;
  indirimTutari: string;
  kdvOrani: string;
}

/**
 * Teklifi hesaplar: doğrudan (keşif revizyonları) + dolaylı plan + risk + kâr.
 * Birden çok keşif varsa her keşif cetvelde ayrı bir ana başlık olur.
 */
export async function teklifHesapla(tx: Prisma.TransactionClient, g: TeklifGirdisi) {
  if (g.revizyonIdleri.length === 0) throw new IslemHatasi("Teklife en az bir keşif revizyonu seçin.");
  const revizyonlar = await tx.kesifRevizyonu.findMany({
    where: { id: { in: g.revizyonIdleri }, kesif: { projeId: g.projeId } },
    include: { kesif: true, kalemler: true },
    orderBy: { kesif: { createdAt: "asc" } },
  });
  if (revizyonlar.length !== g.revizyonIdleri.length) throw new IslemHatasi("Seçilen revizyon bu projeye ait değil.");
  if (new Set(revizyonlar.map((r) => r.kesifId)).size !== revizyonlar.length) throw new IslemHatasi("Her keşiften yalnızca bir revizyon seçilebilir.");

  type K = (typeof revizyonlar)[number]["kalemler"][number];
  let agac: AgacDugumu<K>[];
  if (revizyonlar.length === 1) {
    agac = agacKur(revizyonlar[0].kalemler);
  } else {
    // Sanal üst başlık: keşif adı
    const sanal = revizyonlar.map((r, i) => {
      const alt = agacKur(r.kalemler);
      const yenidenNumarala = (ns: AgacDugumu<K>[], onEk: string, derinlik: number): AgacDugumu<K>[] =>
        ns.map((n, j) => ({ ...n, numara: `${onEk}.${j + 1}`, derinlik, cocuklar: yenidenNumarala(n.cocuklar, `${onEk}.${j + 1}`, derinlik + 1) }));
      const kalem = { ...r.kalemler[0], id: `kesif-${r.id}`, parentId: null, siraNo: i + 1, grup: true, tanim: r.kesif.ad, pozNo: null, birim: "GOTURU" } as K;
      return { kalem, numara: String(i + 1), derinlik: 0, bilesen: toplamBilesen(alt), cocuklar: yenidenNumarala(alt, String(i + 1), 1) };
    });
    agac = sanal;
  }
  const dogrudan = toplamBilesen(agac).toplam;
  if (dogrudan.isZero()) throw new IslemHatasi("Seçilen keşiflerin tutarı sıfır; önce keşfe fiyatlı kalem ekleyin.");

  let dolayli = d(0);
  if (g.dolayliPlanId) {
    const plan = await tx.dolayliMaliyetPlani.findFirst({ where: { id: g.dolayliPlanId, projeId: g.projeId }, include: { kalemler: true } });
    if (!plan) throw new IslemHatasi("Dolaylı maliyet planı bulunamadı.");
    dolayli = dolayliToplam(plan.kalemler, plan.sureAy, dogrudan);
  }

  const ozet = teklifOzeti({ dogrudanMaliyet: dogrudan, dolayliMaliyet: dolayli, riskOrani: g.riskOrani, karOrani: g.karOrani, indirimTutari: g.indirimTutari });
  if (ozet.hedefBedel.lte(0)) throw new IslemHatasi("İndirim, teklif bedelini sıfırın altına düşürüyor.");
  const cetvel = teklifCetveli(agac, ozet.katsayi);
  const teklifBedeli = cetvel.toplam; // işverenin göreceği rakam
  return {
    ozet,
    cetvel,
    alanlar: {
      dogrudanMaliyet: ozet.dogrudan,
      dolayliMaliyet: ozet.dolayli,
      riskTutari: ozet.risk,
      karTutari: teklifBedeli.sub(ozet.toplamMaliyet), // indirim ve yuvarlama sonrası net kâr
      teklifBedeli,
      kdvTutari: kurus(teklifBedeli.mul(d(g.kdvOrani)).div(100)),
    },
  };
}

export async function teklifKalemleriniYaz(tx: Prisma.TransactionClient, teklifId: string, cetvel: Awaited<ReturnType<typeof teklifHesapla>>["cetvel"]) {
  await tx.projeTeklifKalemi.deleteMany({ where: { teklifId } });
  await tx.projeTeklifKalemi.createMany({
    data: cetvel.satirlar.map((s, i) => ({
      teklifId, siraNo: i + 1, numara: s.numara, grup: s.grup, derinlik: s.derinlik,
      kesifKalemiId: s.kesifKalemiId.startsWith("kesif-") ? null : s.kesifKalemiId,
      pozNo: s.pozNo, tanim: s.tanim, birim: s.birim as never, miktar: s.miktar,
      maliyetBirimFiyat: s.maliyetBirimFiyat, teklifBirimFiyat: s.teklifBirimFiyat, tutar: s.tutar,
    })),
  });
}
