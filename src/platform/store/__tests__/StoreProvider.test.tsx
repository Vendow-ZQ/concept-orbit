import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import { StoreProvider, useStore, useStoreQuery, useStoreReady } from '../StoreProvider';
import { IdbStore, DB_NAME } from '../idbStore';
import { MemoryStore } from '../memoryStore';
import { makePage, makeSeedBundle } from '../../../test/fixtures';

const seed = makeSeedBundle();

afterEach(async () => {
  await deleteDB(DB_NAME);
});

function Probe() {
  const store = useStore();
  const ready = useStoreReady();
  const { data, loading } = useStoreQuery((s) => s.getPages(), []);

  return (
    <div>
      <span data-testid="ready">{String(ready)}</span>
      <span data-testid="kind">{store.constructor.name}</span>
      <span data-testid="pages">{loading ? 'loading' : (data ?? []).map((p) => p.id).join(',')}</span>
      <button
        type="button"
        onClick={() => {
          void store.putPage(makePage({ id: 'extra-page', title: '新增页面' }));
        }}
      >
        新增
      </button>
    </div>
  );
}

describe('StoreProvider', () => {
  it('初始化 IdbStore、写入种子并支持 useStoreQuery 监听 store-changed 重新查询', async () => {
    render(
      <StrictMode>
        <StoreProvider seed={seed}>
          <Probe />
        </StoreProvider>
      </StrictMode>
    );

    await waitFor(() => expect(screen.getByTestId('ready')).toHaveTextContent('true'));
    expect(screen.getByTestId('kind')).toHaveTextContent('IdbStore');
    await waitFor(() => expect(screen.getByTestId('pages')).toHaveTextContent('test-page-1'));
    expect(screen.queryByTestId('store-fallback-notice')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '新增' }));
    await waitFor(() => {
      const ids = (screen.getByTestId('pages').textContent ?? '').split(',').sort();
      expect(ids).toEqual(['extra-page', 'test-page-1']);
    });
  });

  it('IDB 初始化失败时自动降级 MemoryStore 并提示', async () => {
    const broken = new MemoryStore();
    broken.init = async () => {
      throw new Error('IndexedDB 被禁用');
    };

    render(
      <StoreProvider seed={seed} createIdbStore={() => broken}>
        <Probe />
      </StoreProvider>
    );

    await waitFor(() => expect(screen.getByTestId('ready')).toHaveTextContent('true'));
    expect(screen.getByTestId('kind')).toHaveTextContent('MemoryStore');
    const notice = screen.getByTestId('store-fallback-notice');
    expect(notice).toHaveAttribute('role', 'alert');
    expect(notice).toHaveTextContent('已降级为内存存储');
    await waitFor(() => expect(screen.getByTestId('pages')).toHaveTextContent('test-page-1'));
  });

  it('createIdbStore 默认创建 IdbStore', async () => {
    let captured: unknown;
    function Capture() {
      captured = useStore();
      return null;
    }
    render(
      <StoreProvider seed={seed}>
        <Capture />
      </StoreProvider>
    );
    await waitFor(() => expect(captured).toBeInstanceOf(IdbStore));
  });
});
