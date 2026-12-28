import { useMemo } from 'react';
import { LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { PageContainer } from '../../components/page-container';
import { usePageHeader } from '../../components/page-header-context';

export function PeraturanPerusahaanPage() {
  const headerConfig = useMemo(
    () => ({
      title: 'Peraturan Perusahaan',
    }),
    [],
  );

  usePageHeader(headerConfig);

  return (
    <PageContainer>
      <EmptyState
        title="Dokumen Peraturan Perusahaan lengkap belum diunggah"
        description="Sementara dokumen induk Peraturan Perusahaan menunggu pengesahan final, seluruh ketentuan Cuti Tahunan, Izin Dibayar/Tidak Dibayar, Izin Sakit, dokumen wajib, dan kode ketidakhadiran Jpayroll sudah tersedia di SOP & Umum."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <LinkButton to="/aturan-umum/pengajuan-cuti-dan-izin" variant="primary">
              Ketentuan Cuti &amp; Kode Absensi
            </LinkButton>
            <LinkButton to="/aturan-umum" variant="secondary">
              Buka Semua SOP &amp; Umum
            </LinkButton>
          </div>
        }
      />
    </PageContainer>
  );
}
