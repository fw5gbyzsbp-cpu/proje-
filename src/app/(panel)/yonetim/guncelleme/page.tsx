import { RefreshCw } from "lucide-react";
import { sayfaYetkisi } from "@/modules/yetki/guard";
import { anahtarOku, ortam, sonSurum, yukluSurum } from "@/modules/guncelleme/service";
import { guncellemeAnahtariKaydet, guncellemeBaslat } from "@/modules/guncelleme/actions";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Kart, Rozet, SayfaBasligi, Uyari } from "@/components/ui";
import { zamanTR } from "@/lib/etiket";

export const metadata = { title: "Güncelleme" };
export const dynamic = "force-dynamic";

export default async function Guncelleme() {
  await sayfaYetkisi("ayar:yonet");
  const o = ortam();
  const yuklu = yukluSurum();
  const son = await sonSurum();
  const guncel = !!son && yuklu.kisa === son.kisa;
  const anahtarVar = !!anahtarOku();
  const komut = 'bash "$HOME/Library/Application Support/Kalibre/mac/guncelle.sh"';

  return (
    <>
      <SayfaBasligi baslik="Güncelleme" gonder={false} aciklama="Kalibre'nin yeni sürümünü internetten indirip kurar. Verileriniz korunur." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Kart baslik="Sürüm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-slate-500">Bu bilgisayardaki</dt>
            <dd data-yuklu-surum={yuklu.kisa ?? ""} className="rakam font-medium">{yuklu.kisa ?? "bilinmiyor"}</dd>
            <dt className="text-slate-500">En son çıkan</dt>
            <dd data-son-surum={son?.kisa ?? ""} className="rakam font-medium">{son ? <>{son.kisa} <span className="font-normal text-slate-500">· {zamanTR(new Date(son.tarih))}</span></> : "denetlenemedi (internet yok)"}</dd>
            {son && <><dt className="text-slate-500">Son değişiklik</dt><dd className="text-slate-700">{son.mesaj}</dd></>}
          </dl>
          <div className="mt-4">
            {!son ? <Uyari tur="uyari">{anahtarVar ? "Güncelleme sunucusuna ulaşılamadı. İnternet bağlantısını ve anahtarı kontrol edip sayfayı yenileyin." : "Son sürümü görmek için aşağıya güncelleme anahtarını kaydedin."}</Uyari>
              : guncel ? <Rozet renk="yesil">Kalibre güncel</Rozet>
              : <Rozet renk="sari">Yeni sürüm var</Rozet>}
          </div>
        </Kart>

        <Kart baslik="Güncelle">
          {o === "mac" ? (
            <div className="space-y-3 text-sm">
              <p>Düğmeye basınca yeni sürüm indirilir ve Kalibre kendini kurar (1-3 dakika). Sağ üstte bildirimler görünür; bitince Kalibre penceresi yeniden açılır. Yeni zip indirmeye ve Apple uyarısına gerek kalmaz.</p>
              {!anahtarVar && <Uyari tur="uyari">Önce aşağıdaki &quot;Güncelleme anahtarı&quot; kutusuna anahtarı kaydedin.</Uyari>}
              <EylemFormu eylem={guncellemeBaslat} onay="Kalibre güncellensin mi? Birkaç dakika kullanılamayacak.">
                <GonderButonu><RefreshCw className="size-4" /> {guncel ? "Yine de yeniden kur" : "Şimdi güncelle"}</GonderButonu>
              </EylemFormu>
              <p className="text-xs text-slate-500">Kalibre açılmıyorsa aynı işi Terminal&apos;den de yapabilirsiniz:</p>
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{komut}</pre>
            </div>
          ) : o === "sunucu" ? (
            <div className="space-y-2 text-sm"><p>Sunucuya bağlanıp Kalibre klasöründe şunu çalıştırın:</p><pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">sh sunucu/guncelle.sh</pre></div>
          ) : (
            <div className="space-y-2 text-sm">
              <p>Windows&apos;ta: yeni <b>Kalibre-Windows.zip</b> dosyasını <b>C:\InsaatERP</b> klasörüne ayıklayın (&quot;Dosyaları değiştir&quot;), sonra <b>WINDOWS-KURULUM.bat</b>&apos;ı bir kez çalıştırın. Verileriniz silinmez.</p>
            </div>
          )}
        </Kart>
      </div>

      {o !== "sunucu" && (
        <div className="mt-5">
          <Kart baslik="Güncelleme anahtarı">
            <div className="space-y-3 text-sm" data-anahtar-durum={anahtarVar ? "var" : "yok"}>
              <p>Kalibre&apos;nin kodu gizli bir depoda duruyor. Güncellemeleri indirebilmek için bir kez, yalnızca okuma izni olan bir GitHub anahtarı kaydedilir. Anahtar sadece bu bilgisayarda saklanır.</p>
              <p>Durum: {anahtarVar ? <Rozet renk="yesil">Kayıtlı</Rozet> : <Rozet renk="sari">Kayıtlı değil</Rozet>}</p>
              <EylemFormu eylem={guncellemeAnahtariKaydet} sifirla className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1 basis-64">
                  <span className="mb-1 block text-xs text-slate-500">GitHub anahtarı (github_pat_… ile başlar). Silmek için boş bırakıp kaydedin.</span>
                  <input name="anahtar" type="password" autoComplete="off" spellCheck={false} placeholder="github_pat_..." className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs" />
                </label>
                <GonderButonu>Kaydet</GonderButonu>
              </EylemFormu>
              <details className="text-xs text-slate-600">
                <summary className="cursor-pointer font-medium">Anahtar nasıl alınır?</summary>
                <ol className="mt-2 list-decimal space-y-1 pl-5">
                  <li>github.com → sağ üstte profil resmi → <b>Settings</b> → en altta <b>Developer settings</b>.</li>
                  <li><b>Personal access tokens → Fine-grained tokens → Generate new token</b>.</li>
                  <li>Ad: Kalibre güncelleme. Süre: 1 yıl. <b>Repository access → Only select repositories → proje-</b>.</li>
                  <li><b>Permissions → Repository permissions → Contents → Read-only</b>. Başka izin verme.</li>
                  <li><b>Generate token</b>, çıkan github_pat_… yazısını kopyalayıp buraya yapıştır.</li>
                </ol>
              </details>
            </div>
          </Kart>
        </div>
      )}
    </>
  );
}
