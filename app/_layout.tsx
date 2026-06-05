/**
 * app/_layout.tsx (updated)
 * Root layout dengan routing multi-akun:
 *   - Belum login → /index (halaman login)
 *   - Admin baru (belum ada desa) → /setup-desa (TANPA tabs)
 *   - Sudah setup → /(tabs)/dashboard
 *
 * FIX: Setup desa dipindahkan ke luar tabs agar navbar tidak muncul
 * dan user tidak bisa pindah ke halaman lain sebelum setup selesai.
 */

import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View, StyleSheet, LogBox } from 'react-native';
import { COLORS } from '../constants/Colors';
import { auth } from '../utils/auth';
import { useCustomFonts } from '../hooks/useFonts';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// ✅ Suppress Firebase warning
LogBox.ignoreLogs([
  'Firebase connection check failed',
  'Setting a timer',
]);

// Constants
const SETUP_DESA_PATH = '/setup-desa';
const KELOLA_PETUGAS_PATH = '/(tabs)/kelola-petugas';
const LOGIN_PATHS = ['/', '/index'];
const BYPASS_PATHS = ['/scanner', '/rekap-detail'];

export default function RootLayout() {
  const fontsLoaded = useCustomFonts();
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();

  // ✅ Initialize auth
  useEffect(() => {
    const initAuth = async () => {
      try {
        await auth.init();
      } catch (error) {
        console.error('Auth init error:', error);
      } finally {
        setIsLoading(false);
      }
    };
    
    initAuth();
    
    const unsubscribe = auth.subscribe((loggedIn) => {
      setIsLoggedIn(loggedIn);
    });
    
    return () => unsubscribe();
  }, []);

  // ✅ Handle routing
  useEffect(() => {
    if (isLoading || !fontsLoaded) {
      setIsReady(false);
      return;
    }

    setIsReady(true);
    
    const currentPath = pathname || '/';
    const isLoginScreen = LOGIN_PATHS.includes(currentPath);
    const isBypassScreen = BYPASS_PATHS.some(path => currentPath.startsWith(path));
    const isSetupDesaScreen = currentPath === SETUP_DESA_PATH;
    const isInTabsGroup = segments[0] === '(tabs)';

    // Jangan redirect untuk bypass screens
    if (isBypassScreen) {
      console.log('📍 [Routing] Bypass screen, no redirect');
      return;
    }

    // ✅ BELUM LOGIN
    if (!isLoggedIn) {
      if (!isLoginScreen) {
        console.log('🔒 [Routing] Not logged in, redirecting to login');
        router.replace('/');
      }
      return;
    }

    // ✅ SUDAH LOGIN
    console.log('📍 [Routing] User logged in:', {
      isAdmin: auth.isAdmin,
      hasDesa: !!auth.desaId,
      currentPath,
    });

    // Jika di halaman login, redirect sesuai role
    if (isLoginScreen) {
      if (auth.isAdmin && !auth.desaId) {
        // Admin belum setup desa
        console.log('🏗️ [Routing] Admin needs setup, redirecting to setup-desa');
        router.replace(SETUP_DESA_PATH);
      } else if (auth.isAdmin && auth.desaId) {
        // Admin sudah setup
        console.log('✅ [Routing] Admin has desa, redirecting to dashboard');
        router.replace('/(tabs)/dashboard');
      } else if (auth.isPetugas && auth.desaId) {
        // Petugas
        console.log('✅ [Routing] Petugas, redirecting to dashboard');
        router.replace('/(tabs)/dashboard');
      } else {
        // Fallback
        console.log('⚠️ [Routing] Unknown state, redirecting to dashboard');
        router.replace('/(tabs)/dashboard');
      }
      return;
    }

    // ✅ Guard: Setup desa hanya untuk admin yang BELUM punya desa
    if (isSetupDesaScreen) {
      if (auth.desaId) {
        // Sudah punya desa, redirect ke dashboard
        console.log('⚠️ [Routing] Already has desa, redirecting to dashboard');
        router.replace('/(tabs)/dashboard');
        return;
      }
      if (!auth.isAdmin) {
        // Bukan admin, redirect ke dashboard
        console.log('⚠️ [Routing] Not admin, redirecting to dashboard');
        router.replace('/(tabs)/dashboard');
        return;
      }
      // Admin yang belum punya desa, biarkan di setup-desa
      console.log('🏗️ [Routing] Admin in setup-desa, allowed');
      return;
    }

    // ✅ Guard: Jika admin belum setup desa dan bukan di setup-desa
    if (auth.isAdmin && !auth.desaId && !isSetupDesaScreen) {
      console.log('🏗️ [Routing] Admin without desa, redirecting to setup-desa');
      router.replace(SETUP_DESA_PATH);
      return;
    }

    // ✅ Guard: Kelola petugas hanya untuk admin
    if (currentPath === KELOLA_PETUGAS_PATH && !auth.isAdmin) {
      console.log('⚠️ [Routing] Not admin, redirecting to dashboard');
      router.replace('/(tabs)/dashboard');
      return;
    }

    // ✅ Guard: Jika petugas mencoba akses setup-desa
    if (isSetupDesaScreen && auth.isPetugas) {
      console.log('⚠️ [Routing] Petugas cannot access setup-desa');
      router.replace('/(tabs)/dashboard');
      return;
    }

    console.log('✅ [Routing] Path allowed:', currentPath);
  }, [isLoggedIn, pathname, segments, isLoading, fontsLoaded]);

  // ✅ Loading screen
  if (!fontsLoaded || isLoading || !isReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.white} />
        <View style={{ height: 20 }} />
        <ActivityIndicator size="small" color={COLORS.gray400} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.black },
          animation: 'fade',
        }}
      >
        {/* Halaman Login */}
        <Stack.Screen 
          name="index" 
          options={{ 
            headerShown: false,
            gestureEnabled: false,
          }} 
        />
        
        {/* Halaman Setup Desa (DI LUAR TABS) */}
        <Stack.Screen 
          name="setup-desa" 
          options={{ 
            headerShown: false,
            gestureEnabled: false, // ✅ Tidak bisa swipe back
            animation: 'fade',
          }} 
        />
        
        {/* Tab Navigator */}
        <Stack.Screen 
          name="(tabs)" 
          options={{ 
            headerShown: false,
            gestureEnabled: false,
          }} 
        />
        
        {/* Modal Screens */}
        <Stack.Screen
          name="scanner"
          options={{ 
            headerShown: true, 
            headerTitle: 'Scan QR', 
            presentation: 'modal',
            headerStyle: { backgroundColor: COLORS.black },
            headerTintColor: COLORS.white,
          }}
        />
        <Stack.Screen
          name="rekap-detail"
          options={{ 
            headerShown: true, 
            headerTitle: 'Detail Rekap',
            presentation: 'modal',
            headerStyle: { backgroundColor: COLORS.black },
            headerTintColor: COLORS.white,
          }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.black,
    gap: 8,
  },
});