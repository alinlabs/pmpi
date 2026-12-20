import { describe, expect, it } from 'vitest';
import { filterJobRoles, jobDeskService } from './job-desk-service';

describe('job-desk-service', () => {
  it('memuat ringkasan 7 departemen operasional (tanpa Direksi) dengan 40 posisi dan SOP divisi, serta tetap mempertahankan Direksi di Struktur Organisasi', async () => {
    const summaries = await jobDeskService.listDepartmentSummaries();

    expect(summaries).toHaveLength(7);
    expect(summaries.some((item) => item.department.slug === 'direksi')).toBe(false);
    expect(summaries[0]?.department.slug).toBe('personal-assistant');

    const totalRoles = summaries.reduce((sum, item) => sum + item.roleCount, 0);
    expect(totalRoles).toBe(40);

    for (const summary of summaries) {
      expect(summary.roleCount).toBeGreaterThanOrEqual(1);
      expect(summary.divisionSopCount).toBeGreaterThanOrEqual(1);
      for (const item of summary.roles) {
        expect(item.kpiCount).toBeGreaterThanOrEqual(7);
      }
    }

    const hierarchy = await jobDeskService.getOrganizationHierarchy();
    expect(hierarchy.departments).toHaveLength(8);
    expect(hierarchy.totalRoles).toBe(41);
    expect(hierarchy.tree[0]?.role.code).toBe('DIR-DIR');

    expect(await jobDeskService.getDepartmentOverview('direksi')).toBeNull();
    expect(await jobDeskService.getPositionWorkspaceDetail('direksi', 'direktur')).toBeNull();
    expect(await jobDeskService.getRoleBySlug('direktur')).toBeNull();
    expect(await jobDeskService.resolveRoleRedirectTarget('direktur')).toBeNull();
    expect(
      await jobDeskService.getDepartmentSopDetail(
        'direksi',
        'pengambilan-keputusan-dan-tinjauan-manajemen',
      ),
    ).toBeNull();

    const paDetail = await jobDeskService.getPositionWorkspaceDetail(
      'personal-assistant',
      'personal-assistant',
    );
    expect(paDetail).not.toBeNull();
    expect(paDetail?.supervisorRole?.title).toBe('Direktur');
    expect(paDetail?.supervisorDepartment).toBeNull();
  });

  it('memuat detail departemen, tab posisi & SOP divisi, serta detail posisi dengan KPI lengkap', async () => {
    const salesOverview = await jobDeskService.getDepartmentOverview('sales');
    expect(salesOverview).not.toBeNull();
    expect(salesOverview?.department.name).toBe('Sales');
    expect(salesOverview?.roles).toHaveLength(6);
    expect(salesOverview?.divisionSops.length).toBeGreaterThanOrEqual(1);

    const sopDetail = await jobDeskService.getDepartmentSopDetail(
      'sales',
      'prosedur-penawaran-dan-pesanan-pelanggan',
    );
    expect(sopDetail).not.toBeNull();
    expect(sopDetail?.document.scope).toBe('department');

    const crossDeptMismatch = await jobDeskService.getDepartmentSopDetail(
      'finance-accounting-tax',
      'prosedur-penawaran-dan-pesanan-pelanggan',
    );
    expect(crossDeptMismatch).toBeNull();

    const generalSopMismatch = await jobDeskService.getDepartmentSopDetail(
      'sales',
      'pengajuan-cuti-dan-izin',
    );
    expect(generalSopMismatch).toBeNull();

    const positionDetail = await jobDeskService.getPositionWorkspaceDetail(
      'sales',
      'sales',
    );
    expect(positionDetail).not.toBeNull();
    expect(positionDetail?.role.code).toBe('SLS-SLS');
    expect(positionDetail?.kpiItems.length).toBeGreaterThanOrEqual(7);
    expect(positionDetail?.weightSummary.totalWeight).toBe(60);
    expect(positionDetail?.weightSummary.isComplete).toBe(true);

    const wrongDeptPosition = await jobDeskService.getPositionWorkspaceDetail(
      'finance-accounting-tax',
      'sales',
    );
    expect(wrongDeptPosition).toBeNull();
  });

  it('menyelesaikan pemetaan redirect URL lama untuk jabatan dan SOP', async () => {
    const roleRedirect = await jobDeskService.resolveRoleRedirectTarget('accounting-staff');
    expect(roleRedirect).toEqual({
      departmentSlug: 'finance-accounting-tax',
      roleSlug: 'accounting-staff',
    });

    const generalSopRedirect = await jobDeskService.resolveSopRedirectPath('pengajuan-cuti-dan-izin');
    expect(generalSopRedirect).toBe('/aturan-umum/pengajuan-cuti-dan-izin');

    const deptSopRedirect = await jobDeskService.resolveSopRedirectPath(
      'verifikasi-tagihan-dan-pembayaran',
    );
    expect(deptSopRedirect).toBe(
      '/jobdesk/finance-accounting-tax/sop/verifikasi-tagihan-dan-pembayaran',
    );

    expect(await jobDeskService.resolveRoleRedirectTarget('tidak-ada')).toBeNull();
    expect(await jobDeskService.resolveSopRedirectPath('tidak-ada')).toBeNull();
  });

  it('menyaring direktori departemen dan posisi berdasarkan kata kunci', async () => {
    const result = await jobDeskService.searchDirectory('pajak');
    expect(
      result.departments.some((d) => d.department.slug === 'finance-accounting-tax'),
    ).toBe(true);
    expect(result.matchedRoles.some((item) => item.role.slug === 'tax-staff')).toBe(true);

    const roles = await jobDeskService.listRoles();
    const combined = filterJobRoles(roles, {
      department: 'IT',
      query: 'aplikasi',
    });
    expect(combined.length).toBeGreaterThanOrEqual(1);
    expect(combined.some((r) => r.slug === 'it-development')).toBe(true);
  });
});
