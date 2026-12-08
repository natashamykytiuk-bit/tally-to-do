import type { User } from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { httpsCallable } from 'firebase/functions';

import { functions } from '@/lib/firebase';

/**
 * Accounts created before code verification shipped were never asked to verify,
 * so only accounts created after this moment are held at the code screen.
 */
export const VERIFY_REQUIRED_SINCE = Date.parse('2026-12-07T00:00:00Z');

export function needsEmailVerification(user: Pick<User, 'emailVerified' | 'metadata'> | null): boolean {
  if (!user || user.emailVerified) return false;
  const created = Date.parse(user.metadata.creationTime ?? '');
  return !(created < VERIFY_REQUIRED_SINCE); // unknown creation time → require it
}

export type CodeTimes = { expiresAt: number; resendAt: number };
type SendResult = Partial<CodeTimes> & { verified?: boolean };

export class CodeError extends Error {
  constructor(
    message: string,
    readonly kind: 'wrong' | 'expired' | 'locked' | 'wait' | 'other',
    readonly retryAt?: number,
    readonly expiresAt?: number,
  ) {
    super(message);
  }
}

function toCodeError(e: unknown): CodeError {
  if (e instanceof FirebaseError) {
    const d = ((e as FirebaseError & { details?: Record<string, number | boolean> }).details ?? {}) as {
      retryAt?: number;
      expiresAt?: number;
    };
    const msg = e.message.replace(/^Firebase: /, '').replace(/\s*\[\d+\]$/, '');
    switch (e.code) {
      case 'functions/invalid-argument':
        return new CodeError(msg, 'wrong');
      case 'functions/deadline-exceeded':
      case 'functions/not-found':
        return new CodeError(msg, 'expired');
      case 'functions/permission-denied':
        return new CodeError(msg, 'locked');
      case 'functions/resource-exhausted':
        return new CodeError(msg, 'wait', d.retryAt, d.expiresAt);
      case 'functions/unavailable':
      case 'functions/internal':
        return new CodeError('Something went wrong. Check your connection and try again.', 'other');
    }
    return new CodeError(msg, 'other');
  }
  return new CodeError(e instanceof Error ? e.message : String(e), 'other');
}

/** Send a code. onlyIfNone reuses a still-valid code (used when the screen reopens). */
export async function sendSignupCode(onlyIfNone = false): Promise<SendResult> {
  if (!functions) throw new CodeError('Firebase is not configured.', 'other');
  try {
    const r = await httpsCallable<{ onlyIfNone: boolean }, SendResult>(functions, 'sendSignupCode')({ onlyIfNone });
    return r.data;
  } catch (e) {
    throw toCodeError(e);
  }
}

export async function verifySignupCode(code: string): Promise<void> {
  if (!functions) throw new CodeError('Firebase is not configured.', 'other');
  try {
    await httpsCallable<{ code: string }, { verified: boolean }>(functions, 'verifySignupCode')({ code });
  } catch (e) {
    throw toCodeError(e);
  }
}
