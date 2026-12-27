export interface BlobTabEnv {
  doc: Pick<Document, 'createElement' | 'body'>;
}

/**
 * Membuka URL `blob:` dokumen PDF di tab baru melalui elemen `<a target="_blank">`
 * secara sinkron dalam stack click handler (tanpa `window.open`).
 */
export function openPdfBlobInNewTab(
  blobUrl: string,
  env?: BlobTabEnv,
): boolean {
  const trimmed = blobUrl.trim();
  if (!trimmed) {
    return false;
  }

  const runtime: BlobTabEnv | null =
    env ?? (typeof document !== 'undefined' ? { doc: document } : null);
  if (!runtime?.doc?.body) {
    return false;
  }

  const anchor = runtime.doc.createElement('a');
  anchor.href = trimmed;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';

  runtime.doc.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }

  return true;
}
