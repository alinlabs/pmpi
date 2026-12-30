import { useEffect } from 'react';

/**
 * Standalone fallback shown when opening `form.pmpi.my.id/` without a form slug.
 * Intentionally omits portal navigation and menus.
 */
export function FormLandingPage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Formulir — PT Putra Mandiri Perkasa Indonesia';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <main className="min-h-dvh w-full bg-page flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex flex-col items-center gap-4 max-w-sm">
        <img
          src="/gambar/logo-1x1.webp"
          alt="Logo PT Putra Mandiri Perkasa Indonesia"
          width={96}
          height={96}
          className="w-20 h-20 sm:w-24 sm:h-24 object-contain"
        />
        <div className="space-y-1.5">
          <h1 className="text-base sm:text-lg font-bold tracking-wide text-ink uppercase">
            PT PUTRA MANDIRI PERKASA INDONESIA
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Silakan buka tautan formulir yang dibagikan oleh tim HRGA.
          </p>
        </div>
      </div>
    </main>
  );
}
