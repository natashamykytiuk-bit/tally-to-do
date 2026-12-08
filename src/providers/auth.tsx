import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { auth } from '@/lib/firebase';
import { needsEmailVerification } from '@/lib/verification';

type AuthState = {
  user: User | null;
  loading: boolean;
  /** Signed in, but must enter the emailed code before using the app. */
  needsVerification: boolean;
  /** Re-read the user from Firebase (after the server marks the email verified). */
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  needsVerification: false,
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!auth);
  // user.reload() mutates the same object, so bump this to re-render consumers.
  const [, setVersion] = useState(0);
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);
  const refresh = useCallback(async () => {
    const u = auth?.currentUser;
    if (!u) return;
    await u.reload();
    await u.getIdToken(true); // so Firestore sees email_verified: true
    setUser(auth!.currentUser);
    setVersion((v) => v + 1);
  }, []);
  const value: AuthState = { user, loading, needsVerification: needsEmailVerification(user), refresh };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
