import { redirect } from "next/navigation";
import { HardHat } from "lucide-react";
import { mevcutKullanici } from "@/modules/auth/oturum";
import { girisEylemi } from "@/modules/auth/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, Girdi } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import { SwKayit } from "@/offline/SwKayit";

export const metadata = { title: "Giriş" };
export const dynamic = "force-dynamic";

export default async function GirisSayfasi() {
  if (await mevcutKullanici()) redirect("/");
  const ayar = await prisma.sirketAyarlari.findUnique({ where: { id: 1 } });
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-900 px-4">
      <SwKayit temizle />
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="grid size-12 place-items-center rounded-xl bg-marka-600 text-white"><HardHat className="size-7" /></div>
          <h1 className="mt-3 text-xl font-semibold text-white">İnşaat ERP</h1>
          {ayar?.unvan && <p className="text-sm text-slate-400">{ayar.unvan}</p>}
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-xl">
          <EylemFormu eylem={girisEylemi} className="space-y-4">
            <Alan etiket="E-posta">
              <Girdi name="eposta" type="email" autoComplete="username" required autoFocus />
            </Alan>
            <Alan etiket="Şifre">
              <Girdi name="sifre" type="password" autoComplete="current-password" required />
            </Alan>
            <GonderButonu className="w-full">Giriş Yap</GonderButonu>
          </EylemFormu>
        </div>
      </div>
    </div>
  );
}
