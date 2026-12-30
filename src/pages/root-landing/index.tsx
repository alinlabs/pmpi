import { useEffect } from 'react';

/**
 * Minimal landing page rendered exclusively on the root domain (`pmpi.my.id` / `www.pmpi.my.id`).
 * Intentionally displays only the company logo centered and the company name below it.
 */
export function RootLandingPage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'PT PUTRA MANDIRI PERKASA INDONESIA';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <main className="min-h-dvh w-full bg-surface flex flex-col items-center justify-center px-6 py-12 text-center select-none">
      <div className="flex flex-col items-center gap-5">
        <img
          src="/gambar/logo-1x1.webp"
          alt="Logo PT Putra Mandiri Perkasa Indonesia"
          width={144}
          height={144}
          className="w-28 h-28 sm:w-36 sm:h-36 object-contain"
        />
        <h1 className="text-base sm:text-xl font-bold tracking-[0.04em] text-ink uppercase leading-snug">
          PT PUTRA MANDIRI PERKASA INDONESIA
        </h1>
      </div>
    </main>
  );
}
