/**
 * Point de branchement du stockage interne de l'entreprise.
 * L'API travaille sur un `DataStore` en mémoire ; un `StoreAdapter` le charge au démarrage et
 * l'enregistre après chaque écriture. Fourni : un adaptateur fichier JSON (référence, pour tests).
 * À remplacer par l'adaptateur de la base interne (PostgreSQL, SQL Server…) : voir docs/06-integration-interne.md.
 */
import { readFile, rename, writeFile } from 'node:fs/promises';
import { isCompatibleStore, type DataStore } from '@gix/core';

export interface StoreAdapter {
  load(): Promise<DataStore | null>;
  save(store: DataStore): Promise<void>;
}

/** Adaptateur de référence : un fichier JSON (écriture atomique). Activé par GIX_DATA_FILE. */
export class JsonFileStore implements StoreAdapter {
  constructor(private path: string) {}
  async load() {
    try {
      const s = JSON.parse(await readFile(this.path, 'utf8'));
      return isCompatibleStore(s) ? s : null;
    } catch {
      return null;
    }
  }
  async save(store: DataStore) {
    const tmp = `${this.path}.tmp`;
    await writeFile(tmp, JSON.stringify(store));
    await rename(tmp, this.path);
  }
}

export function storeAdapterFromEnv(): StoreAdapter | null {
  return process.env.GIX_DATA_FILE ? new JsonFileStore(process.env.GIX_DATA_FILE) : null;
}
