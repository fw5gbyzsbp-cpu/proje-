import { prisma } from "@/lib/prisma";
import { apiDogrula } from "@/modules/api/anahtar";
import type { ApiKapsam } from "@/modules/api/kaynaklar";

/**
 * Kalibre salt okunur entegrasyon API'si (v1)
 *   GET /api/v1/{kaynak}?limit=100&sonra=<id>&degisen=2026-12-01&projeId=<uuid>
 *   Authorization: Bearer klb_…
 * Yanıt: { veri: [...], sonraki: "<id>" | null }  — sonraki varsa ?sonra=<sonraki> ile devam edin.
 * Tutarlar metin (ondalık kaybı olmasın diye), tarihler ISO 8601.
 */
type Sorgu = { limit: number; sonra?: string; degisen?: Date; projeId?: string; bas?: Date; bit?: Date };
type Tanim = { kapsam: ApiKapsam; getir: (q: Sorgu) => Promise<{ id: string }[]> };

const sayfa = (q: Sorgu) => ({ take: q.limit + 1, ...(q.sonra ? { cursor: { id: q.sonra }, skip: 1 } : {}), orderBy: { id: "asc" as const } });
const tarihAraligi = (q: Sorgu) => (q.bas || q.bit ? { tarih: { ...(q.bas ? { gte: q.bas } : {}), ...(q.bit ? { lte: q.bit } : {}) } } : {});

const KAYNAKLAR: Record<string, Tanim> = {
  projeler: { kapsam: "proje:read", getir: (q) => prisma.proje.findMany({ where: { deletedAt: null, ...(q.degisen ? { updatedAt: { gte: q.degisen } } : {}) }, select: { id: true, kod: true, ad: true, durum: true, il: true, ilce: true, baslangic: true, isverenCariId: true, updatedAt: true }, ...sayfa(q) }) },
  cariler: { kapsam: "cari:read", getir: (q) => prisma.cari.findMany({ where: { deletedAt: null, ...(q.degisen ? { updatedAt: { gte: q.degisen } } : {}) }, select: { id: true, unvan: true, tipler: true, vergiNo: true, vergiDairesi: true, tcKimlikNo: true, telefon: true, eposta: true, adres: true, iban: true, kod: true, disSistemId: true, updatedAt: true }, ...sayfa(q) }) },
  faturalar: { kapsam: "fatura:read", getir: (q) => prisma.fatura.findMany({ where: { ...(q.projeId ? { projeId: q.projeId } : {}), ...tarihAraligi(q), ...(q.degisen ? { updatedAt: { gte: q.degisen } } : {}) }, include: { kalemler: { orderBy: { siraNo: "asc" } }, cari: { select: { unvan: true, vergiNo: true } } }, ...sayfa(q) }) },
  hakedisler: { kapsam: "hakedis:read", getir: (q) => prisma.hakedis.findMany({ where: { durum: { in: ["ONAYLANDI", "ODENDI"] }, ...(q.projeId ? { sozlesme: { projeId: q.projeId } } : {}), ...(q.degisen ? { updatedAt: { gte: q.degisen } } : {}) }, include: { sozlesme: { select: { no: true, tip: true, projeId: true, cariId: true } }, kesintiler: true }, ...sayfa(q) }) },
  "finans-hareketleri": { kapsam: "finans:read", getir: (q) => prisma.finansHareketi.findMany({ where: { ...(q.projeId ? { projeId: q.projeId } : {}), ...tarihAraligi(q) }, ...sayfa(q) }) },
  maliyet: { kapsam: "maliyet:read", getir: (q) => prisma.maliyetHareketi.findMany({ where: { ...(q.projeId ? { projeId: q.projeId } : {}), ...tarihAraligi(q) }, ...sayfa(q) }) },
  puantaj: { kapsam: "puantaj:read", getir: (q) => prisma.puantaj.findMany({ where: { deletedAt: null, ...(q.projeId ? { projeId: q.projeId } : {}), ...tarihAraligi(q) }, select: { id: true, projeId: true, personelId: true, tarih: true, durum: true, gunDegeri: true, fazlaMesaiSaat: true, personel: { select: { adSoyad: true, tcKimlikNo: true, taseronCariId: true } } }, ...sayfa(q) }) },
};

const json = (v: unknown) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x)));

export async function GET(req: Request, { params }: { params: Promise<{ kaynak: string }> }) {
  const { kaynak } = await params;
  const t = KAYNAKLAR[kaynak];
  if (!t) return Response.json({ hata: "Bilinmeyen kaynak", kaynaklar: Object.keys(KAYNAKLAR) }, { status: 404 });
  const dogrula = await apiDogrula(req, t.kapsam);
  if (!dogrula.ok) return dogrula.yanit;
  const p = new URL(req.url).searchParams;
  const uuidMi = (s: string | null) => (s && /^[0-9a-f-]{36}$/i.test(s) ? s : undefined);
  const tarih = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s)) ? new Date(s) : undefined);
  const q: Sorgu = {
    limit: Math.min(Math.max(Number(p.get("limit")) || 100, 1), 500),
    sonra: uuidMi(p.get("sonra")), projeId: uuidMi(p.get("projeId")),
    degisen: tarih(p.get("degisen")), bas: tarih(p.get("bas")), bit: tarih(p.get("bit")),
  };
  const satirlar = await t.getir(q);
  const fazla = satirlar.length > q.limit;
  const veri = fazla ? satirlar.slice(0, q.limit) : satirlar;
  return Response.json({ veri: json(veri), sonraki: fazla ? veri[veri.length - 1].id : null });
}
