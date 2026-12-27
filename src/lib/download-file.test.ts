import { describe, expect, it, vi } from 'vitest';
import { downloadBlobFile, downloadTextFile } from './download-file';

describe('download-file helpers', () => {
  it('returns safely when document is unavailable (SSR / Node)', () => {
    expect(() => downloadTextFile('test.txt', 'hello')).not.toThrow();
    expect(() =>
      downloadBlobFile(new Blob(['hello'], { type: 'text/plain' }), 'test.txt'),
    ).not.toThrow();
  });

  it('creates an anchor, triggers click, and revokes the object URL when DOM is mocked', () => {
    const clickMock = vi.fn();
    const removeMock = vi.fn();
    const appendChildMock = vi.fn();
    const anchor = {
      href: '',
      download: '',
      rel: '',
      click: clickMock,
      remove: removeMock,
    };

    const originalDoc = globalThis.document;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    const createObjectUrlMock = vi.fn(() => 'blob:mock-url');
    const revokeObjectUrlMock = vi.fn();

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        createElement: vi.fn(() => anchor),
        body: { appendChild: appendChildMock },
      },
    });
    URL.createObjectURL = createObjectUrlMock;
    URL.revokeObjectURL = revokeObjectUrlMock;

    try {
      downloadTextFile('backup.json', '{"ok":true}', 'application/json');
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      expect(anchor.href).toBe('blob:mock-url');
      expect(anchor.download).toBe('backup.json');
      expect(anchor.rel).toBe('noopener');
      expect(appendChildMock).toHaveBeenCalledWith(anchor);
      expect(clickMock).toHaveBeenCalledTimes(1);
      expect(removeMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:mock-url');
    } finally {
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDoc,
      });
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
