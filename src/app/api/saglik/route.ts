import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/** GET /api/saglik → sunucu ve veritabanı çalışıyor mu (Docker sağlık kontrolü, izleme servisleri) */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ durum: "ok", zaman: new Date().toISOString() });
  } catch {
    return Response.json({ durum: "veritabani-yok" }, { status: 503 });
  }
}
