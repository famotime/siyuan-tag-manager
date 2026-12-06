import { describe, it, expect, vi, afterEach } from 'vitest';
import { copyTextToClipboard } from '../src/utils/clipboard';

describe('copyTextToClipboard 剪贴板写入工具', () => {
  const originalNavigator = globalThis.navigator;
  const originalDocument = globalThis.document;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: originalDocument,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('空字符串直接返回 false 不写入剪贴板', async () => {
    const writeText = vi.fn();
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
      writable: true,
    });

    expect(await copyTextToClipboard('')).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('优先使用 navigator.clipboard.writeText 成功写入并返回 true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
      writable: true,
    });

    const ok = await copyTextToClipboard('## 引用列表');
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('## 引用列表');
  });

  it('Clipboard API 被拒时降级使用临时 textarea + execCommand 并清理 DOM', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('permission denied'));
    Object.defineProperty(globalThis, 'navigator', {
      value: { clipboard: { writeText } },
      configurable: true,
      writable: true,
    });

    const appended: any[] = [];
    const removed: any[] = [];
    const fakeTextarea: any = {
      value: '',
      style: {},
      setAttribute: vi.fn(),
      select: vi.fn(),
      setSelectionRange: vi.fn(),
    };
    const execCommand = vi.fn().mockReturnValue(true);

    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: vi.fn().mockReturnValue(fakeTextarea),
        execCommand,
        body: {
          appendChild: (el: any) => {
            appended.push(el);
            return el;
          },
          removeChild: (el: any) => {
            removed.push(el);
            return el;
          },
        },
      },
      configurable: true,
      writable: true,
    });

    const ok = await copyTextToClipboard('fallback text');
    expect(ok).toBe(true);
    expect(fakeTextarea.value).toBe('fallback text');
    expect(fakeTextarea.select).toHaveBeenCalledTimes(1);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(appended).toHaveLength(1);
    expect(removed).toHaveLength(1);
  });

  it('无可用 Clipboard API 且非浏览器环境时安全返回 false', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: undefined,
      configurable: true,
      writable: true,
    });

    expect(await copyTextToClipboard('hello')).toBe(false);
  });
});
