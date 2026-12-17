const retryDelayMs = 100;
const maxAttempts = 30;

// One Gearlivo database per origin: the wa-sqlite OPFS VFS keeps a `.ahp-<random>` directory of empty temporary-file handles next to the database, and its name is random per VFS
// instance, so it cannot be tied to this database. Every `.ahp-` entry at the root of the origin is therefore treated as ours. Do not host another OPFS database on the same origin.
function matches(name: string, dbFilename: string): boolean {
  return name.startsWith('.ahp-') || name === dbFilename || name.startsWith(`${dbFilename}-`) || name.startsWith(`${dbFilename}.`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// CMD-029: removes the database file, its journal, -wal and -shm companions and the VFS temp-file pool from the origin private file system.
// A worker may still hold a file handle for a moment after close(), so a locked entry is retried.
export async function deleteOpfsDatabase(dbFilename: string): Promise<void> {
  const root = await navigator.storage.getDirectory();
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const names: string[] = [];
    for await (const name of root.keys()) if (matches(name, dbFilename)) names.push(name);
    if (names.length === 0) return;
    let lastError: unknown;
    for (const name of names) {
      try {
        await root.removeEntry(name, { recursive: true });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') continue;
        lastError = error;
      }
    }
    if (lastError === undefined) continue;
    if (attempt === maxAttempts) throw lastError instanceof Error ? lastError : new Error('Could not delete the local database files');
    await sleep(retryDelayMs);
  }
}
