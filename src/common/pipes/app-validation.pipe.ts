import { ValidationPipe } from '@nestjs/common';

/** The global request validation pipe, shared by main.ts and the tests so both validate identically. */
export function createAppValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
  });
}
