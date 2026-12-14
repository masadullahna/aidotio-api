import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

/** Returns the Postgres connection string, preferring the pooled one (needed on serverless) over the direct one. */
function requireDatabaseUrl(config: ConfigService): string {
  const url = config.get<string>('DATABASE_URL_POOLED') ?? config.get<string>('DATABASE_URL');
  if (!url) {
    throw new Error('DATABASE_URL (or DATABASE_URL_POOLED) must be set to a Postgres connection string.');
  }
  return url;
}

/** Owns the Postgres connection; feature modules register their entities with TypeOrmModule.forFeature. */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: requireDatabaseUrl(config),
        ssl: config.get<string>('DATABASE_SSL', 'true') !== 'false',
        autoLoadEntities: true,
        poolSize: 10,
        extra: {
          // Long enough that normal chat traffic reuses open connections instead of redoing TLS to Neon.
          idleTimeoutMillis: 45_000,
          connectionTimeoutMillis: 30_000,
          keepAlive: true,
          keepAliveInitialDelayMillis: 10_000,
        },
        retryAttempts: 5,
        retryDelay: 3000,
        // Off by default: the schema comes from migrations. Syncing diffs the whole remote schema on every boot.
        synchronize: config.get<string>('DATABASE_SYNCHRONIZE') === 'true',
      }),
    }),
  ],
})
export class DatabaseModule {}
