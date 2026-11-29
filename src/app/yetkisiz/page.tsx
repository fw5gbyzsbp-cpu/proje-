import { ButonLink } from "@/components/ui";

export default function Yetkisiz() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <h1 className="text-xl font-semibold">Bu sayfaya erişim yetkiniz yok</h1>
        <p className="mt-2 text-sm text-slate-600">Gerekli yetki için yöneticinize başvurun.</p>
        <ButonLink href="/" className="mt-5">Ana sayfaya dön</ButonLink>
      </div>
    </div>
  );
}
