import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { StaticPage, StaticSettings, SyncLog } from '../types';
import { DEFAULT_STATIC_SETTINGS } from '../lib/staticSite';

export interface StaticStoredMeta {
  settings: StaticSettings;
  logs: SyncLog[];
  lastSyncAt?: string;
  firstRunDone: boolean;
  schemaVersion: number;
}

interface MetaRecord {
  key: string;
  value: StaticStoredMeta;
}

interface StaticDatabase extends DBSchema {
  pages: {
    key: string;
    value: StaticPage;
  };
  meta: {
    key: string;
    value: MetaRecord;
  };
}

const DB_NAME = 'yunmo-blog-studio-site';
const DB_VERSION = 1;
const META_KEY = 'state';

let dbPromise: Promise<IDBPDatabase<StaticDatabase>> | null = null;

function getDb(): Promise<IDBPDatabase<StaticDatabase>> {
  if (!dbPromise) {
    dbPromise = openDB<StaticDatabase>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('pages')) db.createObjectStore('pages', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

export function defaultStaticMeta(): StaticStoredMeta {
  return {
    settings: { ...DEFAULT_STATIC_SETTINGS },
    logs: [],
    firstRunDone: false,
    schemaVersion: 1,
  };
}

export interface LoadedStaticState {
  pages: StaticPage[];
  meta: StaticStoredMeta;
}

export async function loadStaticState(): Promise<LoadedStaticState> {
  const db = await getDb();
  const [pages, metaRecord] = await Promise.all([db.getAll('pages'), db.get('meta', META_KEY)]);
  const meta = metaRecord?.value ? { ...defaultStaticMeta(), ...metaRecord.value } : defaultStaticMeta();
  return { pages: pages ?? [], meta };
}

export async function persistStaticMeta(meta: StaticStoredMeta): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key: META_KEY, value: meta });
}

export async function persistStaticPage(page: StaticPage): Promise<void> {
  const db = await getDb();
  await db.put('pages', page);
}

export async function persistStaticPages(pages: StaticPage[]): Promise<void> {
  if (!pages.length) return;
  const db = await getDb();
  const tx = db.transaction('pages', 'readwrite');
  for (const page of pages) void tx.store.put(page);
  await tx.done;
}

export async function removeStaticPage(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('pages', id);
}

export async function removeStaticPages(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await getDb();
  const tx = db.transaction('pages', 'readwrite');
  for (const id of ids) void tx.store.delete(id);
  await tx.done;
}

export async function clearStaticPages(): Promise<void> {
  const db = await getDb();
  await db.clear('pages');
}

export async function closeStaticDatabase(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise;
  db.close();
  dbPromise = null;
}
