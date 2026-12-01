import { prisma } from "@/lib/prisma";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { projeYetkisiVar } from "@/modules/yetki/guard";
import { dosyaOku } from "@/modules/dokuman/depo";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await mevcutKullanici();
  if (!u) return new Response("Oturum gerekli", { status: 401 });
  const { id } = await params;
  const d = await prisma.dosya.findUnique({ where: { id } }).catch(() => null);
  if (!d || d.deletedAt || !d.projeId) return new Response("Bulunamadı", { status: 404 });
  if (!projeYetkisiVar(u, d.projeId, "dokuman:goruntule")) return new Response("Yetkisiz", { status: 403 });
  const icerik = await dosyaOku(d.depolamaYolu);
  // Tarayıcıda açılabilecek güvenli türler satır içi, diğerleri indirme
  const satirIci = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(d.mimeTipi);
  return new Response(new Uint8Array(icerik), {
    headers: {
      "Content-Type": satirIci ? d.mimeTipi : "application/octet-stream",
      "Content-Disposition": `${satirIci ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.ad)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
