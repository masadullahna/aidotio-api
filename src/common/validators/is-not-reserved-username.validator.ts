import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments,
} from 'class-validator';
import { RESERVED_USERNAMES } from '../constants/reserved-usernames.constant.js';

/** Rejects single-character usernames and reserved words in any letter case. */
export function IsNotReservedUsername(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isNotReservedUsername',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        /** Passes only strings longer than one character that are not in the reserved set (case-insensitive). */
        validate(value: unknown) {
          if (typeof value !== 'string') return false;

          if (value.length <= 1) return false;

          const normalized = value.toLowerCase().trim();
          return !RESERVED_USERNAMES.has(normalized);
        },
        /** Explains whether the username was too short or reserved. */
        defaultMessage(args: ValidationArguments) {
          if (typeof args.value === 'string' && args.value.length <= 1) {
            return 'Single-character usernames are reserved and cannot be registered';
          }
          return `The username '${args.value}' is reserved and cannot be registered`;
        },
      },
    });
  };
}
