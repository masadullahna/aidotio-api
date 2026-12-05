/**
 * Reserved usernames that cannot be registered by users.
 * - Single characters: `.`, `_`, `-`, `0-9`, `a-z`, `A-Z` (All 1-character usernames reserved).
 * - System and infrastructure keywords.
 */

const singleChars: string[] = [
  '.',
  '_',
  '-',
  ...'0123456789'.split(''),
  ...'abcdefghijklmnopqrstuvwxyz'.split(''),
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
];

/** Lowercased usernames that cannot be registered, including every single-character name. */
export const RESERVED_USERNAMES = new Set([
  ...singleChars,

  // System & Infrastructure
  'admin',
  'administrator',
  'root',
  'system',
  'sysadmin',
  'superuser',
  'operator',

  // API & Application routes
  'api',
  'auth',
  'login',
  'signup',
  'sign-in',
  'sign-up',
  'logout',
  'sign-out',
  'health',
  'status',
  'metrics',
  'chat',
  'rag',
  'query',
  'index',
  'documents',
  'files',
  'upload',

  // Support & Company
  'support',
  'help',
  'security',
  'billing',
  'contact',
  'info',
  'aidotio',

  // Null & reserved JS/DB words
  'null',
  'undefined',
  'true',
  'false',
  'bot',
  'anonymous',
  'guest',
]);
