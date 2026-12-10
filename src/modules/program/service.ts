import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { IslemHatasi } from "@/modules/yetki/guard";
import { agirlikliYuzde, DonguHatasi, gunNo, gunTarih, planla, planYuzde } from "./hesap";

type Tx = Prisma.TransactionClient;

export const BAG_TIPI: Record<"FS" | "SS" | "FF" | "SF", { ad: string; kisa: string }> = {
  FS: { ad: "Bitişten başlangıca (önceki bitince başlar)", kisa: "BB" },
  SS: { ad: "Başlangıçtan başlangıca (birlikte başlar)", kisa: "BaBa" },
  FF: { ad: "Bitişten bitişe (birlikte biter)", kisa: "BiBi" },
  SF: { ad: "Başlangıçtan bitişe", kisa: "BaBi" },
};

/** Bağımlılıklara göre tarihleri yeniden hesaplar ve yazar; özet aktiviteler alt işlerinden türetilir */
export async function programYenidenHesapla(tx: Tx, projeId: string) {
  const akt = await tx.aktivite.findMany({ where: { projeId }, include: { sonrakiler: true } });
  const ebeveyn = new Set(akt.map((a) => a.parentId).filter(Boolean));
  const yapraklar = akt.filter((a) => !ebeveyn.has(a.id));
  let sonuc;
  try {
    sonuc = planla(yapraklar.map((a) => ({ id: a.id, bas: gunNo(a.planBaslangic), sure: a.sureGun })), akt.flatMap((a) => a.sonrakiler));
  } catch (e) {
    if (e instanceof DonguHatasi) throw new IslemHatasi(e.message);
    throw e;
  }
  const tarih = new Map<string, { bas: number; bit: number }>();
  for (const [id, r] of sonuc) tarih.set(id, { bas: r.bas, bit: r.bit });
  // Özetler: alt düğümlerden yukarı doğru (derinlik sırasıyla)
  const derinlik = (a: (typeof akt)[number]): number => (a.parentId ? 1 + derinlik(akt.find((x) => x.id === a.parentId)!) : 0);
  for (const o of akt.filter((a) => ebeveyn.has(a.id)).sort((a, b) => derinlik(b) - derinlik(a))) {
    const alt = akt.filter((a) => a.parentId === o.id).map((a) => tarih.get(a.id)).filter((x): x is { bas: number; bit: number } => !!x);
    if (alt.length) tarih.set(o.id, { bas: Math.min(...alt.map((x) => x.bas)), bit: Math.max(...alt.map((x) => x.bit)) });
  }
  for (const a of akt) {
    const t = tarih.get(a.id);
    if (!t) continue;
    if (gunNo(a.planBaslangic) !== t.bas || gunNo(a.planBitis) !== t.bit || (ebeveyn.has(a.id) && a.sureGun !== t.bit - t.bas + 1)) {
      await tx.aktivite.update({ where: { id: a.id }, data: { planBaslangic: gunTarih(t.bas), planBitis: gunTarih(t.bit), ...(ebeveyn.has(a.id) ? { sureGun: t.bit - t.bas + 1 } : {}) } });
    }
  }
}

/** Gerçek başlangıç/bitiş: ilk >0 ve ilk %100 ilerleme kaydı */
export async function gercekTarihleriGuncelle(tx: Tx, aktiviteId: string) {
  const k = await tx.ilerlemeKaydi.findMany({ where: { aktiviteId }, orderBy: { tarih: "asc" } });
  const ilk = k.find((x) => Number(x.fizikselYuzde) > 0);
  const son = k.at(-1);
  await tx.aktivite.update({
    where: { id: aktiviteId },
    data: { gercekBaslangic: ilk?.tarih ?? null, gercekBitis: son && Number(son.fizikselYuzde) >= 100 ? son.tarih : null },
  });
}

/** Ekran için: ağaç, plan sonuçları, ağırlıklar, planlanan/gerçekleşen yüzdeler ve S-eğrisi */
export async function programVerisi(projeId: string, bugun = new Date()) {
  const akt = await prisma.aktivite.findMany({
    where: { projeId }, orderBy: [{ siraNo: "asc" }, { kod: "asc" }],
    include: { kesifKalemi: { select: { id: true, tanim: true, tutar: true, miktar: true, birim: true } }, sonrakiler: true, ilerlemeler: { orderBy: { tarih: "asc" } } },
  });
  const ebeveyn = new Set(akt.map((a) => a.parentId).filter(Boolean) as string[]);
  const yapraklar = akt.filter((a) => !ebeveyn.has(a.id));
  const bag = akt.flatMap((a) => a.sonrakiler);
  let plan = new Map<string, ReturnType<typeof planla> extends Map<string, infer V> ? V : never>();
  try { plan = planla(yapraklar.map((a) => ({ id: a.id, bas: gunNo(a.planBaslangic), sure: a.sureGun })), bag); } catch { /* döngü: kritik yol gösterilmez */ }

  // Ağırlık: keşfe bağlı iş = keşif tutarı; bağsız iş = süre × bağlı işlerin ortalama günlük tutarı (hiç bağlı yoksa süre)
  const bagli = yapraklar.filter((a) => a.kesifKalemi && Number(a.kesifKalemi.tutar) > 0);
  const tutarBazli = bagli.length > 0;
  const gunlukTutar = tutarBazli ? bagli.reduce((t, a) => t + Number(a.kesifKalemi!.tutar), 0) / bagli.reduce((t, a) => t + a.sureGun, 0) : 1;
  const agirlik = new Map(yapraklar.map((a) => [a.id, a.kesifKalemi && Number(a.kesifKalemi.tutar) > 0 ? Number(a.kesifKalemi.tutar) : a.sureGun * gunlukTutar]));
  const toplamAgirlik = [...agirlik.values()].reduce((t, x) => t + x, 0);
  const t = gunNo(bugun);
  const gercekYuzde = (a: (typeof akt)[number], gun: number) => {
    const k = a.ilerlemeler.filter((x) => gunNo(x.tarih) <= gun).at(-1);
    return k ? Number(k.fizikselYuzde) : 0;
  };
  const yaprakAlti = (id: string): typeof yapraklar => {
    const a = akt.find((x) => x.id === id)!;
    return ebeveyn.has(id) ? akt.filter((x) => x.parentId === id).flatMap((x) => yaprakAlti(x.id)) : [a];
  };
  const yuzde = (id: string, gun: number, tur: "plan" | "gercek") => agirlikliYuzde(yaprakAlti(id).map((y) => ({
    agirlik: agirlik.get(y.id) ?? 0,
    yuzde: tur === "plan" ? planYuzde(gunNo(y.planBaslangic), gunNo(y.planBitis), gun) : gercekYuzde(y, gun),
  })));
  const projeYuzde = (gun: number, tur: "plan" | "gercek") => agirlikliYuzde(yapraklar.map((y) => ({
    agirlik: agirlik.get(y.id) ?? 0,
    yuzde: tur === "plan" ? planYuzde(gunNo(y.planBaslangic), gunNo(y.planBitis), gun) : gercekYuzde(y, gun),
  })));

  const derinlik = (a: (typeof akt)[number]): number => (a.parentId ? 1 + derinlik(akt.find((x) => x.id === a.parentId)!) : 0);
  // Ağaç sırası: kök → çocuklar
  const sirali: (typeof akt)[number][] = [];
  const ekle = (pid: string | null) => { for (const a of akt.filter((x) => x.parentId === pid)) { sirali.push(a); ekle(a.id); } };
  ekle(null);

  const satirlar = sirali.map((a) => {
    const p = plan.get(a.id);
    const gerc = yuzde(a.id, t, "gercek");
    const pl = yuzde(a.id, t, "plan");
    return {
      ...a, ozet: ebeveyn.has(a.id), derinlik: derinlik(a),
      bas: gunNo(a.planBaslangic), bit: gunNo(a.planBitis),
      kritik: p?.kritik ?? false, bolluk: p?.bolluk ?? null,
      agirlikPay: toplamAgirlik > 0 ? yaprakAlti(a.id).reduce((s, y) => s + (agirlik.get(y.id) ?? 0), 0) / toplamAgirlik * 100 : 0,
      planYuzde: pl, gercekYuzde: gerc,
      gecikiyor: !ebeveyn.has(a.id) && gerc + 0.01 < pl,
    };
  });

  const projeBas = akt.length ? Math.min(...akt.map((a) => gunNo(a.planBaslangic))) : t;
  const projeBit = akt.length ? Math.max(...akt.map((a) => gunNo(a.planBitis))) : t;
  const son = Math.max(projeBit, Math.min(t, projeBit + 365));
  const adim = Math.max(7, Math.ceil((son - projeBas) / 120 / 7) * 7);
  const egri: { gun: number; plan: number; gercek: number | null }[] = [];
  for (let g = projeBas; g <= son + adim - 1; g += adim) {
    const gg = Math.min(g, son);
    egri.push({ gun: gg, plan: projeYuzde(gg, "plan"), gercek: gg <= t ? projeYuzde(gg, "gercek") : null });
    if (gg === son) break;
  }
  if (t >= projeBas && t <= son && !egri.some((x) => x.gun === t)) egri.push({ gun: t, plan: projeYuzde(t, "plan"), gercek: projeYuzde(t, "gercek") });
  egri.sort((a, b) => a.gun - b.gun);

  return {
    satirlar, bag, projeBas, projeBit, bugun: t, tutarBazli,
    planYuzde: projeYuzde(t, "plan"), gercekYuzde: projeYuzde(t, "gercek"),
    kritikSayisi: satirlar.filter((s) => !s.ozet && s.kritik).length,
    gecikenSayisi: satirlar.filter((s) => s.gecikiyor).length,
    egri,
  };
}
