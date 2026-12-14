import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { Profile } from '../users/entities/profile.entity.js';
import { ChatSession } from '../chat/entities/chat-session.entity.js';
import { Project } from '../projects/entities/project.entity.js';

try {
  process.loadEnvFile('.env');
} catch {
  // No .env file: the variables must already be in the environment.
}

/** Migrations always use the direct connection, since pooled connections do not support schema changes reliably. */
const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL must be set to run migrations.');
}

/** DataSource used by the TypeORM CLI (compiled to dist/database/data-source.js). */
export default new DataSource({
  type: 'postgres',
  url,
  ssl: process.env.DATABASE_SSL !== 'false',
  entities: [User, Profile, ChatSession, Project],
  migrations: [join(import.meta.dirname, 'migrations', '*.js')],
});
