import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { DatabaseSync } from 'node:sqlite';
import { APP_CONFIG, AppConfig } from '../config/app.config';
import { SCHEMA_SQL } from './schema';

export type SqlValue = string | number | null;

/** Thin, typed wrapper around Node's built-in SQLite driver (no native build step). */
@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly connection: DatabaseSync;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    mkdirSync(dirname(config.databasePath), { recursive: true });
    this.connection = new DatabaseSync(config.databasePath);
    this.connection.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.connection.exec(SCHEMA_SQL);
  }

  all<T>(sql: string, params: SqlValue[] = []): T[] {
    return this.connection.prepare(sql).all(...params) as unknown as T[];
  }

  get<T>(sql: string, params: SqlValue[] = []): T | undefined {
    return this.connection.prepare(sql).get(...params) as unknown as T | undefined;
  }

  run(sql: string, params: SqlValue[] = []): { changes: number; lastInsertRowid: number } {
    const result = this.connection.prepare(sql).run(...params);
    return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
  }

  /** Runs the work atomically; any thrown error rolls every change back. */
  transaction<T>(work: () => T): T {
    this.connection.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.connection.exec('COMMIT');
      return result;
    } catch (error) {
      this.connection.exec('ROLLBACK');
      throw error;
    }
  }

  onModuleDestroy(): void {
    this.connection.close();
  }
}
