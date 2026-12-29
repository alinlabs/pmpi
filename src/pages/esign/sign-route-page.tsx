import { useSearchParams } from 'react-router';
import { EsignHistoryPage } from './history-page';
import { EsignVerifyPage } from './verify-page';

/**
 * Unified standalone route for Vercel / non-custom domain URLs:
 * - `/sign?verify=history` -> renders standalone history page
 * - `/sign?verify=[token]` -> renders standalone verification page
 */
export function EsignSignRoutePage() {
  const [searchParams] = useSearchParams();
  const verifyParam = searchParams.get('verify')?.trim() ?? '';

  if (verifyParam.toLowerCase() === 'history') {
    return <EsignHistoryPage />;
  }

  return <EsignVerifyPage />;
}
