export type PwaInstallPlatform = 'windows' | 'android' | 'ios';

export interface DetectPwaPlatformInput {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  viewportWidth?: number;
}

export function detectPwaPlatform(input: DetectPwaPlatformInput): PwaInstallPlatform {
  const ua = (input.userAgent ?? '').toLowerCase();
  const osPlatform = (input.platform ?? '').toLowerCase();
  const touchPoints = input.maxTouchPoints ?? 0;

  // iPhone / iPad / iPod (including iPadOS desktop-mode Safari reporting MacIntel + touch points)
  if (/iphone|ipad|ipod/.test(ua) || (osPlatform === 'macintel' && touchPoints > 1)) {
    return 'ios';
  }

  // Android / mobile browsers or narrow mobile viewport (< 1024px)
  if (
    /android|webos|blackberry|iemobile|opera mini|mobile/.test(ua) ||
    (typeof input.viewportWidth === 'number' && input.viewportWidth < 1024)
  ) {
    return 'android';
  }

  return 'windows';
}

export function isRunningAsStandalone(input: {
  displayModeMatches?: boolean;
  fullscreenMatches?: boolean;
  minimalUiMatches?: boolean;
  windowControlsOverlayMatches?: boolean;
  navigatorStandalone?: boolean;
  documentReferrer?: string;
}): boolean {
  const isAndroidTwa =
    typeof input.documentReferrer === 'string' &&
    input.documentReferrer.trim().toLowerCase().startsWith('android-app://');

  return Boolean(
    input.displayModeMatches ||
      input.fullscreenMatches ||
      input.minimalUiMatches ||
      input.windowControlsOverlayMatches ||
      input.navigatorStandalone ||
      isAndroidTwa,
  );
}

export interface PwaPlatformGuideCopy {
  buttonLabel: string;
  modalTitle: string;
  intro: string;
  steps: readonly string[];
  iframeNotice?: string;
}

export function getPwaPlatformGuideCopy(
  platform: PwaInstallPlatform,
  isEmbeddedIframe: boolean,
): PwaPlatformGuideCopy {
  const iframeNotice = isEmbeddedIframe
    ? 'Anda sedang membuka halaman di dalam pratinjau tersemat. Buka URL aplikasi di tab browser baru secara langsung agar dialog pasang otomatis browser aktif.'
    : undefined;

  if (platform === 'ios') {
    return {
      buttonLabel: 'Install Aplikasi',
      modalTitle: 'Install Aplikasi (iOS)',
      intro:
        'Tambahkan HR PMPI ke Layar Utama perangkat iOS Anda agar tampil penuh layaknya aplikasi bawaan:',
      steps: [
        'Buka halaman ini menggunakan browser Safari di iPhone atau iPad.',
        'Ketuk tombol Bagikan (Share) berikon kotak dengan panah ke atas di bilah Safari.',
        'Gulir ke bawah lalu pilih "Tambah ke Layar Utama" (Add to Home Screen).',
        'Ketuk "Tambah" di pojok kanan atas untuk menyelesaikan pemasangan.',
      ],
      iframeNotice,
    };
  }

  if (platform === 'android') {
    return {
      buttonLabel: 'Install Aplikasi',
      modalTitle: 'Install Aplikasi (Android)',
      intro:
        'Pasang HR PMPI sebagai aplikasi PWA langsung di perangkat Android Anda:',
      steps: [
        'Buka menu titik tiga (⋮) di pojok kanan atas browser Chrome / Edge.',
        'Pilih "Tambahkan ke layar utama" atau "Install aplikasi".',
        'Konfirmasi dengan menekan tombol "Install" hingga ikon HR PMPI muncul di layar utama.',
      ],
      iframeNotice,
    };
  }

  return {
    buttonLabel: 'Install Aplikasi',
    modalTitle: 'Install Aplikasi (Windows)',
    intro:
      'Pasang HR PMPI sebagai aplikasi desktop mandiri agar lebih cepat dibuka dan siap digunakan:',
    steps: [
      'Buka aplikasi di browser Google Chrome atau Microsoft Edge.',
      'Klik ikon "Install / Pasang aplikasi" di sisi kanan bilah alamat (address bar), atau buka menu browser (⋮) lalu pilih "Simpan dan bagikan" > "Install halaman sebagai aplikasi".',
      'Klik "Install" pada dialog konfirmasi untuk menambahkan pintasan ke Desktop / Start Menu.',
    ],
    iframeNotice,
  };
}
