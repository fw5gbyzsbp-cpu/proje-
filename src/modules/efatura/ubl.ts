/**
 * UBL-TR (GİB e-Fatura / e-Arşiv) XML okuyucu — saf, test edilebilir.
 * Entegratör portalından ya da GİB e-Arşiv portalından indirilen fatura XML'ini okur; alıcı/satıcı, tutarlar ve kalemleri döndürür.
 * Birim kodları UN/ECE Rec 20 (C62 adet, MTK m², MTQ m³, KGM kg, TNE ton, MTR metre, LTR litre, HUR saat, DAY gün, MON ay, SET set).
 */
// Ayrıştırılmış XML ağacı şemasız (her düğüm metin, nesne ya da dizi olabilir); erişimler m()/dizi() yardımcılarıyla korunur.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { XMLParser } from "fast-xml-parser";

export type UblTaraf = { unvan: string; vkn: string | null; tckn: string | null; vergiDairesi: string | null; adres: string | null; eposta: string | null; telefon: string | null };
export type UblKalem = { siraNo: number; tanim: string; birim: string; birimKodu: string; miktar: string; birimFiyat: string; tutar: string; kdvOrani: string; kdvTutari: string; tevkifatOrani: string | null };
export type UblFatura = {
  ettn: string; faturaNo: string; tarih: string; vadeTarihi: string | null; profil: string; tip: string; paraBirimi: string; kur: string;
  satici: UblTaraf; alici: UblTaraf; tutar: string; kdvTutari: string; tevkifatTutari: string; toplamTutar: string; odenecek: string; kalemler: UblKalem[]; notlar: string[];
};

const BIRIM: Record<string, string> = { C62: "ADET", NIU: "ADET", H87: "ADET", EA: "ADET", MTK: "M2", MTQ: "M3", KGM: "KG", TNE: "TON", MTR: "MT", LTR: "LT", HUR: "SAAT", DAY: "GUN", MON: "AY", SET: "SET", PA: "PALET", D97: "PALET" };
export const ublBirim = (kod: string) => BIRIM[kod?.toUpperCase()] ?? "ADET";

const dizi = <T>(x: T | T[] | undefined | null): T[] => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);
/** Metin düğümü: "abc" ya da { "#text": "abc", "@_currencyID": "TRY" } */
const m = (x: unknown): string => {
  if (x === undefined || x === null) return "";
  if (typeof x === "object") return m((x as Record<string, unknown>)["#text"]);
  return String(x).trim();
};
const sayi = (x: unknown) => { const s = m(x); return s ? String(Number(s)) : "0"; };

function taraf(p: Record<string, any> | undefined): UblTaraf {
  const party = p?.Party ?? {};
  const kimlikler = dizi(party.PartyIdentification).map((i: any) => ({ tur: String(i?.ID?.["@_schemeID"] ?? "").toUpperCase(), deger: m(i?.ID) }));
  const kisi = party.Person ? [m(party.Person.FirstName), m(party.Person.FamilyName)].filter(Boolean).join(" ") : "";
  const adr = party.PostalAddress ?? {};
  const adres = [m(adr.StreetName), m(adr.BuildingNumber), m(adr.CitySubdivisionName), m(adr.CityName)].filter(Boolean).join(" ");
  return {
    unvan: m(party.PartyName?.Name) || kisi || "(adsız)",
    vkn: kimlikler.find((k) => k.tur === "VKN")?.deger || null,
    tckn: kimlikler.find((k) => k.tur === "TCKN")?.deger || null,
    vergiDairesi: m(party.PartyTaxScheme?.TaxScheme?.Name) || null,
    adres: adres || null,
    eposta: m(party.Contact?.ElectronicMail) || null,
    telefon: m(party.Contact?.Telephone) || null,
  };
}

export class UblHatasi extends Error {}

export function ublOku(xml: string): UblFatura {
  const p = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, parseTagValue: false, trimValues: true });
  let kok: any;
  try {
    kok = p.parse(xml);
  } catch {
    throw new UblHatasi("Dosya okunamadı; geçerli bir XML değil.");
  }
  const f = kok?.Invoice;
  if (!f) throw new UblHatasi("Bu dosya bir e-Fatura (UBL-TR Invoice) değil.");
  const ettn = m(f.UUID);
  const faturaNo = m(f.ID);
  if (!faturaNo || !ettn) throw new UblHatasi("Fatura numarası veya ETTN bulunamadı.");
  const lmt = f.LegalMonetaryTotal ?? {};
  // Tevkifat: WithholdingTaxTotal (belge düzeyi)
  const tevkifatTutari = dizi(f.WithholdingTaxTotal).reduce((s: number, t: any) => s + Number(m(t.TaxAmount) || 0), 0);
  const kdvTutari = dizi(f.TaxTotal).reduce((s: number, t: any) => s + dizi(t.TaxSubtotal).filter((x: any) => m(x?.TaxCategory?.TaxScheme?.TaxTypeCode) === "0015" || !m(x?.TaxCategory?.TaxScheme?.TaxTypeCode)).reduce((a: number, x: any) => a + Number(m(x.TaxAmount) || 0), 0), 0);
  const odeme = dizi(f.PaymentMeans)[0];
  const kalemler: UblKalem[] = dizi(f.InvoiceLine).map((l: any, i: number) => {
    const q = l.InvoicedQuantity;
    const birimKodu = String(q?.["@_unitCode"] ?? "C62");
    const kdv = dizi(l.TaxTotal?.TaxSubtotal).find((x: any) => m(x?.TaxCategory?.TaxScheme?.TaxTypeCode) === "0015") ?? dizi(l.TaxTotal?.TaxSubtotal)[0];
    const tev = dizi(l.WithholdingTaxTotal?.TaxSubtotal)[0];
    const tevYuzde = tev ? Number(m(tev.Percent)) : 0;
    return {
      siraNo: Number(m(l.ID)) || i + 1,
      tanim: m(l.Item?.Name) || m(l.Item?.Description) || m(l.Note) || `Kalem ${i + 1}`,
      birim: ublBirim(birimKodu), birimKodu,
      miktar: sayi(q), birimFiyat: sayi(l.Price?.PriceAmount), tutar: sayi(l.LineExtensionAmount),
      kdvOrani: kdv ? sayi(kdv.Percent) : "0", kdvTutari: kdv ? sayi(kdv.TaxAmount) : "0",
      tevkifatOrani: tevYuzde ? `${Math.round(tevYuzde / 10)}/10` : null,
    };
  });
  if (!kalemler.length) throw new UblHatasi("Faturada kalem bulunamadı.");
  const toplam = Number(m(lmt.TaxInclusiveAmount) || 0);
  return {
    ettn, faturaNo, tarih: m(f.IssueDate), vadeTarihi: m(odeme?.PaymentDueDate) || null, profil: m(f.ProfileID), tip: m(f.InvoiceTypeCode),
    paraBirimi: m(f.DocumentCurrencyCode) || "TRY", kur: m(f.PricingExchangeRate?.CalculationRate) || "1",
    satici: taraf(f.AccountingSupplierParty), alici: taraf(f.AccountingCustomerParty),
    tutar: sayi(lmt.LineExtensionAmount), kdvTutari: String(kdvTutari), tevkifatTutari: String(tevkifatTutari),
    toplamTutar: String(toplam), odenecek: sayi(lmt.PayableAmount), kalemler, notlar: dizi(f.Note).map(m).filter(Boolean),
  };
}
