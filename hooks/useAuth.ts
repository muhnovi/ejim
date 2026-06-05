/**
 * hooks/useAuth.ts (updated)
 * Hook untuk akses state auth di komponen React
 */

import { useState, useEffect } from 'react';
import { auth } from '../utils/auth';

export function useAuth() {
  const [isLoggedIn, setIsLoggedIn] = useState(auth.isLoggedIn);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Langsung baca state dari memori
    setIsLoggedIn(auth.isLoggedIn);
    setIsLoading(false);

    const unsubscribe = auth.subscribe((loggedIn) => {
      setIsLoggedIn(loggedIn);
    });
    return unsubscribe;
  }, []);

  return {
    isLoggedIn,
    isLoading,
    isAdmin: auth.isAdmin,
    isPetugas: auth.isPetugas,
    role: auth.role,
    userName: auth.userName,
    desaId: auth.desaId,
    namaDesa: auth.namaDesa,
    loginMethod: auth.loginMethod,
    logout: () => auth.logout(),
  };
}
