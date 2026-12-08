import { NextResponse, type NextRequest } from "next/server";

/** Hızlı ön kontrol: çerez yoksa girişe yönlendir. Asıl doğrulama sunucu tarafında yapılır. */
export function middleware(req: NextRequest) {
  if (!req.cookies.has("erp_oturum")) {
    const url = req.nextUrl.clone();
    url.pathname = "/giris";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!giris|yetkisiz|cevrimdisi|api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons|marka).*)"],
};
