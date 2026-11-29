import { User } from '@supabase/supabase-js';
import {
  isAAL2RequiredError,
  resolveMFAAccessState,
  resolvePasswordUpdateGateState,
} from './mfaEngine';
import { MFAState } from '../types';

export interface MFATestResult {
  name: string;
  success: boolean;
  error?: string;
}

const makeMFAState = (overrides: Partial<MFAState> = {}): MFAState => ({
  currentAAL: 'aal1',
  nextAAL: 'aal2',
  hasVerifiedFactors: false,
  hasUnverifiedFactors: false,
  isLoading: false,
  error: null,
  ...overrides,
});

const mockUser = {
  id: 'user-test-1',
  email: 'coach@example.com',
} as User;

export function runMFAEngineTestSuite(): {
  passed: number;
  failed: number;
  results: MFATestResult[];
} {
  const results: MFATestResult[] = [];

  const test = (name: string, fn: () => void) => {
    try {
      fn();
      results.push({ name, success: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ name, success: false, error: msg });
    }
  };

  const expectEqual = <T>(actual: T, expected: T, label?: string) => {
    if (actual !== expected) {
      throw new Error(
        `${label ? `${label}: ` : ''}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
      );
    }
  };

  // --- Password Update / Recovery Gate (AAL2) ---

  test('Blocks password update at AAL1 when verified MFA factor exists', () => {
    const state = resolvePasswordUpdateGateState(
      makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: true, isLoading: false })
    );
    expectEqual(state, 'MFA_CHALLENGE_REQUIRED');
  });

  test('Blocks password update when currentAAL is null and verified MFA factor exists', () => {
    const state = resolvePasswordUpdateGateState(
      makeMFAState({ currentAAL: null, hasVerifiedFactors: true, isLoading: false })
    );
    expectEqual(state, 'MFA_CHALLENGE_REQUIRED');
  });

  test('Allows password update when session is elevated to AAL2 with verified MFA', () => {
    const state = resolvePasswordUpdateGateState(
      makeMFAState({ currentAAL: 'aal2', hasVerifiedFactors: true, isLoading: false })
    );
    expectEqual(state, 'READY');
  });

  test('Allows password update at AAL1 when account has no verified MFA factors', () => {
    const state = resolvePasswordUpdateGateState(
      makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: false, isLoading: false })
    );
    expectEqual(state, 'READY');
  });

  test('Waits in LOADING while MFA status is loading and session is not yet AAL2', () => {
    const state = resolvePasswordUpdateGateState(
      makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: false, isLoading: true })
    );
    expectEqual(state, 'LOADING');
  });

  test('Allows password update immediately when already AAL2 even if background refresh is loading', () => {
    const state = resolvePasswordUpdateGateState(
      makeMFAState({ currentAAL: 'aal2', hasVerifiedFactors: true, isLoading: true })
    );
    expectEqual(state, 'READY');
  });

  // --- Supabase AAL2 Error Detection ---

  test('Detects official Supabase AAL2 password update error message', () => {
    expectEqual(
      isAAL2RequiredError('AAL2 session is required to update email or password when MFA is enabled.'),
      true
    );
  });

  test('Ignores unrelated password update errors', () => {
    expectEqual(
      isAAL2RequiredError('New password should be different from the old password.'),
      false
    );
    expectEqual(isAAL2RequiredError(null), false);
    expectEqual(isAAL2RequiredError(undefined), false);
  });

  // --- Role-Based MFA Access Authorization ---

  test('Requires LOGIN when no session user exists', () => {
    expectEqual(resolveMFAAccessState(null, makeMFAState(), 'owner'), 'LOGIN');
  });

  test('Requires MFA challenge for owner at AAL1 with verified factor', () => {
    const state = resolveMFAAccessState(
      mockUser,
      makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: true }),
      'owner'
    );
    expectEqual(state, 'CHALLENGE_REQUIRED');
  });

  test('Allows owner when session is AAL2 with verified factor', () => {
    const state = resolveMFAAccessState(
      mockUser,
      makeMFAState({ currentAAL: 'aal2', hasVerifiedFactors: true }),
      'owner'
    );
    expectEqual(state, 'ALLOWED');
  });

  test('Requires MFA setup for owner and admin without verified factors', () => {
    expectEqual(
      resolveMFAAccessState(
        mockUser,
        makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: false }),
        'owner'
      ),
      'SETUP_REQUIRED'
    );
    expectEqual(
      resolveMFAAccessState(
        mockUser,
        makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: false }),
        'admin'
      ),
      'SETUP_REQUIRED'
    );
  });

  test('Allows athlete without MFA but enforces challenge when athlete enrolled MFA', () => {
    expectEqual(
      resolveMFAAccessState(
        mockUser,
        makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: false }),
        'athlete'
      ),
      'ALLOWED'
    );
    expectEqual(
      resolveMFAAccessState(
        mockUser,
        makeMFAState({ currentAAL: 'aal1', hasVerifiedFactors: true }),
        'athlete'
      ),
      'CHALLENGE_REQUIRED'
    );
    expectEqual(
      resolveMFAAccessState(
        mockUser,
        makeMFAState({ currentAAL: 'aal2', hasVerifiedFactors: true }),
        'athlete'
      ),
      'ALLOWED'
    );
  });

  const passed = results.filter((r) => r.success).length;
  const failed = results.length - passed;
  return { passed, failed, results };
}
