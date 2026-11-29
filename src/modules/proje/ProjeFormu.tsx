import { ParaBirimi, ProjeDurumu, type Proje } from "@prisma/client";
import { EylemFormu, GonderButonu } from "@/components/form";
import { Alan, Girdi, Secim } from "@/components/ui";
import { PROJE_DURUM, tarihInput } from "@/lib/etiket";
import { projeKaydet } from "./actions";

export function ProjeFormu({ proje, isverenler }: { proje?: Proje; isverenler: { id: string; unvan: string }[] }) {
  return (
    <EylemFormu eylem={projeKaydet} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {proje && <input type="hidden" name="id" value={proje.id} />}
      <Alan etiket="Proje kodu" zorunlu><Girdi name="kod" defaultValue={proje?.kod} placeholder="PRJ-2026-01" required /></Alan>
      <Alan etiket="Proje adı" zorunlu className="sm:col-span-2"><Girdi name="ad" defaultValue={proje?.ad} placeholder="Örn. Kartal Konut Projesi B Blok" required /></Alan>
      <Alan etiket="İşveren">
        <Secim name="isverenCariId" defaultValue={proje?.isverenCariId ?? ""}>
          <option value="">— Seçin —</option>
          {isverenler.map((c) => <option key={c.id} value={c.id}>{c.unvan}</option>)}
        </Secim>
      </Alan>
      <Alan etiket="İl"><Girdi name="il" defaultValue={proje?.il ?? ""} /></Alan>
      <Alan etiket="İlçe"><Girdi name="ilce" defaultValue={proje?.ilce ?? ""} /></Alan>
      <Alan etiket="Adres" className="sm:col-span-2 lg:col-span-3"><Girdi name="adres" defaultValue={proje?.adres ?? ""} /></Alan>
      <Alan etiket="Başlangıç"><Girdi type="date" name="baslangic" defaultValue={tarihInput(proje?.baslangic)} /></Alan>
      <Alan etiket="Planlanan bitiş"><Girdi type="date" name="planlananBitis" defaultValue={tarihInput(proje?.planlananBitis)} /></Alan>
      <Alan etiket="Durum">
        <Secim name="durum" defaultValue={proje?.durum ?? "DEVAM_EDIYOR"}>
          {Object.values(ProjeDurumu).map((d) => <option key={d} value={d}>{PROJE_DURUM[d].ad}</option>)}
        </Secim>
      </Alan>
      <Alan etiket="Para birimi">
        <Secim name="paraBirimi" defaultValue={proje?.paraBirimi ?? "TRY"}>
          {Object.values(ParaBirimi).map((p) => <option key={p}>{p}</option>)}
        </Secim>
      </Alan>
      <div className="flex items-end sm:col-span-2 lg:col-span-3"><GonderButonu>{proje ? "Güncelle" : "Projeyi Oluştur"}</GonderButonu></div>
    </EylemFormu>
  );
}
