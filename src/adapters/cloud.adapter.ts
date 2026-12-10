import { getDatabase } from '@/services/auth.service';
import type { Alarm, Dream, DreamTheme, TarotReading } from '@/services/types';

export type CloudData = {
  dreams: Dream[];
  themes: DreamTheme[];
  alarms: Alarm[];
  readings: TarotReading[];
};

const COLLECTIONS = {
  dreams: 'dreams',
  themes: 'themes',
  alarms: 'alarms',
  readings: 'readings',
} as const;

/** CloudBase Web 端单次查询上限保守取 20，避免不同环境限制差异导致漏数据 */
const PAGE_SIZE = 20;
const WRITE_CONCURRENCY = 8;

function sanitize(item: object): Record<string, unknown> {
  const raw = JSON.parse(JSON.stringify(item)) as Record<string, unknown>;
  Object.keys(raw).forEach((key) => {
    if (key.startsWith('_')) delete raw[key];
  });
  return raw;
}

async function writeCollection(name: string, items: object[]): Promise<void> {
  if (!items.length) return;
  const db = await getDatabase();
  if (!db) throw new Error('未配置 CloudBase 环境');

  const collection = db.collection(name);
  for (let index = 0; index < items.length; index += WRITE_CONCURRENCY) {
    const chunk = items.slice(index, index + WRITE_CONCURRENCY);
    await Promise.all(
      chunk.map((item) => {
        const id = String((item as { id?: string }).id || '');
        if (!id) return Promise.resolve();
        return collection.doc(id).set(sanitize(item));
      }),
    );
  }
}

async function readCollection<T>(name: string): Promise<T[]> {
  const db = await getDatabase();
  if (!db) throw new Error('未配置 CloudBase 环境');

  const collection = db.collection<T>(name);
  const all: T[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const result = await collection.skip(offset).limit(PAGE_SIZE).get();
    const page = Array.isArray(result.data) ? result.data : [];

    page.forEach((item) => {
      const raw = { ...(item as Record<string, unknown>) };
      Object.keys(raw).forEach((key) => {
        if (key.startsWith('_')) delete raw[key];
      });
      all.push(raw as T);
    });

    if (page.length < PAGE_SIZE) break;
    if (typeof result.total === 'number' && all.length >= result.total) break;
  }

  return all;
}

export async function uploadAll(data: CloudData): Promise<void> {
  await writeCollection(COLLECTIONS.dreams, data.dreams);
  await writeCollection(COLLECTIONS.themes, data.themes);
  await writeCollection(COLLECTIONS.alarms, data.alarms);
  await writeCollection(COLLECTIONS.readings, data.readings);
}

export async function fetchAll(): Promise<CloudData> {
  const [dreams, themes, alarms, readings] = await Promise.all([
    readCollection<Dream>(COLLECTIONS.dreams),
    readCollection<DreamTheme>(COLLECTIONS.themes),
    readCollection<Alarm>(COLLECTIONS.alarms),
    readCollection<TarotReading>(COLLECTIONS.readings),
  ]);

  return { dreams, themes, alarms, readings };
}
