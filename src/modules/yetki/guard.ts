import "server-only";
import { redirect } from "next/navigation";
import { mevcutKullanici, type OturumKullanicisi } from "@/modules/auth/oturum";
import { lisansDurumu } from "@/modules/lisans/service";
import type { Yetki } from "./katalog";

export class IslemHatasi extends Error {
  constructor(message: string, public kod: "YETKI" | "LISANS" | "OTURUM" | "DOGRULAMA" | "BULUNAMADI" = "DOGRULAMA") {
    super(message);
  }
}

export const adminMi = (u: OturumKullanicisi) => u.role.kod === "ADMIN";

/** Genel rol yetkisi */
export function yetkiVar(u: OturumKullanicisi, yetki: Yetki): boolean {
  return u.role.yetkiler.includes(yetki);
}

/** Projeye özel rol tanımlıysa o geçerlidir; değilse kullanıcının genel rolü */
export function projeYetkisiVar(u: OturumKullanicisi, projeId: string, yetki: Yetki): boolean {
  if (adminMi(u)) return true;
  const uyelik = u.projeUyelikleri.find((p) => p.projeId === projeId);
  if (!uyelik) return u.role.yetkiler.includes("proje:tumunu-gor") && u.role.yetkiler.includes(yetki);
  return (uyelik.role ?? u.role).yetkiler.includes(yetki);
}

/** Kullanıcının bu projedeki rolü (projeye özel rol varsa o) */
export function projeRolId(u: OturumKullanicisi, projeId: string): string {
  return u.projeUyelikleri.find((p) => p.projeId === projeId)?.role?.id ?? u.role.id;
}

export function erisilebilirProjeIdleri(u: OturumKullanicisi): string[] | "TUMU" {
  return adminMi(u) || u.role.yetkiler.includes("proje:tumunu-gor") ? "TUMU" : u.projeUyelikleri.map((p) => p.projeId);
}

/** Sayfa koruması: oturum yoksa girişe yönlendirir */
export async function oturumGerekli(): Promise<OturumKullanicisi> {
  const u = await mevcutKullanici();
  if (!u) redirect("/giris");
  return u;
}

export async function sayfaYetkisi(yetki: Yetki): Promise<OturumKullanicisi> {
  const u = await oturumGerekli();
  if (!yetkiVar(u, yetki)) redirect("/yetkisiz");
  return u;
}

export async function projeSayfaYetkisi(projeId: string, yetki: Yetki): Promise<OturumKullanicisi> {
  const u = await oturumGerekli();
  if (!projeYetkisiVar(u, projeId, yetki)) redirect("/yetkisiz");
  return u;
}

/**
 * Yazma işlemi koruması (server action içinde):
 * oturum + yetki + lisansın yazılabilir olması (süresi dolmuşsa salt okunur).
 */
export async function islemYetkisi(yetki: Yetki, opt: { projeId?: string; lisansHaric?: boolean } = {}): Promise<OturumKullanicisi> {
  const u = await mevcutKullanici();
  if (!u) throw new IslemHatasi("Oturumunuz sona erdi. Lütfen tekrar giriş yapın.", "OTURUM");
  const ok = opt.projeId ? projeYetkisiVar(u, opt.projeId, yetki) : yetkiVar(u, yetki);
  if (!ok) throw new IslemHatasi("Bu işlem için yetkiniz yok.", "YETKI");
  if (!opt.lisansHaric) {
    const l = await lisansDurumu();
    if (!l.yazilabilir) throw new IslemHatasi(`Sistem salt okunur: ${l.mesaj}`, "LISANS");
  }
  return u;
}
