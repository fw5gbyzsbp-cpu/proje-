import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";

/** Göreli yönlendirme: sunucu/vekil arkasında da doğru adrese gider */
const git = (yol: string) => new Response(null, { status: 303, headers: { Location: yol } });

/** Gelen raporu "okundu" işaretleyip asıl sayfaya yönlendirir (yalnızca alıcı) */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await mevcutKullanici();
  if (!u) return git("/giris");
  const { id } = await params;
  const r = /^[0-9a-f-]{36}$/i.test(id) ? await prisma.raporGonderimi.findFirst({ where: { id, aliciId: u.id } }) : null;
  if (!r) return git("/raporlar");
  // Bağlantı ön yüklemesi (prefetch) okundu sayılmaz; yalnızca gerçek açılış
  const onYukleme = req.headers.get("next-router-prefetch") || /prefetch/i.test(req.headers.get("sec-purpose") ?? req.headers.get("purpose") ?? "");
  const hedef = /^\/(?![/\\])/.test(r.href) ? r.href : "/raporlar";
  if (onYukleme) return git(hedef);
  if (!r.okunduAt) await prisma.raporGonderimi.update({ where: { id }, data: { okunduAt: new Date() } });
  return git(hedef);
}
