import { IsOptional, IsString, IsMobilePhone } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** Request body for updating profile details; omitted fields are left unchanged. */
export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Muhammad', description: 'User first name' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Asad', description: 'User last name' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional({ example: '+923001234567', description: 'Valid mobile phone number with country code' })
  @IsOptional()
  @IsMobilePhone(
    undefined,
    { strictMode: false },
    { message: 'Please provide a valid mobile phone number' },
  )
  mobilePhone?: string;
}

/** Public user data returned by the API. */
export class UserResponseDto {
  id!: string;
  username!: string;
  email!: string;
  isActive!: boolean;
  profile?: {
    firstName?: string | null;
    lastName?: string | null;
    mobilePhone?: string | null;
  } | null;
  createdAt!: Date;
}
