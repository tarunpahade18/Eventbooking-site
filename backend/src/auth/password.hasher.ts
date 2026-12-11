import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keyLength: number,
) => Promise<Buffer>;

const SCHEME = 'scrypt';
const SALT_BYTES = 16;
const KEY_LENGTH = 64;

/** Hashes passwords with scrypt and a per-password random salt, using Node's built-in crypto. */
@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_BYTES);
    const derived = await scrypt(password, salt, KEY_LENGTH);
    return [SCHEME, salt.toString('base64'), derived.toString('base64')].join('$');
  }

  async verify(password: string, storedHash: string): Promise<boolean> {
    const [scheme, saltBase64, hashBase64] = storedHash.split('$');
    if (scheme !== SCHEME || !saltBase64 || !hashBase64) {
      return false;
    }

    const expected = Buffer.from(hashBase64, 'base64');
    const actual = await scrypt(password, Buffer.from(saltBase64, 'base64'), expected.length);
    return timingSafeEqual(expected, actual);
  }
}
