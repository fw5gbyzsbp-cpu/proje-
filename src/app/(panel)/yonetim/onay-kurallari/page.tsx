import { Plus, Trash2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { adimEkle, adimSil, rotaAktiflik, rotaOlustur } from "@/modules/onay/actions";
import { BELGE_TIPI_AD } from "@/modules/onay/service";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Acilir, Alan, Girdi, Kart, Rozet, SayfaBasligi, SayiGirdi, Secim, Uyari, butonSinifi } from "@/components/ui";
import { formatPara } from "@/lib/para";

export const metadata = { title: "Onay Kuralları" };

export default async function OnayKurallari() {
  await sayfaYetkisi("onay-kurali:yonet");
  const [rotalar, roller, kullanicilar, projeler] = await Promise.all([
    prisma.onayRotasi.findMany({ include: { adimlar: { orderBy: { sira: "asc" }, include: { role: true, user: true } }, proje: { select: { ad: true } }, _count: { select: { talepler: { where: { durum: "ONAYDA" } } } } }, orderBy: [{ belgeTipi: "asc" }, { oncelik: "desc" }] }),
    prisma.role.findMany({ where: { kod: { not: "ADMIN" } }, orderBy: { ad: "asc" } }),
    prisma.user.findMany({ where: { aktif: true }, select: { id: true, adSoyad: true }, orderBy: { adSoyad: "asc" } }),
    prisma.proje.findMany({ where: { deletedAt: null }, select: { id: true, ad: true }, orderBy: { ad: "asc" } }),
  ]);
  return (
    <>
      <SayfaBasligi baslik="Onay Kuralları" aciklama="Hangi belge kimlerin onayından, hangi sırayla geçer. Tutar limiti olan adımda belge tutarı limitin altındaysa onay orada biter." />
      <div className="mb-5"><Uyari>Örnek: <b>Sipariş</b> → 1) Proje Müdürü (≤ 250.000 ₺ ise son onay) → 2) Genel Müdür. Böylece 180.000 ₺&apos;lik sipariş yalnızca Proje Müdürü&apos;nden, 600.000 ₺&apos;lik sipariş ikisinden de geçer. Projeye özel kural, genel kuralın yerine geçer.</Uyari></div>
      <div className="space-y-4">
        {rotalar.map((r) => (
          <Kart key={r.id} baslik={<span className="inline-flex flex-wrap items-center gap-2">{r.ad} <Rozet renk="mavi">{BELGE_TIPI_AD[r.belgeTipi] ?? r.belgeTipi}</Rozet>{r.proje ? <Rozet renk="turuncu">{r.proje.ad}</Rozet> : <Rozet>Tüm projeler</Rozet>}{!r.aktif && <Rozet renk="kirmizi">Devre dışı</Rozet>}</span>}
            aciklama={r._count.talepler ? `${r._count.talepler} belge bu kuralla onay bekliyor` : undefined}
            eylem={<EylemFormu eylem={rotaAktiflik} mesajGizle><input type="hidden" name="id" value={r.id} /><GonderButonu tur="hayalet" kucuk>{r.aktif ? "Devre dışı bırak" : "Etkinleştir"}</GonderButonu></EylemFormu>}>
            {r.adimlar.length === 0 ? <p className="mb-3 text-sm text-slate-500">Adım yok — bu kural etkisiz.</p> : (
              <ol className="mb-4 flex flex-wrap items-center gap-2">
                {r.adimlar.map((a, i) => (
                  <li key={a.id} className="flex items-center gap-2">
                    {i > 0 && <span className="text-slate-400">→</span>}
                    <span className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
                      <b>{a.sira}.</b> {a.role?.ad ?? a.user?.adSoyad}
                      {a.limitTutar && <span className="text-xs text-slate-500">≤ {formatPara(a.limitTutar)} ise son</span>}
                      <EylemFormu eylem={adimSil} onay="Adım silinsin mi?" mesajGizle className="inline"><input type="hidden" name="id" value={a.id} /><button className="rounded p-1 hover:bg-red-50" aria-label="Adımı sil"><Trash2 className="size-3.5 text-red-600" /></button></EylemFormu>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <EylemFormu eylem={adimEkle} sifirla className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="rotaId" value={r.id} />
              <Alan etiket="Onaylayan rol"><Secim name="roleId" className="w-48"><option value="">—</option>{roller.map((x) => <option key={x.id} value={x.id}>{x.ad}</option>)}</Secim></Alan>
              <Alan etiket="veya kişi"><Secim name="userId" className="w-44"><option value="">—</option>{kullanicilar.map((x) => <option key={x.id} value={x.id}>{x.adSoyad}</option>)}</Secim></Alan>
              <Alan etiket="Tutar limiti (₺)" ipucu="Altındaysa son onay"><SayiGirdi name="limitTutar" className="w-36" /></Alan>
              <GonderButonu kucuk tur="ikincil"><Plus className="size-3.5" /> Adım ekle</GonderButonu>
            </EylemFormu>
          </Kart>
        ))}
      </div>
      <Kart className="mt-5">
        <Acilir ozet={<span className={butonSinifi("ikincil")}><Plus className="size-4" /> Yeni kural (ör. projeye özel)</span>}>
          <EylemFormu eylem={rotaOlustur} sifirla className="flex flex-wrap items-end gap-2">
            <Alan etiket="Kural adı"><Girdi name="ad" placeholder="Okul projesi sipariş onayı" required /></Alan>
            <Alan etiket="Belge"><Secim name="belgeTipi"><option value="SATIN_ALMA_TALEBI">Satın alma talebi</option><option value="SIPARIS">Satın alma siparişi</option><option value="SOZLESME">Sözleşme</option><option value="HAKEDIS">Hakediş</option></Secim></Alan>
            <Alan etiket="Proje"><Secim name="projeId"><option value="">Tüm projeler</option>{projeler.map((p) => <option key={p.id} value={p.id}>{p.ad}</option>)}</Secim></Alan>
            <GonderButonu kucuk>Oluştur</GonderButonu>
          </EylemFormu>
        </Acilir>
      </Kart>
    </>
  );
}
