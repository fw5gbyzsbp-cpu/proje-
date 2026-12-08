import { redirect } from "next/navigation";
import { KalibreAmblem } from "@/components/logo";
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
    <div className="grid min-h-dvh place-items-center bg-[radial-gradient(120%_90%_at_50%_0%,#2a2a30_0%,#111113_55%,#050506_100%)] px-4">
      <SwKayit temizle />
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <KalibreAmblem boyut={76} className="drop-shadow-[0_10px_30px_rgba(212,166,74,0.18)]" />
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-marka-100">Kalibre</h1>
          <p className="mt-1.5 text-[10px] font-semibold tracking-[0.32em] text-marka-300/70">İNŞAAT YÖNETİM SİSTEMİ</p>
          {ayar?.unvan && <p className="mt-3 text-sm text-slate-400">{ayar.unvan}</p>}
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-marka-500/20">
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
