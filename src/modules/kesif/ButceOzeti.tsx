import { formatPara, formatYuzde, d } from "@/lib/para";
import { Tablo } from "@/components/ui";
import type { projeButceOzeti } from "./service";

export function ButceOzetiTablosu({ ozet }: { ozet: Awaited<ReturnType<typeof projeButceOzeti>> }) {
  const satirlar = [
    { ad: "Malzeme", butce: ozet.butce.malzeme, gercek: ozet.gercek.malzeme },
    { ad: "İşçilik", butce: ozet.butce.iscilik, gercek: ozet.gercek.iscilik },
    { ad: "Taşeron", butce: ozet.butce.taseron, gercek: ozet.gercek.taseron },
    { ad: "Makine-Ekipman", butce: ozet.butce.makine, gercek: ozet.gercek.makine },
    ...(ozet.butce.kirilimsiz.isZero() ? [] : [{ ad: "Kırılımsız kalemler", butce: ozet.butce.kirilimsiz, gercek: d(0) }]),
    { ad: `Dolaylı maliyetler${ozet.dolayliPlanNo !== null ? ` (Plan-${ozet.dolayliPlanNo})` : ""}`, butce: ozet.dolayli, gercek: ozet.gercek.genelGider },
  ];
  return (
    <Tablo>
      <thead>
        <tr><th>Bileşen</th><th className="text-right">Bütçe</th><th className="text-right">Gerçekleşen</th><th className="text-right">Kalan</th><th className="text-right">Harcanan</th></tr>
      </thead>
      <tbody className="rakam">
        {satirlar.map((s) => {
          const kalan = s.butce.sub(s.gercek);
          return (
            <tr key={s.ad}>
              <td>{s.ad}</td>
              <td className="text-right">{formatPara(s.butce)}</td>
              <td className="text-right">{formatPara(s.gercek)}</td>
              <td className={`text-right ${kalan.isNeg() ? "text-red-600" : ""}`}>{formatPara(kalan)}</td>
              <td className="text-right">{s.butce.isZero() ? "—" : formatYuzde(s.gercek.div(s.butce).mul(100))}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot className="rakam">
        <tr>
          <td>Toplam</td>
          <td className="text-right">{formatPara(ozet.butceToplam)}</td>
          <td className="text-right">{formatPara(ozet.gercekToplam)}</td>
          <td className={`text-right ${ozet.butceToplam.sub(ozet.gercekToplam).isNeg() ? "text-red-600" : ""}`}>{formatPara(ozet.butceToplam.sub(ozet.gercekToplam))}</td>
          <td className="text-right">{ozet.butceToplam.isZero() ? "—" : formatYuzde(ozet.gercekToplam.div(ozet.butceToplam).mul(100))}</td>
        </tr>
      </tfoot>
    </Tablo>
  );
}
