import { Suspense } from 'react';
import { RouterProvider } from 'react-router';
import { BrandLoader } from '../components/brand-loader';
import { AppErrorBoundary } from './app-error-boundary';
import { router } from './route-config';

export function App() {
  return (
    <AppErrorBoundary>
      <Suspense
        fallback={
          <BrandLoader
            variant="fullscreen"
            label="Memuat HR PMPI..."
            testId="app-boot-loader"
          />
        }
      >
        <RouterProvider router={router} />
      </Suspense>
    </AppErrorBoundary>
  );
}
