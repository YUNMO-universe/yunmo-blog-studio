import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BlogSettings, Post, SyncLog } from '../types';
import { DEFAULT_SETTINGS } from '../lib/paths';

export interface StoredMeta {
  settings: BlogSettings;
  logs: SyncLog[];
  lastSyncAt?: string;
  firstRunDone: boolean;
  schemaVersion: number;
}

interface MetaRecord {
  key: string;
  value: StoredMeta;
}

interface StudioDatabase extends DBSchema {
  posts: {
    key: string;
    value: Post;
  };
  meta: {
    key: string;
    value: MetaRecord;
  };
}

const DB_NAME = 'yunmo-blog-studio';
const DB_VERSION = 1;
const META_KEY = 'state';

let dbPromise: Promise<IDBPDatabase<StudioDatabase>> | null = null;

function getDb(): Promise<IDBPDatabase<StudioDatabase>> {
  if (!dbPromise) {
    dbPromise = openDB<StudioDatabase>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('posts')) db.createObjectStore('posts', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

export function defaultMeta(): StoredMeta {
  return {
    settings: { ...DEFAULT_SETTINGS },
    logs: [],
    firstRunDone: false,
    schemaVersion: 1,
  };
}

export interface LoadedState {
  posts: Post[];
  meta: StoredMeta;
}

export async function loadState(): Promise<LoadedState> {
  const db = await getDb();
  const [posts, metaRecord] = await Promise.all([db.getAll('posts'), db.get('meta', META_KEY)]);
  const meta = metaRecord?.value ? { ...defaultMeta(), ...metaRecord.value } : defaultMeta();
  return { posts: posts ?? [], meta };
}

export async function persistMeta(meta: StoredMeta): Promise<void> {
  const db = await getDb();
  await db.put('meta', { key: META_KEY, value: meta });
}

export async function persistPost(post: Post): Promise<void> {
  const db = await getDb();
  await db.put('posts', post);
}

export async function persistPosts(posts: Post[]): Promise<void> {
  if (!posts.length) return;
  const db = await getDb();
  const tx = db.transaction('posts', 'readwrite');
  for (const post of posts) {
    void tx.store.put(post);
  }
  await tx.done;
}

export async function removePost(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('posts', id);
}

export async function removePosts(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const db = await getDb();
  const tx = db.transaction('posts', 'readwrite');
  for (const id of ids) {
    void tx.store.delete(id);
  }
  await tx.done;
}

export async function clearPosts(): Promise<void> {
  const db = await getDb();
  await db.clear('posts');
}

export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise;
  db.close();
  dbPromise = null;
}
