import { describe, expect, it, vi } from 'vitest';
import { openPdfBlobInNewTab, type BlobTabEnv } from './print-helper';

describe('openPdfBlobInNewTab', () => {
  it('mengembalikan false jika blobUrl kosong', () => {
    expect(openPdfBlobInNewTab('   ')).toBe(false);
  });

  it('membuat anchor target="_blank" untuk blob URL, mengkliknya sinkron, lalu menghapus elemennya', () => {
    const appended: unknown[] = [];
    const anchor = {
      href: '',
      target: '',
      rel: '',
      style: { display: '' },
      click: vi.fn(),
      remove: vi.fn(),
    };
    const fakeEnv: BlobTabEnv = {
      doc: {
        createElement: vi.fn(() => anchor) as unknown as Document['createElement'],
        body: {
          appendChild: vi.fn((node: unknown) => {
            appended.push(node);
            return node;
          }),
        } as unknown as HTMLElement,
      },
    };

    const opened = openPdfBlobInNewTab('blob:https://example.test/pdf-123', fakeEnv);

    expect(opened).toBe(true);
    expect(anchor.href).toBe('blob:https://example.test/pdf-123');
    expect(anchor.target).toBe('_blank');
    expect(anchor.rel).toBe('noopener noreferrer');
    expect(anchor.style.display).toBe('none');
    expect(appended).toEqual([anchor]);
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(anchor.remove).toHaveBeenCalledTimes(1);
  });

  it('tetap membersihkan elemen anchor jika click() melempar error', () => {
    const anchor = {
      href: '',
      target: '',
      rel: '',
      style: { display: '' },
      click: vi.fn(() => {
        throw new Error('click failed');
      }),
      remove: vi.fn(),
    };
    const fakeEnv: BlobTabEnv = {
      doc: {
        createElement: vi.fn(() => anchor) as unknown as Document['createElement'],
        body: {
          appendChild: vi.fn((node: unknown) => node),
        } as unknown as HTMLElement,
      },
    };

    expect(() =>
      openPdfBlobInNewTab('blob:https://example.test/pdf-err', fakeEnv),
    ).toThrow('click failed');
    expect(anchor.remove).toHaveBeenCalledTimes(1);
  });
});
