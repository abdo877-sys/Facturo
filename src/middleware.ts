import { NextResponse, type NextRequest } from "next/server";

/**
 * Premier filtre (sans accès à la base) : sans cookie de session, les espaces privés renvoient vers la connexion.
 * La vérification réelle (session valide, entreprise, droits) est faite côté serveur dans chaque page et action.
 */
export function middleware(request: NextRequest) {
  if (!request.cookies.get("facturo_session")?.value) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/admin/:path*", "/compte"] };
