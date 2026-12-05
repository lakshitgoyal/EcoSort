import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/react';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { GetTokenFn } from '../lib/api';
import type { AuthUser } from '../types';

export interface EcoAuthContextValue {
  clerkEnabled: boolean;
  isLoaded: boolean;
  isSignedIn: boolean;
  user: AuthUser | null;
  getToken: GetTokenFn;
  signOut: () => Promise<void>;
}

const defaultAuthContext: EcoAuthContextValue = {
  clerkEnabled: false,
  isLoaded: true,
  isSignedIn: false,
  user: null,
  getToken: async () => null,
  signOut: async () => {},
};

const EcoAuthContext = createContext<EcoAuthContextValue>(defaultAuthContext);

export function useEcoAuth(): EcoAuthContextValue {
  return useContext(EcoAuthContext);
}

function ClerkStateBridge({ children }: { children: ReactNode }) {
  const { isLoaded: userLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const { signOut } = useClerk();

  const value = useMemo<EcoAuthContextValue>(() => {
    const mappedUser: AuthUser | null =
      isSignedIn && user
        ? {
            id: user.id,
            email: user.primaryEmailAddress?.emailAddress || '',
            fullName:
              user.fullName ||
              user.firstName ||
              user.username ||
              user.primaryEmailAddress?.emailAddress?.split('@')[0] ||
              '',
          }
        : null;

    return {
      clerkEnabled: true,
      isLoaded: userLoaded,
      isSignedIn: Boolean(isSignedIn && user),
      user: mappedUser,
      getToken: async () => {
        try {
          return await getToken();
        } catch {
          return null;
        }
      },
      signOut: async () => {
        await signOut();
      },
    };
  }, [userLoaded, isSignedIn, user, getToken, signOut]);

  return <EcoAuthContext.Provider value={value}>{children}</EcoAuthContext.Provider>;
}

export function EcoAuthProvider({
  publishableKey,
  children,
}: {
  publishableKey: string;
  children: ReactNode;
}) {
  if (!publishableKey) {
    return (
      <EcoAuthContext.Provider value={defaultAuthContext}>
        {children}
      </EcoAuthContext.Provider>
    );
  }

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      appearance={{
        variables: {
          colorPrimary: '#1E8E5A',
          borderRadius: '0.875rem',
        },
      }}
    >
      <ClerkStateBridge>{children}</ClerkStateBridge>
    </ClerkProvider>
  );
}
