import Link from "next/link";
import { oturumGerekli, yetkiVar } from "@/modules/yetki/guard";
import { erisilebilirProjeler } from "@/modules/proje/service";
import { lisansDurumu } from "@/modules/lisans/service";
import { kullaniciOzeti } from "@/modules/kullanici/service";
import { prisma } from "@/lib/prisma";
import { aktifOturumKosulu } from "@/modules/auth/oturum";
import { bekleyenOnaylar } from "@/modules/onay/service";
import { PROJE_DURUM, tarihTR } from "@/lib/etiket";
import { BosDurum, ButonLink, Istatistik, Kart, Rozet, SayfaBasligi, Uyari } from "@/components/ui";

export const metadata = { title: "Ana Sayfa" };

export default async function AnaSayfa() {
  const u = await oturumGerekli();
  const [projeler, lisans, kullanici, aktifOturum, onaylar] = await Promise.all([
    erisilebilirProjeler(u), lisansDurumu(), kullaniciOzeti(), prisma.session.count({ where: aktifOturumKosulu() }), bekleyenOnaylar(u),
  ]);
  const yonetici = yetkiVar(u, "lisans:yonet");

  return (
    <>
      <SayfaBasligi baslik={`Merhaba, ${u.adSoyad.split(" ")[0]}`} aciklama="Projelerinizin genel durumu" />
      {lisans.kod === "YOK" && yonetici && (
        <div className="mb-5"><Uyari tur="uyari">Sistemi kullanmaya başlamak için <Link href="/yonetim/lisans" className="font-semibold underline">lisans dosyasını yükleyin</Link>.</Uyari></div>
      )}
      {onaylar.length > 0 && (
        <Link href="/onaylarim" className="mb-5 flex items-center justify-between rounded-xl bg-amber-50 px-4 py-3 text-sm ring-1 ring-amber-200 hover:ring-amber-400">
          <span><b>{onaylar.length}</b> belge onayınızı bekliyor</span><span className="font-medium text-amber-800">Onaylara git →</span>
        </Link>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Aktif projeler" deger={projeler.filter((p) => p.durum === "DEVAM_EDIYOR").length} alt={`toplam ${projeler.length}`} />
        <Istatistik etiket="Kullanıcılar" deger={`${kullanici.aktif} / ${kullanici.limit}`} alt="aktif / lisans" />
        <Istatistik etiket="Açık oturumlar" deger={`${aktifOturum} / ${lisans.yuk?.maxEszamanliOturum ?? 1}`} alt="eş zamanlı" />
        <Istatistik etiket="Lisans" deger={lisans.kalanGun !== undefined ? `${Math.max(lisans.kalanGun, 0)} gün` : "—"} alt={lisans.mesaj} renk={lisans.yazilabilir ? undefined : "kirmizi"} />
      </div>
      <Kart baslik="Projelerim" eylem={yetkiVar(u, "proje:yonet") && <ButonLink href="/projeler" kucuk>Tüm projeler</ButonLink>} govdeSinifi="p-0">
        {projeler.length === 0 ? (
          <div className="p-4"><BosDurum baslik="Henüz projeniz yok" aciklama={yetkiVar(u, "proje:yonet") ? "Projeler sayfasından yeni proje oluşturun." : "Bir projeye atanmanız için yöneticinize başvurun."} /></div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {projeler.slice(0, 8).map((p) => (
              <li key={p.id}>
                <Link href={`/projeler/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{p.ad}</div>
                    <div className="truncate text-xs text-slate-500">{p.kod} · {[p.il, p.ilce].filter(Boolean).join(" / ") || "Konum yok"} · başlangıç {tarihTR(p.baslangic)}</div>
                  </div>
                  <Rozet renk={PROJE_DURUM[p.durum].renk}>{PROJE_DURUM[p.durum].ad}</Rozet>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Kart>
    </>
  );
}
