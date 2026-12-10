/**
 * Opens the one SQLite database and brings it to the current schema (spec §4).
 *
 * Copied from apps/meal-planner/src/app/data/database.ts with the database name and the
 * migration list changed (DECISIONS.md says why it was copied rather than shared).
 * Opened once, on first use, and shared: `ready` is the same promise for every caller,
 * so two pages asking at startup do not race to create two connections.
 */

import { Injectable } from '@angular/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { Capacitor } from '@capacitor/core';
import { migrate } from '@metrum/fit-for-the-realm-data';
import type { SqlDb } from '@metrum/shared-sqlite';
import { capacitorSqlDb } from '@metrum/shared-sqlite-capacitor';
import { appClock } from '../platform/playtest';

const DB_NAME = 'fit_for_the_realm';

@Injectable({ providedIn: 'root' })
export class Database {
  private opening: Promise<{ db: SqlDb; version: number }> | null = null;

  /** The migrated database's schema version, once it is open. */
  async ready(): Promise<number> {
    this.opening ??= open();
    return (await this.opening).version;
  }

  /** The migrated database. */
  async db(): Promise<SqlDb> {
    this.opening ??= open();
    return (await this.opening).db;
  }
}

async function open(): Promise<{ db: SqlDb; version: number }> {
  const platform = Capacitor.getPlatform();
  const sqlite = new SQLiteConnection(CapacitorSQLite);

  if (platform === 'web') {
    // jeep-sqlite from its custom-elements build, not its lazy loader, which collides with
    // Ionic's Stencil runtime (Meal Planner DECISIONS.md). Its sql.js wasm is copied to
    // assets/ by project.json. The path is relative to the page's base: jeep-sqlite's default
    // is "/assets", the server root, which on the Playtest Hub is not this app's folder and
    // answers with HTML, so the database never opens and first run never renders.
    const { defineCustomElement } = await import('jeep-sqlite/dist/components/jeep-sqlite');
    defineCustomElement();
    if (!document.querySelector('jeep-sqlite')) {
      const element = document.createElement('jeep-sqlite');
      element.setAttribute('wasmpath', 'assets');
      document.body.appendChild(element);
    }
    await customElements.whenDefined('jeep-sqlite');
    await sqlite.initWebStore();
  }

  const consistent = (await sqlite.checkConnectionsConsistency()).result;
  const exists = (await sqlite.isConnection(DB_NAME, false)).result;
  const conn =
    consistent && exists
      ? await sqlite.retrieveConnection(DB_NAME, false)
      : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await conn.open();

  const db = capacitorSqlDb(conn, platform === 'web' ? () => sqlite.saveToStore(DB_NAME) : null);
  const version = await migrate(db, appClock);
  return { db, version };
}
