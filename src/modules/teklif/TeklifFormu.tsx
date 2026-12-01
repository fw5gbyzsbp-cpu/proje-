import type { ProjeTeklifi } from "@prisma/client";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, Girdi, Secim, SayiGirdi } from "@/components/ui";
import { MALIYET_ASAMASI, tarihInput } from "@/lib/etiket";
import { teklifGuncelle, teklifOlustur } from "./actions";

export type KesifSecenegi = { id: string; ad: string; revizyonlar: { id: string; revizyonNo: number; asama: "TEKLIF" | "UYGULAMA"; durum: string }[] };
export type PlanSecenegi = { id: string; revizyonNo: number; aciklama: string | null };

export function TeklifFormu({ projeId, kesifler, planlar, teklif, seciliRevizyonlar, varsayilanKdv }: {
  projeId: string; kesifler: KesifSecenegi[]; planlar: PlanSecenegi[]; teklif?: ProjeTeklifi; seciliRevizyonlar?: string[]; varsayilanKdv: string;
}) {
  const bugun = new Date().toISOString().slice(0, 10);
  const otuzGun = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return (
    <EylemFormu eylem={teklif ? teklifGuncelle : teklifOlustur} className="space-y-4">
      <input type="hidden" name="projeId" value={projeId} />
      {teklif && <input type="hidden" name="teklifId" value={teklif.id} />}
      <fieldset className="rounded-lg bg-slate-50 p-3">
        <legend className="px-1 text-xs font-semibold text-slate-600">Doğrudan maliyet: teklife dahil keşifler</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {kesifler.map((k) => {
            const secili = k.revizyonlar.find((r) => seciliRevizyonlar?.includes(r.id))?.id ?? (teklif ? "" : k.revizyonlar[0]?.id ?? "");
            return (
              <Alan key={k.id} etiket={k.ad}>
                <Secim name="revizyonId" defaultValue={secili}>
                  <option value="">— Teklife dahil etme —</option>
                  {k.revizyonlar.map((r) => <option key={r.id} value={r.id}>Rev-{r.revizyonNo} · {MALIYET_ASAMASI[r.asama].ad}</option>)}
                </Secim>
              </Alan>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Alan etiket="Dolaylı maliyet planı">
          <Secim name="dolayliPlanId" defaultValue={teklif ? s(teklif.dolayliPlanId) : planlar[0]?.id ?? ""}>
            <option value="">— Dolaylı maliyet yok —</option>
            {planlar.map((p) => <option key={p.id} value={p.id}>Plan-{p.revizyonNo}{p.aciklama ? ` · ${p.aciklama}` : ""}</option>)}
          </Secim>
        </Alan>
        <Alan etiket="Risk payı (%)" ipucu="Beklenmeyen giderler; doğrudan maliyet üzerinden"><SayiGirdi name="riskOrani" defaultValue={teklif ? s(teklif.riskOrani) : "3"} /></Alan>
        <Alan etiket="Firma kârı (%)" zorunlu ipucu="Toplam maliyet üzerinden"><SayiGirdi name="karOrani" defaultValue={teklif ? s(teklif.karOrani) : "15"} required /></Alan>
        <Alan etiket="İndirim (₺)" ipucu="Pazarlık indirimi, kârdan düşer"><SayiGirdi name="indirimTutari" defaultValue={teklif && Number(teklif.indirimTutari) ? s(teklif.indirimTutari) : ""} /></Alan>
        <Alan etiket="Teklif tarihi" zorunlu><Girdi type="date" name="tarih" defaultValue={teklif ? tarihInput(teklif.tarih) : bugun} required /></Alan>
        <Alan etiket="Geçerlilik tarihi"><Girdi type="date" name="gecerlilikTarihi" defaultValue={teklif ? tarihInput(teklif.gecerlilikTarihi) : otuzGun} /></Alan>
        <Alan etiket="KDV (%)"><SayiGirdi name="kdvOrani" defaultValue={teklif ? s(teklif.kdvOrani) : varsayilanKdv} /></Alan>
        <Alan etiket="Açıklama"><Girdi name="aciklama" defaultValue={s(teklif?.aciklama)} /></Alan>
      </div>
      <GonderButonu>{teklif ? "Yeniden hesapla ve kaydet" : "Teklifi hesapla"}</GonderButonu>
    </EylemFormu>
  );
}
