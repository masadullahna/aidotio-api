import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtAuthProvider } from './providers/jwt-auth.provider.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthProvider],
  exports: [AuthService, JwtAuthProvider],
})
/** Authentication feature module: controller, service and JWT provider. */
export class AuthModule {}
