/**
 * Persistence. Inside Claude (as an artifact) the data is saved in the
 * viewer's private folder of the artifact database → cloud, synced across
 * the viewer's devices. Elsewhere (GitHub Pages, a local file) it is saved in
 * the browser (localStorage).
 */
import { emptyData, normalize, type DentalData } from '@/lib/dental';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Runtime = { use(name: string): Promise<any> };

const LOCAL_KEY = 'dental-tracker:v1';
const DOC = 'state';

export type StorageKind = 'claude' | 'local';
export type SaveStatus = 'saved' | 'saving' | 'error';

export interface Store {
  kind: StorageKind;
  load(): DentalData;
  save(data: DentalData): void;
  onRemoteChange(cb: (d: DentalData) => void): () => void;
  onStatus(cb: (s: SaveStatus, msg?: string) => void): () => void;
}

const runtime = () => (window as unknown as { claude?: Runtime }).claude;
const timeout = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

function readLocal(): DentalData | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function localStore(): Store {
  const status = new Set<(s: SaveStatus, m?: string) => void>();
  const remote = new Set<(d: DentalData) => void>();
  window.addEventListener('storage', (e) => {
    if (e.key === LOCAL_KEY) {
      const d = readLocal();
      if (d) remote.forEach((cb) => cb(d));
    }
  });
  return {
    kind: 'local',
    load: () => readLocal() ?? emptyData(),
    save(data) {
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
        status.forEach((cb) => cb('saved'));
      } catch {
        status.forEach((cb) => cb('error', 'Không lưu được trên trình duyệt này. Hãy tải bản sao lưu.'));
      }
    },
    onRemoteChange: (cb) => (remote.add(cb), () => remote.delete(cb)),
    onStatus: (cb) => (status.add(cb), () => status.delete(cb)),
  };
}

/** Deterministic JSON so the copy read back from the store compares equal. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v as object)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v ?? null);
}

async function claudeStore(): Promise<Store | null> {
  const rt = runtime();
  if (!rt || typeof rt.use !== 'function') return null;
  const got = await timeout(Promise.all([rt.use('db'), rt.use('user')]), 12_000);
  if (!got) return null;
  const [db, user] = got;
  if (!db || !user) return null;
  const uid: string | null = await user.id();
  if (!uid) return null;
  let canWrite: boolean | null = null;
  try {
    canWrite = typeof user.can === 'function' ? await user.can('data.write') : null;
  } catch {
    canWrite = null;
  }
  if (canWrite === false) return null; // view-only viewer → keep data in their browser

  const ref = db.doc(`data/users/${uid}/${DOC}`);
  const snap = await timeout<any>(ref.get(), 20_000);
  if (!snap) throw new Error('Không kết nối được kho dữ liệu. Kiểm tra mạng rồi mở lại.');

  let current: DentalData = snap.exists ? normalize(snap.data()?.data) : emptyData();
  let saved = snap.exists ? stable(snap.data()) : '';
  const status = new Set<(s: SaveStatus, m?: string) => void>();
  const remote = new Set<(d: DentalData) => void>();
  const emit = (s: SaveStatus, m?: string) => status.forEach((cb) => cb(s, m));

  let pending: DentalData | null = null;
  let writing = false;
  const flush = async () => {
    if (writing) return;
    writing = true;
    emit('saving');
    try {
      while (pending) {
        const body = { data: pending };
        pending = null;
        const s = stable(body);
        if (s === saved) continue;
        try {
          await ref.set(body);
        } catch (e) {
          if ((e as { code?: string })?.code === 'unavailable') {
            await new Promise((r) => setTimeout(r, 1000));
            await ref.set(body);
          } else throw e;
        }
        saved = s;
      }
      emit('saved');
    } catch (e) {
      const code = (e as { code?: string })?.code;
      emit('error', code === 'invalid_argument' ? 'Tài khoản này chưa được quyền lưu dữ liệu. Hãy tải bản sao lưu.' : 'Chưa lưu được lên cloud, sẽ thử lại ở lần thay đổi tiếp theo.');
    } finally {
      writing = false;
      if (pending) void flush();
    }
  };

  const store: Store = {
    kind: 'claude',
    load: () => current,
    save(data) {
      current = data;
      pending = data;
      void flush();
    },
    onRemoteChange: (cb) => (remote.add(cb), () => remote.delete(cb)),
    onStatus: (cb) => (status.add(cb), () => status.delete(cb)),
  };

  // first use in the cloud: bring along data entered in this browser before
  if (!snap.exists) {
    const local = readLocal();
    if (local && (local.visits.length || local.settings.total_cost)) store.save(local);
  }

  ref.onSnapshot(
    (s: any) => {
      if (s.metadata?.hasPendingWrites || writing || pending || !s.exists) return;
      const body = stable(s.data());
      if (body === saved) return;
      saved = body;
      current = normalize(s.data()?.data);
      remote.forEach((cb) => cb(current));
    },
    () => {
      /* offline / revoked: keep working with the local copy */
    },
  );
  return store;
}

export async function openStore(): Promise<Store> {
  return (await claudeStore()) ?? localStore();
}

/** Save a generated file (artifact downloads capability, else a normal download). */
export async function downloadFile(filename: string, content: string, mime: string) {
  const rt = runtime();
  if (rt && typeof rt.use === 'function') {
    const dl = await timeout(rt.use('downloads'), 3000);
    if (dl) {
      try {
        await dl.save({ filename, data: content });
      } catch (e) {
        if ((e as { code?: string })?.code !== 'declined') throw new Error('Không lưu được file.');
      }
      return;
    }
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
