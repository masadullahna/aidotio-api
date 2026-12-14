import { Injectable } from '@nestjs/common';
import {
  HealthCheckService,
  HealthIndicatorResult,
  MemoryHealthIndicator,
} from '@nestjs/terminus';
import { HttpClient } from '@nestjs/http-client';
import { DataSource } from 'typeorm';

/** Aggregates API and downstream AI-service health indicators. */
@Injectable()
export class HealthService {
  private readonly aiUrl: string;

  constructor(
    private readonly health: HealthCheckService,
    private readonly memory: MemoryHealthIndicator,
    private readonly httpClient: HttpClient,
    private readonly dataSource: DataSource,
  ) {
    this.aiUrl = process.env.AI_SERVICE_URL ?? 'http://127.0.0.1:8000';
  }

  /** Runs all indicators; the heap limit is 150 MB. */
  async checkHealth() {
    return this.health.check([
      () => this.memory.checkHeap('api-memory', 150 * 1024 * 1024),
      () => this.checkApiUptime(),
      () => this.checkDatabase(),
      () => this.checkAiService(),
    ]);
  }

  /** Runs `SELECT 1`, which also wakes a suspended Neon compute; a failure is reported as down instead of throwing. */
  private async checkDatabase(): Promise<HealthIndicatorResult> {
    try {
      await this.dataSource.query('SELECT 1');
      return { database: { status: 'up' } };
    } catch {
      return { database: { status: 'down' } };
    }
  }

  /** Reports API process uptime. */
  private async checkApiUptime(): Promise<HealthIndicatorResult> {
    return {
      api: {
        status: 'up',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      },
    };
  }

  /** Pings the AI service /health endpoint; a failed request is reported as down instead of throwing. */
  private async checkAiService(): Promise<HealthIndicatorResult> {
    try {
      const res = await this.httpClient.get(`${this.aiUrl}/health`);
      const isHealthy = res.status >= 200 && res.status < 300;
      return {
        'ai-service': {
          status: isHealthy ? 'up' : 'down',
        },
      };
    } catch (error) {
      return {
        'ai-service': {
          status: 'down',
        },
      };
    }
  }
}
