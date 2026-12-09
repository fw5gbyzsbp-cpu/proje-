import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { oturumGerekli, yetkiVar } from "@/modules/yetki/guard";
import { belgeDurumu, BELGE_TURU, IZIN_TURU, izinBakiyesi } from "@/modules/ik/service";
import { belgeSil, ozlukKaydet } from "@/modules/ik/actions";
import { bugunUTC, tamYil } from "@/modules/ik/hesap";
import { EylemFormu, GonderButonu } from "@/components/form";
import { SilButonu } from "@/components/sil-butonu";
import { Acilir, Alan, BosDurum, Girdi, Istatistik, Kart, Rozet, SayfaBasligi, Secim, Tablo, butonSinifi } from "@/components/ui";
import { BELGE_DURUM, tarihInput, tarihTR } from "@/lib/etiket";
import { formatMiktar } from "@/lib/para";
import { BelgeFormu, IzinFormu, IzinIslemleri } from "../../ik/ortak";

export const metadata = { title: "Personel Özlük" };

export default async function PersonelOzluk({ params }: { params: Promise<{ personelId: string }> }) {
  const { personelId } = await params;
  const u = await oturumGerekli();
  const ik = yetkiVar(u, "ik:yonet");
  if (!ik && !yetkiVar(u, "personel:yonet")) notFound();
  if (!/^[0-9a-f-]{36}$/.test(personelId)) notFound();
  const p = await prisma.personel.findFirst({
    where: { id: personelId, deletedAt: null },
    include: { meslek: true, taseron: { select: { id: true, unvan: true } }, orgBirimi: true, yonetici: { select: { id: true, adSoyad: true } }, belgeler: { orderBy: { gecerlilikBitis: { sort: "asc", nulls: "last" } } }, izinler: { orderBy: { baslangic: "desc" } } },
  });
  if (!p) notFound();
  const bugun = bugunUTC();
  const ayBasi = new Date(Date.UTC(bugun.getUTCFullYear(), bugun.getUTCMonth(), 1));
  const gecmis = new Date(bugun.getTime() - 90 * 86_400_000);
  const [bakiye, birimler, adaylar, puantaj] = await Promise.all([
    izinBakiyesi(p.id),
    ik ? prisma.orgBirimi.findMany({ select: { id: true, ad: true }, orderBy: { ad: "asc" } }) : [],
    ik ? prisma.personel.findMany({ where: { deletedAt: null, aktif: true, taseronCariId: null, id: { not: p.id } }, select: { id: true, adSoyad: true }, orderBy: { adSoyad: "asc" } }) : [],
    prisma.puantaj.groupBy({ by: ["projeId"], where: { personelId: p.id, deletedAt: null, tarih: { gte: gecmis } }, _sum: { gunDegeri: true, fazlaMesaiSaat: true }, _max: { tarih: true } }),
  ]);
  const buAy = await prisma.puantaj.aggregate({ where: { personelId: p.id, deletedAt: null, tarih: { gte: ayBasi } }, _sum: { gunDegeri: true } });
  const projeler = await prisma.proje.findMany({ where: { id: { in: puantaj.map((x) => x.projeId) } }, select: { id: true, kod: true, ad: true } });
  const sorunlu = p.belgeler.filter((b) => (belgeDurumu(b.gecerlilikBitis, bugun).kalan ?? 99) <= 30).length;
  const kadrolu = !p.taseronCariId;
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

  return (
    <>
      <SayfaBasligi
        ust={<Link href={ik ? "/ik" : "/personel"} className="hover:underline">{ik ? "İnsan Kaynakları" : "Personel"}</Link>}
        baslik={p.adSoyad}
        aciklama={<span className="flex flex-wrap items-center gap-2">{p.meslek.ad}{p.gorevUnvani ? ` · ${p.gorevUnvani}` : ""} {p.taseron ? <Rozet renk="turuncu">{p.taseron.unvan}</Rozet> : <Rozet renk="mavi">Kadrolu</Rozet>} {!p.aktif && <Rozet renk="kirmizi">Pasif</Rozet>} {p.orgBirimi && <Rozet>{p.orgBirimi.ad}</Rozet>}</span>}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Istatistik etiket="Kıdem" deger={p.iseGiris ? `${tamYil(p.iseGiris, bugun)} yıl` : "—"} alt={p.iseGiris ? `İşe giriş ${tarihTR(p.iseGiris)}` : "İşe giriş tarihi yok"} />
        <Istatistik etiket="Yıllık izin bakiyesi" deger={kadrolu ? `${bakiye.kalan} gün` : "—"} alt={kadrolu ? `Hak ${bakiye.hak} · kullanılan ${bakiye.kullanilan}${bakiye.bekleyen ? ` · bekleyen ${bakiye.bekleyen}` : ""}` : "Taşeron personeli"} renk={bakiye.kalan < 0 ? "kirmizi" : undefined} />
        <Istatistik etiket="Belgeler" deger={String(p.belgeler.length)} alt={sorunlu ? `${sorunlu} belge süresi dolmuş/doluyor` : "Hepsi geçerli"} renk={sorunlu ? "kirmizi" : undefined} />
        <Istatistik etiket="Bu ay çalışılan" deger={`${formatMiktar(buAy._sum.gunDegeri ?? 0)} gün`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Kart baslik="Kimlik ve SGK" className="lg:col-span-2">
          <dl className="mb-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-slate-500">TC kimlik</dt><dd>{p.tcKimlikNo ?? "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Telefon</dt><dd>{p.telefon ?? "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">SGK giriş</dt><dd>{tarihTR(p.sgkGirisTarihi)}</dd></div>
            <div><dt className="text-xs text-slate-500">SGK çıkış</dt><dd>{p.sgkCikisTarihi ? `${tarihTR(p.sgkCikisTarihi)} (kod ${p.sgkCikisKodu ?? "?"})` : "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Yönetici</dt><dd>{p.yonetici ? <Link className="hover:underline" href={`/personel/${p.yonetici.id}`}>{p.yonetici.adSoyad}</Link> : "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">IBAN</dt><dd className="break-all text-xs">{p.iban ?? "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Acil durum</dt><dd>{p.acilDurumKisi ? `${p.acilDurumKisi} ${p.acilDurumTelefon ?? ""}` : "—"}</dd></div>
            <div><dt className="text-xs text-slate-500">Doğum</dt><dd>{tarihTR(p.dogumTarihi)}</dd></div>
          </dl>
          {ik && (
            <Acilir ozet={<span className={butonSinifi("ikincil", true)}>Özlük bilgilerini düzenle</span>}>
              <EylemFormu eylem={ozlukKaydet} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input type="hidden" name="id" value={p.id} />
                <Alan etiket="Doğum tarihi"><Girdi type="date" name="dogumTarihi" defaultValue={tarihInput(p.dogumTarihi)} /></Alan>
                <Alan etiket="Birim"><Secim name="orgBirimiId" defaultValue={s(p.orgBirimiId)}><option value="">—</option>{birimler.map((b) => <option key={b.id} value={b.id}>{b.ad}</option>)}</Secim></Alan>
                <Alan etiket="Yönetici"><Secim name="yoneticiPersonelId" defaultValue={s(p.yoneticiPersonelId)}><option value="">—</option>{adaylar.map((a) => <option key={a.id} value={a.id}>{a.adSoyad}</option>)}</Secim></Alan>
                <Alan etiket="Adres"><Girdi name="adres" defaultValue={s(p.adres)} /></Alan>
                <Alan etiket="Acil durum kişisi"><Girdi name="acilDurumKisi" defaultValue={s(p.acilDurumKisi)} /></Alan>
                <Alan etiket="Acil durum telefonu"><Girdi name="acilDurumTelefon" type="tel" defaultValue={s(p.acilDurumTelefon)} /></Alan>
                <Alan etiket="SGK giriş"><Girdi type="date" name="sgkGirisTarihi" defaultValue={tarihInput(p.sgkGirisTarihi)} /></Alan>
                <Alan etiket="SGK çıkış"><Girdi type="date" name="sgkCikisTarihi" defaultValue={tarihInput(p.sgkCikisTarihi)} /></Alan>
                <Alan etiket="SGK çıkış kodu" ipucu="Örn. 03 istifa, 04 işveren feshi, 12 askerlik"><Girdi name="sgkCikisKodu" defaultValue={s(p.sgkCikisKodu)} /></Alan>
                <div className="flex items-end"><GonderButonu>Kaydet</GonderButonu></div>
              </EylemFormu>
            </Acilir>
          )}
        </Kart>

        <Kart baslik="Son 90 gün puantaj" govdeSinifi="p-0 sm:p-0">
          {puantaj.length === 0 ? <div className="p-4"><BosDurum baslik="Puantaj yok" /></div> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {puantaj.map((x) => { const pr = projeler.find((y) => y.id === x.projeId); return (
                <li key={x.projeId} className="flex items-center justify-between px-4 py-2.5">
                  <Link href={`/projeler/${x.projeId}/puantaj`} className="hover:underline">{pr?.kod} · {pr?.ad}</Link>
                  <span className="rakam text-slate-600">{formatMiktar(x._sum.gunDegeri ?? 0)} gün{Number(x._sum.fazlaMesaiSaat ?? 0) ? ` · ${formatMiktar(x._sum.fazlaMesaiSaat!)} sa mesai` : ""}</span>
                </li>
              ); })}
            </ul>
          )}
        </Kart>

        <Kart baslik="Belgeler" aciklama="İSG, sağlık, yeterlilik ve operatör belgeleri" className="lg:col-span-3" govdeSinifi="p-0 sm:p-0">
          {p.belgeler.length === 0 ? <div className="p-4"><BosDurum baslik="Belge yok" /></div> : (
            <Tablo>
              <thead><tr><th>Belge</th><th>No</th><th>Veriliş</th><th>Bitiş</th><th>Durum</th>{ik && <th />}</tr></thead>
              <tbody>
                {p.belgeler.map((b) => { const dr = belgeDurumu(b.gecerlilikBitis, bugun); return (
                  <tr key={b.id} data-belge={b.ad}>
                    <td>{b.ad}<div className="text-xs text-slate-500">{BELGE_TURU[b.tur]}</div></td>
                    <td className="text-xs">{b.belgeNo ?? "—"}</td>
                    <td className="rakam text-xs">{tarihTR(b.verilisTarihi)}</td>
                    <td className="rakam text-xs">{tarihTR(b.gecerlilikBitis)}</td>
                    <td><Rozet renk={dr.renk}>{dr.ad}</Rozet></td>
                    {ik && <td className="text-right"><SilButonu eylem={belgeSil} id={b.id} onay={`${b.ad} silinsin mi?`} /></td>}
                  </tr>
                ); })}
              </tbody>
            </Tablo>
          )}
          {ik && <div className="border-t border-slate-100 p-4"><Acilir ozet={<span className={butonSinifi("ikincil", true)}>+ Belge ekle</span>}><BelgeFormu personelId={p.id} /></Acilir></div>}
        </Kart>

        {kadrolu && (
          <Kart baslik="İzinler" aciklama={`Yıllık izin: hak edilen ${bakiye.hak} gün, kullanılan ${bakiye.kullanilan}, kalan ${bakiye.kalan}. (İş Kanunu md. 53: 1–5 yıl 14, 5–15 yıl 20, 15+ yıl 26 gün)`} className="lg:col-span-3" govdeSinifi="p-0 sm:p-0">
            {p.izinler.length === 0 ? <div className="p-4"><BosDurum baslik="İzin kaydı yok" /></div> : (
              <Tablo>
                <thead><tr><th>Tür</th><th>Tarih</th><th className="text-right">Gün</th><th>Durum</th>{ik && <th className="text-right">İşlem</th>}</tr></thead>
                <tbody>
                  {p.izinler.map((i) => (
                    <tr key={i.id} data-izin-satir={i.tur}>
                      <td>{IZIN_TURU[i.tur]}{i.aciklama && <div className="text-xs text-slate-500">{i.aciklama}</div>}</td>
                      <td className="rakam text-xs">{tarihTR(i.baslangic)} – {tarihTR(i.bitis)}</td>
                      <td className="rakam text-right">{Number(i.gun)}</td>
                      <td><Rozet renk={BELGE_DURUM[i.durum].renk}>{BELGE_DURUM[i.durum].ad}</Rozet></td>
                      {ik && <td className="text-right"><IzinIslemleri id={i.id} durum={i.durum} /></td>}
                    </tr>
                  ))}
                </tbody>
              </Tablo>
            )}
            {ik && <div className="border-t border-slate-100 p-4"><Acilir ozet={<span className={butonSinifi("ikincil", true)}>+ İzin talebi</span>}><IzinFormu personelId={p.id} /></Acilir></div>}
          </Kart>
        )}
      </div>
    </>
  );
}
