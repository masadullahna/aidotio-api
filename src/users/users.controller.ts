import { Controller, Patch, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { UsersService } from './users.service.js';
import { UpdateProfileDto } from './dto/user.dto.js';
import type { User } from './entities/user.entity.js';
import { ProfileResponseDto } from '../common/dto/responses.dto.js';

/** Endpoints for the authenticated user's own profile. */
@ApiTags('Users')
@ApiBearerAuth('JWT-auth')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Patch('profile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update current user profile (firstName, lastName, mobilePhone)' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully', type: ProfileResponseDto })
  @ApiResponse({ status: 400, description: 'Validation failed (e.g. invalid mobilePhone)' })
  async updateProfile(@Body() dto: UpdateProfileDto, @CurrentUser() user: User) {
    const userId = user?.id ?? (user as any)?.sub;
    return this.usersService.updateProfile(userId, dto);
  }
}
