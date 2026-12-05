import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { HealthCheck } from '@nestjs/terminus';
import { Public } from '@nestjs/authentication';
import { HealthService } from './health.service.js';

/** Public health endpoint for monitoring and load balancers. */
@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** Runs memory, uptime and AI-service checks. */
  @Public()
  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'System health check (API memory, uptime, AI downstream ping)' })
  @ApiResponse({ status: 200, description: 'System health status' })
  check() {
    return this.healthService.checkHealth();
  }
}
