import { d, kurus, Decimal, type SayiGirdi } from "@/lib/para";

export interface DolayliKalemGirdi {
  hesapTipi: "AYLIK" | "GOTURU" | "ORAN";
  aylikTutar?: SayiGirdi;
  ayAdedi?: SayiGirdi;
  oran?: SayiGirdi;
  tutar?: SayiGirdi;
}

/** Tek dolaylı kalemin tutarı. ORAN tipi doğrudan maliyete bağlıdır. */
export function dolayliKalemTutari(k: DolayliKalemGirdi, planSuresiAy: SayiGirdi, dogrudanMaliyet: SayiGirdi): Decimal {
  switch (k.hesapTipi) {
    case "AYLIK": {
      const ay = k.ayAdedi === null || k.ayAdedi === undefined || k.ayAdedi === "" ? d(planSuresiAy) : d(k.ayAdedi);
      return kurus(d(k.aylikTutar).mul(ay));
    }
    case "GOTURU":
      return kurus(k.tutar);
    case "ORAN":
      return kurus(d(dogrudanMaliyet).mul(d(k.oran)).div(100));
  }
}

export function dolayliToplam(kalemler: DolayliKalemGirdi[], planSuresiAy: SayiGirdi, dogrudanMaliyet: SayiGirdi): Decimal {
  return kalemler.reduce((t, k) => t.add(dolayliKalemTutari(k, planSuresiAy, dogrudanMaliyet)), new Decimal(0));
}
