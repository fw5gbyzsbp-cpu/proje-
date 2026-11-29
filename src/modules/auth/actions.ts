"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cikisYap, girisYap, OTURUM_COOKIE } from "./oturum";
import type { EylemSonucu } from "@/lib/eylem";

export async function girisEylemi(_: EylemSonucu, fd: FormData): Promise<EylemSonucu> {
  const eposta = fd.get("eposta")?.toString() ?? "";
  const sifre = fd.get("sifre")?.toString() ?? "";
  if (!eposta || !sifre) return { ok: false, mesaj: "E-posta ve şifre girin.", zaman: Date.now() };
  const h = await headers();
  const r = await girisYap(eposta, sifre, { ip: h.get("x-forwarded-for")?.split(",")[0] ?? null, userAgent: h.get("user-agent") });
  if (!r.ok) return { ok: false, mesaj: r.hata, zaman: Date.now() };
  (await cookies()).set(OTURUM_COOKIE, r.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: r.sonaErme,
  });
  redirect("/");
}

export async function cikisEylemi() {
  await cikisYap();
  redirect("/giris");
}
