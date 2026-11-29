import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { IslemHatasi } from "@/modules/yetki/guard";

/** Server action → form sonucu */
export type EylemSonucu = { ok: boolean; mesaj?: string; hatalar?: Record<string, string>; zaman?: number };

export const BOS_SONUC: EylemSonucu = { ok: false };

export async function eylem(fn: () => Promise<string | void>): Promise<EylemSonucu> {
  try {
    const mesaj = await fn();
    return { ok: true, mesaj: mesaj ?? "Kaydedildi.", zaman: Date.now() };
  } catch (e) {
    // redirect()/notFound() hatalarını yeniden fırlat
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    if (e instanceof ZodError) {
      const hatalar: Record<string, string> = {};
      for (const i of e.issues) hatalar[i.path.join(".")] ??= i.message;
      return { ok: false, mesaj: "Formda hatalı alanlar var.", hatalar, zaman: Date.now() };
    }
    if (e instanceof IslemHatasi) return { ok: false, mesaj: e.message, zaman: Date.now() };
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002") return { ok: false, mesaj: "Bu kayıt zaten mevcut (tekrarlanan kod/numara).", zaman: Date.now() };
      if (e.code === "P2003") return { ok: false, mesaj: "Bu kayıt başka kayıtlarda kullanıldığı için işlem yapılamadı.", zaman: Date.now() };
    }
    console.error(e);
    return { ok: false, mesaj: "Beklenmeyen bir hata oluştu.", zaman: Date.now() };
  }
}

/** FormData → düz nesne (boş string → undefined) */
export function formNesnesi(fd: FormData): Record<string, string | undefined> {
  const o: Record<string, string | undefined> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (typeof v === "string") o[k] = v.trim() === "" ? undefined : v.trim();
  }
  return o;
}
