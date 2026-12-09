import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { ApiKapsam } from "./kaynaklar";

export const anahtarHash = (a: string) => createHash("sha256").update(a).digest("hex");
export const yeniAnahtar = () => `klb_${randomBytes(24).toString("base64url")}`;

/** Authorization: Bearer klb_… → geçerli anahtar ve kapsam kontrolü */
export async function apiDogrula(req: Request, kapsam: ApiKapsam): Promise<{ ok: true } | { ok: false; yanit: Response }> {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(klb_[A-Za-z0-9_-]{20,})$/.exec(h.trim());
  const hata = (status: number, mesaj: string) => ({ ok: false as const, yanit: Response.json({ hata: mesaj }, { status, headers: status === 401 ? { "WWW-Authenticate": "Bearer" } : undefined }) });
  if (!m) return hata(401, "API anahtarı gerekli (Authorization: Bearer klb_…)");
  const k = await prisma.apiAnahtari.findUnique({ where: { anahtarHash: anahtarHash(m[1]) } });
  if (!k || k.iptal) return hata(401, "Geçersiz veya iptal edilmiş anahtar");
  if (!k.yetkiler.includes(kapsam)) return hata(403, `Bu anahtarın '${kapsam}' yetkisi yok`);
  // Son kullanım: en fazla dakikada bir yazılır
  if (!k.sonKullanim || Date.now() - k.sonKullanim.getTime() > 60_000) await prisma.apiAnahtari.update({ where: { id: k.id }, data: { sonKullanim: new Date() } });
  return { ok: true };
}
