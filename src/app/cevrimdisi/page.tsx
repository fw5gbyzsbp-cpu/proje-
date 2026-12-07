import { CloudOff } from "lucide-react";

export const metadata = { title: "Çevrimdışı" };

/** İnternet yokken daha önce açılmamış bir sayfaya gidilirse gösterilir */
export default function Cevrimdisi() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div className="max-w-sm">
        <CloudOff className="mx-auto size-10 text-slate-400" />
        <h1 className="mt-3 text-xl font-semibold">İnternet bağlantısı yok</h1>
        <p className="mt-2 text-sm text-slate-600">Bu sayfa daha önce bu cihazda açılmadığı için gösterilemiyor. İnternet varken açtığınız saha sayfaları (puantaj, beton, demir…) çevrimdışı da açılır ve girdiğiniz kayıtlar bağlantı gelince gönderilir.</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- bilerek tam yenileme: bağlantı gelince sunucudan taze sayfa */}
        <a href="/" className="mt-5 inline-block rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white">Tekrar dene</a>
      </div>
    </div>
  );
}
