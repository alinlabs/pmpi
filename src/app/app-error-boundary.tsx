import { Component, useEffect, useMemo, type ErrorInfo, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Button, LinkButton } from '../components/button';
import { ErrorState } from '../components/error-state';
import { PageContainer } from '../components/page-container';
import { usePageHeader } from '../components/page-header-context';
import { claimStaleModuleReload } from './chunk-recovery';

function trySafeReloadForError(error: unknown): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  if (
    claimStaleModuleReload(
      error,
      window.sessionStorage,
      window.location.href,
    )
  ) {
    window.location.reload();
    return true;
  }
  return false;
}

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Terjadi kesalahan tak terduga pada aplikasi:', error, info);
    trySafeReloadForError(error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-page flex items-center justify-center">
          <PageContainer>
            <ErrorState
              title="Aplikasi mengalami gangguan"
              description="Muat ulang halaman untuk mencoba kembali. Jika kendala terus berlanjut, hubungi pengelola portal."
              action={
                <Button variant="primary" onClick={() => window.location.reload()}>
                  Muat Ulang Halaman
                </Button>
              }
            />
          </PageContainer>
        </div>
      );
    }

    return this.props.children;
  }
}

export function RouteErrorFallback() {
  const error = useRouteError();

  useEffect(() => {
    trySafeReloadForError(error);
  }, [error]);

  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  const title = isNotFound
    ? 'Halaman tidak ditemukan'
    : 'Terjadi kendala saat menampilkan halaman';

  const description = isNotFound
    ? 'Alamat halaman yang Anda buka tidak tersedia.'
    : 'Silakan muat ulang halaman atau kembali ke beranda HR PMPI.';

  const headerConfig = useMemo(
    () => ({
      title,
      description,
      backTo: '/',
      backLabel: 'Kembali ke Beranda',
    }),
    [title, description],
  );

  usePageHeader(headerConfig);

  return (
    <PageContainer>
      <ErrorState
        title={title}
        description={description}
        action={
          <>
            <LinkButton to="/" variant="primary">
              Kembali ke Beranda
            </LinkButton>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Muat Ulang
            </Button>
          </>
        }
      />
    </PageContainer>
  );
}
