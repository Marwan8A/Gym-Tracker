type HistoryStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export class WorkoutSyncConflict extends Error {}

function canonicalJson(value: unknown) {
  return JSON.stringify(value, (_key, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
  });
}

export async function syncHistory(storage: HistoryStorage, key: string, cloud: {
  read: () => Promise<unknown>;
  write: (history: unknown, expected: string | null) => Promise<unknown>;
}) {
  const baseKey = `${key}:synced`;
  const base = storage.getItem(baseKey);
  const current = storage.getItem(key);
  const hasLocalChanges = current !== null && current !== base;
  let history = await cloud.read();

  if (hasLocalChanges) {
    const local = JSON.parse(current);
    // A previous upload may have succeeded even if its response was lost.
    if (history === undefined || canonicalJson(history) !== canonicalJson(local)) {
      if ((history === undefined) !== (base === null)) throw new WorkoutSyncConflict();
      history = await cloud.write(local, base);
      if (history === undefined) throw new WorkoutSyncConflict();
    }
  }

  // Never overwrite a local edit made during a network request.
  const unchanged = storage.getItem(key) === current;
  // A concurrent edit still depends on the old base if this was only a pull.
  if (!unchanged && !hasLocalChanges) return true;
  if (history !== undefined) {
    const saved = JSON.stringify(history);
    if (unchanged) storage.setItem(key, saved);
    storage.setItem(baseKey, saved);
  } else {
    if (unchanged) storage.removeItem(key);
    storage.removeItem(baseKey);
  }
  return !unchanged;
}
