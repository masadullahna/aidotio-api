import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  IsStrongPassword,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsNotReservedUsername } from '../../common/validators/is-not-reserved-username.validator.js';

/** Longest email address allowed by RFC 5321. */
export const EMAIL_MAX_LENGTH = 254;
/** Caps password size so a huge body cannot make the server hash megabytes of input. */
export const PASSWORD_MAX_LENGTH = 128;

/** Trims surrounding whitespace from string input and leaves any other type for validation to reject. */
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Trims and lowercases string input, matching how emails are stored. */
const trimAndLowercase = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Request body for registering a new account. */
export class SignUpDto {
  @ApiProperty({
    example: 'MuhammadAsad',
    description: 'Unique case-preserved username (0-9, a-z, A-Z, _, -, .)',
  })
  @Transform(trim)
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
  @Transform(trimAndLowercase)
  @IsNotEmpty({ message: 'Email is required' })
  @MaxLength(EMAIL_MAX_LENGTH, { message: `Email must be at most ${EMAIL_MAX_LENGTH} characters long` })
  @IsEmail({}, { message: 'Invalid email address' })
  email!: string;

  @ApiProperty({
    example: 'StrongPass123!',
    description: `8-${PASSWORD_MAX_LENGTH} chars with uppercase, lowercase, number, and special character`,
  })
  @IsNotEmpty({ message: 'Password is required' })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`,
  })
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
  @Transform(trim)
  @IsNotEmpty({ message: 'Identifier (username or email) is required' })
  @IsString()
  @MaxLength(EMAIL_MAX_LENGTH, {
    message: `Identifier must be at most ${EMAIL_MAX_LENGTH} characters long`,
  })
  identifier!: string;

  @ApiProperty({
    example: 'StrongPass123!',
    description: 'Account password',
  })
  @IsNotEmpty({ message: 'Password is required' })
  @IsString()
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`,
  })
  password!: string;
}
