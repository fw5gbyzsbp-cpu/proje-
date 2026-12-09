import type { BelgeTipi } from "@prisma/client";
import { CheckCircle2, XCircle } from "lucide-react";
import type { OturumKullanicisi } from "@/modules/auth/oturum";
import { adimiOnaylayabilir, onayTalebiDetay } from "@/modules/onay/service";
import { onayKarari } from "@/modules/satinalma/actions";
import { formatPara } from "@/lib/para";
import { zamanTR } from "@/lib/etiket";
import { EylemFormu, GonderButonu } from "./form";
import { Alan, Kart, MetinAlani, clsx } from "./ui";

/** Belgenin açık onay adımı (onayla/reddet) ve onay geçmişi */
export async function OnayKarti({ u, belgeTipi, belgeId }: { u: OturumKullanicisi; belgeTipi: BelgeTipi; belgeId: string }) {
  const onaylar = await onayTalebiDetay(belgeTipi, belgeId);
  if (!onaylar.length) return null;
  const acik = onaylar.find((o) => o.durum === "ONAYDA");
  const adim = acik?.rota.adimlar.find((a) => a.sira === acik.mevcutSira);
  const yetkili = !!acik && !!adim && adimiOnaylayabilir(u, adim, acik.projeId);
  return (
    <Kart className={clsx("mb-5", yetkili && "ring-2 ring-amber-300")}
      baslik={acik ? (yetkili ? "Onayınız bekleniyor" : `${adim?.role?.ad ?? adim?.user?.adSoyad ?? ""} onayı bekleniyor`) : "Onay geçmişi"}
      aciklama={acik ? `${acik.ozet ?? ""}${acik.tutar && Number(acik.tutar) ? ` · ${formatPara(acik.tutar)} (KDV hariç)` : ""}` : undefined}>
      {acik && yetkili && (
        <EylemFormu eylem={onayKarari} className="mb-4 space-y-3">
          <input type="hidden" name="onayTalebiId" value={acik.id} />
          <Alan etiket="Not" ipucu="Reddederken zorunlu"><MetinAlani name="aciklama" /></Alan>
          <div className="flex flex-wrap gap-2">
            <GonderButonu name="karar" value="ONAYLANDI"><CheckCircle2 className="size-4" /> Onayla</GonderButonu>
            <GonderButonu name="karar" value="REDDEDILDI" tur="tehlike"><XCircle className="size-4" /> Reddet</GonderButonu>
          </div>
        </EylemFormu>
      )}
      <ol className="space-y-2 text-sm">
        {onaylar.slice(0, 3).map((o) => (
          <li key={o.id}>
            <div className="text-xs font-semibold text-slate-500">{o.rota.ad} · {zamanTR(o.createdAt)}</div>
            <ul className="mt-1 space-y-1">
              {o.rota.adimlar.map((a) => {
                const islem = o.islemler.filter((x) => x.sira === a.sira).at(-1);
                const bekliyor = o.durum === "ONAYDA" && a.sira === o.mevcutSira;
                return (
                  <li key={a.id} className="flex items-start gap-2">
                    <span className={clsx("mt-1.5 size-2 shrink-0 rounded-full", islem?.karar === "ONAYLANDI" ? "bg-emerald-500" : islem?.karar === "REDDEDILDI" ? "bg-red-500" : bekliyor ? "bg-amber-400" : "bg-slate-200")} />
                    <span>{a.role?.ad ?? a.user?.adSoyad}{islem && <span className="text-xs text-slate-500"> · {islem.karar === "ONAYLANDI" ? "onayladı" : "reddetti"}: {islem.user.adSoyad}{islem.aciklama && ` “${islem.aciklama}”`}</span>}{bekliyor && <span className="text-xs text-amber-700"> · bekliyor</span>}</span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </Kart>
  );
}
