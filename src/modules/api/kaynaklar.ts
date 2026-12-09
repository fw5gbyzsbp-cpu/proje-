/** Dış entegrasyon API'sinin (salt okunur) kaynakları ve kapsamları */
export const API_KAPSAMLARI = {
  "proje:read": "Projeler",
  "cari:read": "Cariler",
  "fatura:read": "Faturalar (kalemleriyle)",
  "hakedis:read": "Hakedişler",
  "finans:read": "Banka/kasa hareketleri",
  "maliyet:read": "Maliyet hareketleri",
  "puantaj:read": "Personel puantajı",
} as const;
export type ApiKapsam = keyof typeof API_KAPSAMLARI;
