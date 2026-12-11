import { Alan, Girdi, SayiGirdi } from "@/components/ui";

/** Ödeme planı alanları (satış oluşturma ve plan yenileme formlarında ortak) */
export function PlanAlanlari({ bugun, ilkVade }: { bugun: string; ilkVade: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 [&>*]:min-w-0">
      <Alan etiket="Peşinat ₺"><SayiGirdi name="pesinat" placeholder="0" /></Alan>
      <Alan etiket="Peşinat tarihi"><Girdi type="date" name="pesinatTarihi" defaultValue={bugun} /></Alan>
      <Alan etiket="Taksit sayısı" ipucu="0 = peşin"><SayiGirdi name="taksitSayisi" defaultValue="12" /></Alan>
      <Alan etiket="Taksit aralığı (ay)"><SayiGirdi name="periyotAy" defaultValue="1" /></Alan>
      <Alan etiket="İlk taksit vadesi"><Girdi type="date" name="ilkVade" defaultValue={ilkVade} /></Alan>
      <Alan etiket="Ara ödeme ₺"><SayiGirdi name="araTutar" /></Alan>
      <Alan etiket="Ara ödeme tarihi"><Girdi type="date" name="araTarih" /></Alan>
      <div />
      <Alan etiket="Banka kredisi ₺" ipucu="Konut kredisiyle ödenecek kısım"><SayiGirdi name="krediTutar" /></Alan>
      <Alan etiket="Kredi ödeme tarihi"><Girdi type="date" name="krediTarih" /></Alan>
    </div>
  );
}
