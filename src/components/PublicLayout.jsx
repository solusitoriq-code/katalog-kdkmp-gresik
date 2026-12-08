import { Link, Outlet, useMatch } from 'react-router';
import { LogIn } from 'lucide-react';
import { isReservedSlug } from '../config/reservedSlugs';

export function PublicLayout({ children }) {
  const catalogMatch = useMatch('/:kecamatan/:desa');
  const isCatalogRoute = Boolean(
    catalogMatch &&
      !isReservedSlug(catalogMatch.params?.kecamatan) &&
      !isReservedSlug(catalogMatch.params?.desa)
  );

  return (
    <div className="min-h-dvh bg-surface text-text">
      <header
        className={`border-b border-border bg-surface ${
          isCatalogRoute
            ? 'md:sticky md:top-0 md:z-40'
            : 'sticky top-0 z-40'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 md:h-16 md:px-6 lg:px-8">
          <Link
            to="/"
            className="inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
          >
            <img
              src="/logo-kdkmp.jpg"
              alt="Logo KDKMP"
              width="36"
              height="36"
              className="h-9 w-9 shrink-0 rounded object-contain"
              decoding="async"
            />
            <span className="truncate text-base font-bold text-text">
              Katalog KDKMP Gresik
            </span>
          </Link>

          <Link
            to="/admin/login"
            title="Masuk Admin"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-1 outline-none md:min-h-9 md:px-3.5 md:text-sm"
          >
            <LogIn className="h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
            <span>Masuk</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-4 md:px-6 md:py-6 lg:px-8">
        {children || <Outlet />}
      </main>
    </div>
  );
}

export default PublicLayout;

