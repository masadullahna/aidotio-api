import {
  Controller,
  Post,
  Get,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Public, CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { SignUpDto, SignInDto } from './dto/auth.dto.js';
import { AuthResponseDto, UserResponseDto } from '../common/dto/responses.dto.js';

/** Public sign-up and sign-in endpoints plus the authenticated profile lookup. */
@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** Registers a new account and returns the user with a JWT. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('sign-up')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new user account with email, username and strong password' })
  @ApiResponse({ status: 201, description: 'User account created successfully', type: AuthResponseDto })
  @ApiResponse({ status: 400, description: 'Validation failed or username is reserved' })
  @ApiResponse({ status: 409, description: 'Username or email already exists' })
  async signUp(@Body() dto: SignUpDto) {
    return this.authService.signUp(dto);
  }

  /** Signs in with a username or email and returns the user with a JWT. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with identifier (username or email) and password' })
  @ApiResponse({ status: 200, description: 'User signed in successfully; returns JWT token', type: AuthResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async signIn(@Body() dto: SignInDto) {
    return this.authService.signIn(dto);
  }

  /** Returns the currently authenticated user with their profile. */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get current authenticated user profile' })
  @ApiResponse({ status: 200, description: 'User profile retrieved successfully', type: UserResponseDto })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMe(@CurrentUser() user: any) {
    // The guard already loaded the user, so answer from it; fall back to a lookup if it only resolved raw JWT claims.
    if (user?.username) return this.authService.toMe(user);
    return this.authService.getMe(user?.id ?? user?.sub);
  }
}
