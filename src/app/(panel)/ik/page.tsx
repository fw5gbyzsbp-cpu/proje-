import Link from "next/link";
import { Download } from "lucide-react";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { belgeDurumu, BELGE_TURU, IZIN_TURU, ikOzeti } from "@/modules/ik/service";
import { bordroAktarildi } from "@/modules/ik/actions";
import { EylemFormu } from "@/components/form";
import { BosDurum, Istatistik, Kart, Rozet, SayfaBasligi, Tablo, Uyari } from "@/components/ui";
import { tarihTR, zamanTR } from "@/lib/etiket";
import { IkSekmeleri, IzinKararButonu } from "./ortak";

export const metadata = { title: "İnsan Kaynakları" };

export default async function IkOzet() {
  await sayfaYetkisi("ik:yonet");
  const o = await ikOzeti();
  const ay = (k: { yil: number; ay: number }) => `${k.yil}-${String(k.ay).padStart(2, "0")}`;
  return (
    <>
      <SayfaBasligi baslik="İnsan Kaynakları" aciklama="Özlük, belge süreleri, izinler, SGK ve bordro aktarımı tek yerde." />
      <IkSekmeleri aktif="/ik" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Aktif personel" deger={String(o.kadrolu + o.taseron)} alt={`${o.kadrolu} kadrolu · ${o.taseron} taşeron`} />
        <Istatistik etiket="Süresi geçmiş belge" deger={String(o.gecmisBelge)} alt={`${o.yaklasanBelge} belge 30 gün içinde doluyor`} renk={o.gecmisBelge ? "kirmizi" : undefined} />
        <Istatistik etiket="Onay bekleyen izin" deger={String(o.bekleyenIzin.length)} />
        <Istatistik etiket="Bugün izinde" deger={String(o.izinde.length)} />
      </div>

      {o.gecmisBelge > 0 && <div className="mb-5"><Uyari tur="hata">Süresi geçmiş İSG eğitimi / sağlık raporu olan personeli sahada çalıştırmak idari para cezasına ve iş kazasında işveren kusuruna yol açar.</Uyari></div>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Kart baslik="Belge uyarıları" aciklama="Süresi geçmiş veya 30 gün içinde dolacak belgeler" govdeSinifi="p-0 sm:p-0">
          {o.belgeler.length === 0 ? <div className="p-4"><BosDurum baslik="Uyarı yok" aciklama="Tüm belgeler geçerli." /></div> : (
            <Tablo>
              <thead><tr><th>Personel</th><th>Belge</th><th>Bitiş</th><th className="text-right">Durum</th></tr></thead>
              <tbody>
                {o.belgeler.map((b) => { const dr = belgeDurumu(b.gecerlilikBitis); return (
                  <tr key={b.id} data-belge-uyari={b.ad}>
                    <td><Link href={`/personel/${b.personel.id}`} className="font-medium hover:underline">{b.personel.adSoyad}</Link>{b.personel.taseron && <div className="text-xs text-slate-500">{b.personel.taseron.unvan}</div>}</td>
                    <td>{b.ad}<div className="text-xs text-slate-500">{BELGE_TURU[b.tur]}</div></td>
                    <td className="rakam">{tarihTR(b.gecerlilikBitis)}</td>
                    <td className="text-right"><Rozet renk={dr.renk}>{dr.ad}</Rozet></td>
                  </tr>
                ); })}
              </tbody>
            </Tablo>
          )}
        </Kart>

        <Kart baslik="Onay bekleyen izinler" govdeSinifi="p-0 sm:p-0">
          {o.bekleyenIzin.length === 0 ? <div className="p-4"><BosDurum baslik="Bekleyen izin yok" /></div> : (
            <Tablo>
              <thead><tr><th>Personel</th><th>İzin</th><th>Tarih</th><th className="text-right">Karar</th></tr></thead>
              <tbody>
                {o.bekleyenIzin.map((i) => (
                  <tr key={i.id} data-izin={i.personel.adSoyad}>
                    <td><Link href={`/personel/${i.personel.id}`} className="font-medium hover:underline">{i.personel.adSoyad}</Link></td>
                    <td>{IZIN_TURU[i.tur]}<div className="rakam text-xs text-slate-500">{Number(i.gun)} gün</div></td>
                    <td className="rakam text-xs">{tarihTR(i.baslangic)} – {tarihTR(i.bitis)}</td>
                    <td className="text-right"><div className="flex justify-end gap-1"><IzinKararButonu id={i.id} karar="ONAYLA" /><IzinKararButonu id={i.id} karar="REDDET" /></div></td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>

        <Kart baslik="Bugün izinde olanlar" govdeSinifi="p-0 sm:p-0">
          {o.izinde.length === 0 ? <div className="p-4"><BosDurum baslik="Bugün izinde kimse yok" /></div> : (
            <ul className="divide-y divide-slate-100">
              {o.izinde.map((i) => (
                <li key={i.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <Link href={`/personel/${i.personel.id}`} className="font-medium hover:underline">{i.personel.adSoyad}</Link>
                  <span className="text-slate-500">{IZIN_TURU[i.tur]} · {tarihTR(i.bitis)} tarihine kadar</span>
                </li>
              ))}
            </ul>
          )}
        </Kart>

        <Kart baslik="SGK / kimlik eksikleri" aciklama="Kadrolu aktif personelde SGK giriş tarihi veya TC kimlik no boş" govdeSinifi="p-0 sm:p-0">
          {o.sgkEksik.length === 0 ? <div className="p-4"><BosDurum baslik="Eksik yok" /></div> : (
            <ul className="divide-y divide-slate-100">
              {o.sgkEksik.map((p) => (
                <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm" data-sgk-eksik={p.adSoyad}>
                  <Link href={`/personel/${p.id}`} className="font-medium hover:underline">{p.adSoyad}</Link>
                  <span className="flex gap-1">{!p.sgkGirisTarihi && <Rozet renk="kirmizi">SGK girişi yok</Rozet>}{!p.tcKimlikNo && <Rozet renk="sari">TC yok</Rozet>}</span>
                </li>
              ))}
            </ul>
          )}
        </Kart>

        <Kart baslik="Aylık puantaj kapanışları ve bordro aktarımı" aciklama="Şantiyede kapatılan aylar. Aktarım dosyasını bordro programına yükleyip işaretleyin." className="lg:col-span-2" govdeSinifi="p-0 sm:p-0">
          {o.kapanislar.length === 0 ? <div className="p-4"><BosDurum baslik="Kapatılmış ay yok" aciklama="Proje → Puantaj → Aylık sayfasından ay kapatılır." /></div> : (
            <Tablo>
              <thead><tr><th>Proje</th><th>Ay</th><th>Kapanış</th><th>Bordro</th><th className="text-right">İşlem</th></tr></thead>
              <tbody>
                {o.kapanislar.map((k) => (
                  <tr key={k.id} data-kapanis={`${k.proje.kod}-${ay(k)}`}>
                    <td><Link href={`/projeler/${k.proje.id}/puantaj/aylik?ay=${ay(k)}`} className="hover:underline">{k.proje.kod} · {k.proje.ad}</Link></td>
                    <td className="rakam">{k.ay}/{k.yil}</td>
                    <td className="text-xs text-slate-500">{zamanTR(k.kapanis)}</td>
                    <td>{k.bordroyaAktarildi ? <Rozet renk="yesil">Aktarıldı · {tarihTR(k.bordroyaAktarildi)}</Rozet> : <Rozet renk="sari">Bekliyor</Rozet>}</td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <a href={`/api/puantaj/aylik?projeId=${k.proje.id}&ay=${ay(k)}&bicim=bordro`} className="inline-flex items-center gap-1 text-xs text-marka-700 hover:underline"><Download className="size-3.5" /> Aktarım dosyası</a>
                        <EylemFormu eylem={bordroAktarildi} mesajGizle className="inline">
                          <input type="hidden" name="id" value={k.id} />
                          <button className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50">{k.bordroyaAktarildi ? "Geri al" : "Aktarıldı işaretle"}</button>
                        </EylemFormu>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tablo>
          )}
        </Kart>
      </div>
    </>
  );
}
