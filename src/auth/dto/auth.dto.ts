import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  IsStrongPassword,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsNotReservedUsername } from '../../common/validators/is-not-reserved-username.validator.js';

/** Request body for registering a new account. */
export class SignUpDto {
  @ApiProperty({
    example: 'MuhammadAsad',
    description: 'Unique case-preserved username (0-9, a-z, A-Z, _, -, .)',
  })
  @IsNotEmpty({ message: 'Username is required' })
  @IsString()
  @Matches(/^[a-zA-Z0-9_.-]+$/, {
    message:
      'Username can only contain letters (a-z, A-Z), numbers (0-9), underscores (_), hyphens (-), and dots (.)',
  })
  @IsNotReservedUsername()
  username!: string;

  @ApiProperty({
    example: 'asad@aidotio.com',
    description: 'Valid unique user email address',
  })
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email address' })
  email!: string;

  @ApiProperty({
    example: 'StrongPass123!',
    description: 'Min 8 chars, uppercase, lowercase, number, and special character',
  })
  @IsNotEmpty({ message: 'Password is required' })
  @IsStrongPassword(
    {
      minLength: 8,
      minLowercase: 1,
      minUppercase: 1,
      minNumbers: 1,
      minSymbols: 1,
    },
    {
      message:
        'Password must be at least 8 characters long and contain at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special symbol',
    },
  )
  password!: string;
}

/** Request body for signing in with a username or email and a password. */
export class SignInDto {
  @ApiProperty({
    example: 'MuhammadAsad',
    description: 'Username or email address of the account',
  })
  @IsNotEmpty({ message: 'Identifier (username or email) is required' })
  @IsString()
  identifier!: string;

  @ApiProperty({
    example: 'StrongPass123!',
    description: 'Account password',
  })
  @IsNotEmpty({ message: 'Password is required' })
  @IsString()
  password!: string;
}
