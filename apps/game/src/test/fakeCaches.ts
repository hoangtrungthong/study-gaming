/** Cache Storage giả trong bộ nhớ cho test (jsdom không có `caches`): lưu byte theo URL, mỗi lần `match` trả `Response` mới. */
export class FakeCache {
  readonly files = new Map<string, Uint8Array>();
  failPut = false;

  async match(url: string | { url: string }): Promise<Response | undefined> {
    const bytes = this.files.get(typeof url === 'string' ? url : url.url);
    return bytes ? new Response(bytes.slice()) : undefined;
  }

  async put(url: string, res: Response): Promise<void> {
    if (this.failPut) throw new DOMException('hết chỗ', 'QuotaExceededError');
    this.files.set(url, new Uint8Array(await res.arrayBuffer()));
  }

  async delete(url: string | { url: string }): Promise<boolean> {
    return this.files.delete(typeof url === 'string' ? url : url.url);
  }

  async keys(): Promise<{ url: string }[]> {
    return [...this.files.keys()].map((url) => ({ url }));
  }
}

export class FakeCacheStorage {
  readonly stores = new Map<string, FakeCache>();
  failOpen = false;

  async open(name: string): Promise<FakeCache> {
    if (this.failOpen) throw new Error('Cache Storage bị chặn');
    let cache = this.stores.get(name);
    if (!cache) this.stores.set(name, (cache = new FakeCache()));
    return cache;
  }

  /** Các URL đang có trong một bộ nhớ đệm (để kiểm). */
  urls(name: string): string[] {
    return [...(this.stores.get(name)?.files.keys() ?? [])];
  }

  asCacheStorage(): CacheStorage {
    return this as unknown as CacheStorage;
  }
}
