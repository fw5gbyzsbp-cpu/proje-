import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { CEVRIMDISI_EYLEMLER } from "@/modules/sync/kayitlar";

const govdeSema = z.object({
  istemciMutasyonId: z.string().uuid(),
  eylem: z.string(),
  girdiler: z.array(z.tuple([z.string(), z.string()])).max(2000),
  istemciZamani: z.number(),
  cihazId: z.string().uuid(),
});

/**
 * Çevrimdışı kuyruktaki tek bir kaydı uygular. İdempotent: aynı istemciMutasyonId
 * ikinci kez gelirse eylem tekrar çalıştırılmaz, ilk sonuç döndürülür.
 */
export async function POST(req: Request) {
  const u = await mevcutKullanici();
  if (!u) return Response.json({ ok: false, mesaj: "Oturum gerekli." }, { status: 401 });
  const g = govdeSema.safeParse(await req.json().catch(() => null));
  if (!g.success) return Response.json({ ok: false, mesaj: "Geçersiz istek." }, { status: 400 });
  const { istemciMutasyonId, eylem, girdiler, istemciZamani, cihazId } = g.data;

  const onceki = await prisma.syncMutasyon.findUnique({ where: { istemciMutasyonId } });
  if (onceki) {
    const s = onceki.sonucDetay as { ok?: boolean; mesaj?: string } | null;
    return Response.json({ ok: onceki.sonuc === "UYGULANDI", mesaj: s?.mesaj ?? "Daha önce işlendi.", tekrar: true });
  }
  const fn = CEVRIMDISI_EYLEMLER[eylem];
  if (!fn) return Response.json({ ok: false, mesaj: "Bu işlem çevrimdışı desteklenmiyor." }, { status: 400 });

  const fd = new FormData();
  for (const [k, v] of girdiler) fd.append(k, v);
  const sonuc = await fn({ ok: false }, fd);

  await prisma.cihaz.upsert({ where: { id: cihazId }, create: { id: cihazId, userId: u.id, sonSenkron: new Date() }, update: { sonSenkron: new Date() } });
  const projeId = fd.get("projeId")?.toString();
  await prisma.syncMutasyon.create({
    data: {
      istemciMutasyonId, cihazId, userId: u.id, varlik: eylem,
      varlikId: projeId && /^[0-9a-f-]{36}$/.test(projeId) ? projeId : istemciMutasyonId,
      islem: "CREATE", veri: Object.fromEntries(girdiler), istemciZamani: new Date(istemciZamani),
      sonuc: sonuc.ok ? "UYGULANDI" : "REDDEDILDI", sonucDetay: { ok: sonuc.ok, mesaj: sonuc.mesaj ?? null },
    },
  });
  return Response.json({ ok: sonuc.ok, mesaj: sonuc.mesaj });
}
