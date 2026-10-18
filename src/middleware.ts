import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = request.cookies.get('app_session');
  const isAuthenticated = sessionCookie?.value === 'authenticated';

  // 1. ログイン画面へのアクセス
  if (pathname.startsWith('/login')) {
    // 認証済みならメイン画面へ
    if (isAuthenticated) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // 2. 未認証の場合
  if (!isAuthenticated) {
    // APIルートへの未認証アクセスは 401 拒否
    if (pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // 通常ページはログイン画面へリダイレクト
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * 静的アセット、PWA構成ファイル、アイコン等を除外
     */
    '/((?!_next/static|_next/image|manifest.json|icon-192.png|icon-512.png|favicon.ico).*)',
  ],
};