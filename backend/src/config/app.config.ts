import { join } from 'path';

export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AdminSeedCredentials {
  email: string;
  password: string;
}

export interface AppConfig {
  port: number;
  databasePath: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  admin?: AdminSeedCredentials;
  seedDemoData: boolean;
}

const DEV_JWT_SECRET = 'dev-only-jwt-secret-change-me';
const DEV_ADMIN: AdminSeedCredentials = { email: 'admin@example.com', password: 'admin12345' };
const ONE_DAY_IN_SECONDS = 60 * 60 * 24;

/**
 * Reads runtime configuration from the environment. Development falls back to
 * clearly labelled defaults; production must provide its own secrets.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production';

  const jwtSecret = env.JWT_SECRET ?? (isProduction ? undefined : DEV_JWT_SECRET);
  if (!jwtSecret) {
    throw new Error('JWT_SECRET must be set when NODE_ENV=production.');
  }

  const admin = resolveAdminCredentials(env, isProduction);

  return {
    port: Number(env.PORT ?? 3001),
    databasePath: env.DATABASE_PATH ?? join(process.cwd(), 'data', 'ticket-booking.db'),
    jwtSecret,
    jwtExpiresInSeconds: Number(env.JWT_EXPIRES_IN_SECONDS ?? ONE_DAY_IN_SECONDS),
    admin,
    seedDemoData: env.SEED_DEMO_DATA !== 'false',
  };
}

function resolveAdminCredentials(
  env: NodeJS.ProcessEnv,
  isProduction: boolean,
): AdminSeedCredentials | undefined {
  const fallback = isProduction ? undefined : DEV_ADMIN;
  const email = env.ADMIN_EMAIL ?? fallback?.email;
  const password = env.ADMIN_PASSWORD ?? fallback?.password;
  return email && password ? { email, password } : undefined;
}
