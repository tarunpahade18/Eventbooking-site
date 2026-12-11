import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { UserRecord, UserRole } from './user.model';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

export interface NewUserValues {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

const SELECT_USER = 'SELECT id, name, email, password_hash, role, created_at FROM users';

@Injectable()
export class UserRepository {
  constructor(private readonly db: DatabaseService) {}

  findById(id: number): UserRecord | undefined {
    const row = this.db.get<UserRow>(`${SELECT_USER} WHERE id = ?`, [id]);
    return row && toRecord(row);
  }

  findByEmail(email: string): UserRecord | undefined {
    const row = this.db.get<UserRow>(`${SELECT_USER} WHERE email = ?`, [email]);
    return row && toRecord(row);
  }

  create(values: NewUserValues): UserRecord {
    const { lastInsertRowid } = this.db.run(
      'INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
      [values.name, values.email, values.passwordHash, values.role, new Date().toISOString()],
    );
    const created = this.findById(lastInsertRowid);
    if (!created) {
      throw new Error(`User ${lastInsertRowid} was not found immediately after insert.`);
    }
    return created;
  }
}

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}
