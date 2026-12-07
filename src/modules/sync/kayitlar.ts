import "server-only";
import type { EylemSonucu } from "@/lib/eylem";
import { puantajKaydet } from "@/modules/puantaj/actions";
import { ekipmanPuantajKaydet } from "@/modules/ekipman/actions";
import { kesintiKaydet, taseronIscilikKaydet } from "@/modules/taseron/actions";
import { betonEkle, demirEkle, duvarEkle } from "@/modules/malzemegiris/actions";
import { imalatEkle } from "@/modules/imalat/actions";

/** Çevrimdışı kuyruktan uygulanabilen saha işlemleri (yetki ve doğrulama eylemin kendisinde) */
export const CEVRIMDISI_EYLEMLER: Record<string, (o: EylemSonucu, fd: FormData) => Promise<EylemSonucu>> = {
  puantajKaydet, ekipmanPuantajKaydet, taseronIscilikKaydet, kesintiKaydet, betonEkle, demirEkle, duvarEkle, imalatEkle,
};
