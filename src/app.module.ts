import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpClientModule } from '@nestjs/http-client';
import { AuthenticationModule } from '@nestjs/authentication';
import { createObserveModule } from '@nestjs/observe';
import { HealthModule } from './health/health.module.js';
import { RagModule } from './rag/rag.module.js';
import { UsersModule } from './users/users.module.js';
import { AuthModule } from './auth/auth.module.js';
import { User } from './users/entities/user.entity.js';
import { Profile } from './users/entities/profile.entity.js';
import { ChatSession } from './chat/entities/chat-session.entity.js';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard.js';

/** Returns the JWT signing secret, refusing to start without a strong one so tokens cannot be forged from a default. */
function requireJwtSecret(secret: string | undefined): string {
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters.');
  }
  return secret;
}

/** Observability module and instrumentation hook, created once and shared with bootstrap. */
export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'better-sqlite3',
        database: config.get<string>('DATABASE_NAME', 'database.sqlite'),
        entities: [User, Profile, ChatSession],
        // Auto-sync can drop or alter columns, so it is for local development only.
        synchronize: process.env.NODE_ENV !== 'production',
      }),
    }),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      globalGuard: true,
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: requireJwtSecret(config.get<string>('JWT_SECRET')),
          ttl: '24h',
        },
        refreshToken: false,
        allowInMemoryStorage: true,
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    HttpClientModule.register({
      isGlobal: true,
    }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'aidotio-api',
    }),
    HealthModule,
    UsersModule,
    AuthModule,
    RagModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
/** Root module wiring configuration, database, authentication, HTTP client and feature modules. */
export class AppModule {}
