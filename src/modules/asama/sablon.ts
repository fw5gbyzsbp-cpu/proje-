import type { AsamaGrubu, Prisma } from "@prisma/client";

/** Müşteri süreç haritasındaki aşamalar (sözleşme → inşaat → kapanış) */
export const ASAMA_SABLONU: { grup: AsamaGrubu; kod: string; ad: string }[] = [
  { grup: "SOZLESME_SURECI", kod: "TASERON_IHALELERI", ad: "Taşeron ihaleleri" },
  { grup: "SOZLESME_SURECI", kod: "SATINALMA_IHALELERI", ad: "Satın alma ihaleleri" },
  { grup: "SOZLESME_SURECI", kod: "IS_PROGRAMI_REVIZYONU", ad: "İş programı ve nakit akışı revizyonu" },
  { grup: "SOZLESME_SURECI", kod: "SOZLESME_IMZA", ad: "Sözleşmenin imzalanması (muhasebe ve İK onaylı)" },
  { grup: "SOZLESME_SURECI", kod: "YER_TESLIMI", ad: "Yer teslimi" },
  { grup: "SOZLESME_SURECI", kod: "SGK_ISYERI_ACILISI", ad: "SGK işyeri açılması" },
  { grup: "INSAAT_SURECI", kod: "INSAAT_BASLANGICI", ad: "İnşaatın başlaması" },
  { grup: "INSAAT_SURECI", kod: "RESMI_KURUM_ONAYLARI", ad: "Resmi kurum onayları (ruhsat, abonelikler, iskân)" },
  { grup: "INSAAT_SURECI", kod: "KESIN_HESAP", ad: "Kesin hesap" },
  { grup: "INSAAT_SURECI", kod: "GECICI_KABUL", ad: "Geçici kabul" },
  { grup: "INSAAT_SURECI", kod: "SGK_ISYERI_KAPANISI", ad: "SGK işyeri kapatılması" },
  { grup: "INSAAT_SURECI", kod: "KESIN_KABUL", ad: "Kesin kabul" },
  { grup: "KAPANIS", kod: "TEMINAT_IADESI", ad: "Teminat mektuplarının iadesi" },
  { grup: "KAPANIS", kod: "YONETIM_RAPORU", ad: "Yönetim raporlaması" },
  { grup: "KAPANIS", kod: "PROJE_KAPANISI", ad: "Proje kapanışı" },
];

/** Projeye eksik şablon aşamalarını ekler (var olanlara dokunmaz) */
export async function asamaSablonuUygula(tx: Prisma.TransactionClient, projeId: string) {
  await tx.projeAsamasi.createMany({
    data: ASAMA_SABLONU.map((a, i) => ({ projeId, grup: a.grup, kod: a.kod, ad: a.ad, siraNo: (i + 1) * 10 })),
    skipDuplicates: true,
  });
}
