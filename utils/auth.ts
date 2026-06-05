/**
 * auth.ts (updated)
 * FIX CRITICAL: Pastikan tidak ada data tersisa dari session sebelumnya
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { signOut, signInAnonymously, type User } from 'firebase/auth';
import { LogBox } from 'react-native';
import { firebaseAuth } from '../services/firebase';
import { petugasService, type PetugasAccount, type DesaConfig } from '../services/auth-service';

LogBox.ignoreLogs([
  'Firebase connection check failed',
  'Setting a timer',
]);

// ==========================================
// STATE IN-MEMORY
// ==========================================

let _isLoggedIn = false;
let _userName = '';
let _desaId = '';
let _namaDesa = '';
let _loginMethod: 'google' | 'petugas' | '' = '';
let _role: 'admin' | 'petugas' | '' = '';
let _petugasId = '';
let _petugasDocId = '';

type AuthListener = (isLoggedIn: boolean) => void;
const listeners: AuthListener[] = [];

const KEYS = {
  user: 'jimpitanUser',
  email: 'jimpitanUserEmail',
  uid: 'jimpitanUserUid',
  loginProvider: 'jimpitanLoginProvider',
  loginMethod: 'jimpitanLoginMethod',
  loginTime: 'jimpitanLoginTime',
  desaId: 'jimpitanDesaId',
  namaDesa: 'jimpitanNamaDesa',
  alamatDesa: 'jimpitanAlamatDesa',
  role: 'jimpitanRole',
  petugasId: 'jimpitanPetugasId',
  petugasDocId: 'jimpitanPetugasDocId',
};

export const auth = {
  get isLoggedIn() { return _isLoggedIn; },
  get userName() { return _userName; },
  get desaId() { return _desaId; },
  get namaDesa() { return _namaDesa; },
  get loginMethod() { return _loginMethod; },
  get role() { return _role; },
  get petugasId() { return _petugasId; },
  get petugasDocId() { return _petugasDocId; },
  get isAdmin() { return _role === 'admin'; },
  get isPetugas() { return _role === 'petugas'; },

  subscribe(listener: AuthListener) {
    listeners.push(listener);
    return () => {
      const index = listeners.indexOf(listener);
      if (index > -1) listeners.splice(index, 1);
    };
  },

  notify() {
    listeners.forEach((l) => l(_isLoggedIn));
  },

  async init() {
    try {
      const [
        user, method, desaId, namaDesa, role, petugasId, petugasDocId,
      ] = await AsyncStorage.multiGet([
        KEYS.user, KEYS.loginMethod, KEYS.desaId,
        KEYS.namaDesa, KEYS.role, KEYS.petugasId, KEYS.petugasDocId,
      ]).then((pairs) => pairs.map(([, v]) => v || ''));

      _isLoggedIn = !!user;
      _userName = user;
      _loginMethod = method as 'google' | 'petugas' | '';
      _desaId = desaId;
      _namaDesa = namaDesa;
      _role = role as 'admin' | 'petugas' | '';
      _petugasId = petugasId;
      _petugasDocId = petugasDocId;

      if (_isLoggedIn && _loginMethod === 'petugas') {
        setTimeout(async () => {
          try {
            if (!firebaseAuth.currentUser || !firebaseAuth.currentUser.isAnonymous) {
              await signInAnonymously(firebaseAuth);
              console.log('✅ [Init] Anonymous auth restored');
            }
          } catch (error: any) {
            console.warn('⚠️ [Init] Failed to restore anonymous auth:', error.message);
          }
        }, 1000);
      }

      this.notify();
    } catch (error) {
      console.error('Auth init error:', error);
    }
  },

  // ✅ Login dengan Google - PASTIKAN data benar
  async loginWithGoogleUser(
    user: User,
    desaConfig?: DesaConfig | null,
  ) {
    console.log('🔐 [Auth] loginWithGoogleUser called:', {
      uid: user.uid,
      email: user.email,
      hasDesa: !!desaConfig,
      desaId: desaConfig?.id,
      desaNama: desaConfig?.nama,
    });

    const displayName = user.displayName || user.email || 'Admin Desa';
    
    // ✅ SIMPAN DATA YANG BENAR ke AsyncStorage
    await AsyncStorage.multiSet([
      [KEYS.user, displayName],
      [KEYS.email, user.email || ''],
      [KEYS.uid, user.uid], // UID Google yang BENAR
      [KEYS.loginProvider, 'google'],
      [KEYS.loginMethod, 'google'],
      [KEYS.loginTime, new Date().toISOString()],
      [KEYS.desaId, desaConfig?.id || ''], // DESA ID YANG BENAR
      [KEYS.namaDesa, desaConfig?.nama || ''], // NAMA DESA YANG BENAR
      [KEYS.role, 'admin'],
      [KEYS.petugasId, ''],
      [KEYS.petugasDocId, ''],
    ]);

    // ✅ UPDATE STATE dengan data yang BENAR
    _isLoggedIn = true;
    _userName = displayName;
    _loginMethod = 'google';
    _desaId = desaConfig?.id || '';
    _namaDesa = desaConfig?.nama || '';
    _role = 'admin';
    _petugasId = '';
    _petugasDocId = '';

    this.notify();

    // ✅ REDIRECT sesuai kondisi
    if (!desaConfig) {
      console.log('🆕 No desa, redirecting to setup');
      router.replace('/setup-desa');
    } else {
      console.log('✅ Has desa, redirecting to dashboard');
      router.replace('/(tabs)/dashboard');
    }
  },

  async loginWithPetugas(
    petugas: PetugasAccount,
    desa: DesaConfig,
  ) {
    const displayName = petugas.nama;
    const anonymousUid = firebaseAuth.currentUser?.isAnonymous 
      ? firebaseAuth.currentUser.uid 
      : '';
    
    await AsyncStorage.multiSet([
      [KEYS.user, displayName],
      [KEYS.email, ''],
      [KEYS.uid, anonymousUid],
      [KEYS.loginProvider, 'petugas'],
      [KEYS.loginMethod, 'petugas'],
      [KEYS.loginTime, new Date().toISOString()],
      [KEYS.desaId, desa.id],
      [KEYS.namaDesa, desa.nama],
      [KEYS.role, petugas.role],
      [KEYS.petugasId, petugas.idPetugas],
      [KEYS.petugasDocId, petugas.id],
    ]);

    _isLoggedIn = true;
    _userName = displayName;
    _loginMethod = 'petugas';
    _desaId = desa.id;
    _namaDesa = desa.nama;
    _role = petugas.role;
    _petugasId = petugas.idPetugas;
    _petugasDocId = petugas.id;

    this.notify();
    router.replace('/(tabs)/dashboard');
  },

  async logout() {
    console.log('🚪 [Auth] Logging out...');
    
    try {
      await signOut(firebaseAuth).catch(() => {});
      console.log('✅ Firebase signed out');
    } catch (error) {
      console.warn('⚠️ Firebase sign out error:', error);
    }
    
    try {
      const { GoogleSignin } = require('@react-native-google-signin/google-signin');
      await GoogleSignin.signOut();
      await GoogleSignin.revokeAccess();
      await GoogleSignin.clearCachedAccessToken('');
      console.log('✅ Google session cleared');
    } catch (googleError) {
      console.warn('⚠️ Google sign out warning:', googleError);
    }

    // ✅ Clear SEMUA data
    await AsyncStorage.multiRemove(Object.values(KEYS));

    // ✅ Reset state ke default
    _isLoggedIn = false;
    _userName = '';
    _loginMethod = '';
    _desaId = '';
    _namaDesa = '';
    _role = '';
    _petugasId = '';
    _petugasDocId = '';

    this.notify();
    router.replace('/');
  },
};