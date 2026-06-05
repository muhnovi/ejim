/**
 * auth-service.ts
 * Mengelola autentikasi multi-akun: Admin Google & Petugas ID/Password
 * Data disimpan di Firestore koleksi `desa/{desaId}/petugas`
 *
 * FIX: Tambahkan Anonymous Auth saat login petugas untuk mendapatkan
 * Firebase token yang valid, sehingga tidak muncul warning 
 * "Firebase connection check failed"
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  deleteDoc,
  addDoc,
} from 'firebase/firestore';
import { signInAnonymously, signOut } from 'firebase/auth';
import { db, firebaseAuth } from './firebase';

// ==========================================
// TYPES
// ==========================================

export type PetugasRole = 'admin' | 'petugas';
export type PetugasStatus = 'active' | 'inactive' | 'pending';

export interface PetugasAccount {
  id: string;           // doc ID Firestore
  desaId: string;
  idPetugas: string;    // ID unik yang dibuat admin, dipakai untuk login
  nama: string;
  role: PetugasRole;
  status: PetugasStatus;
  passwordHash: string; // hash sederhana dari password
  createdAt: any;
  updatedAt: any;
  createdBy?: string;   // UID Google admin yang membuat
  lastLoginAt?: any;
}

export interface DesaConfig {
  id: string;
  nama: string;
  adminUid: string;     // Firebase UID Google admin
  adminEmail: string;
  adminNama: string;
  nominalIuran?: number;
  createdAt: any;
  updatedAt: any;
}

// ==========================================
// SIMPLE HASH (deterministik, tanpa crypto native)
// ==========================================

/**
 * Hash password sederhana (XOR + base64-like encoding).
 * Untuk keamanan produksi, gunakan bcrypt atau Firebase Functions.
 */
export function hashPassword(password: string): string {
  const salt = 'ejimpitan_salt_2025';
  const combined = salt + password + salt;
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  // Tambahkan checksum berbasis karakter
  let checksum = '';
  for (let i = 0; i < combined.length; i++) {
    checksum += combined.charCodeAt(i).toString(16);
  }
  return Math.abs(hash).toString(36) + '_' + checksum.slice(0, 16);
}

export function verifyPassword(password: string, hash: string): boolean {
  return hashPassword(password) === hash;
}

// ==========================================
// DESA CONFIG SERVICE
// ==========================================

export const desaConfigService = {
  /**
   * Simpan/update konfigurasi desa (dipanggil saat admin setup desa)
   */
  async saveDesaConfig(config: Omit<DesaConfig, 'createdAt' | 'updatedAt'>): Promise<void> {
    const ref = doc(db, 'desa', config.id);
    const existing = await getDoc(ref);
    await setDoc(
      ref,
      {
        ...config,
        updatedAt: serverTimestamp(),
        ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
      },
      { merge: true },
    );
  },

  /**
   * Ambil konfigurasi desa berdasarkan ID
   */
  async getDesaConfig(desaId: string): Promise<DesaConfig | null> {
    const ref = doc(db, 'desa', desaId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() } as DesaConfig;
  },

  /**
   * Cari desa berdasarkan adminUid (untuk cek apakah admin sudah punya desa)
   */
  async getDesaByAdminUid(adminUid: string): Promise<DesaConfig | null> {
    const q = query(collection(db, 'desa'), where('adminUid', '==', adminUid));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const docSnap = snap.docs[0];
    return { id: docSnap.id, ...docSnap.data() } as DesaConfig;
  },
};

// ==========================================
// PETUGAS ACCOUNT SERVICE
// ==========================================

export const petugasService = {
  /**
   * Buat akun petugas baru
   */
  async createPetugas(
    desaId: string,
    data: {
      idPetugas: string;
      nama: string;
      password: string;
      role?: PetugasRole;
    },
    createdByUid?: string,
  ): Promise<PetugasAccount> {
    // Cek apakah ID sudah dipakai
    const existing = await this.getPetugasByIdLogin(desaId, data.idPetugas);
    if (existing) {
      throw new Error(`ID Petugas "${data.idPetugas}" sudah digunakan. Pilih ID lain.`);
    }

    const petugasRef = collection(db, 'desa', desaId, 'petugas');
    const newData = {
      desaId,
      idPetugas: data.idPetugas.trim(),
      nama: data.nama.trim(),
      role: data.role || 'petugas',
      status: 'active' as PetugasStatus,
      passwordHash: hashPassword(data.password),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...(createdByUid ? { createdBy: createdByUid } : {}),
    };

    const docRef = await addDoc(petugasRef, newData);
    return { id: docRef.id, ...newData } as PetugasAccount;
  },

  /**
   * Login petugas dengan ID + password.
   * 
   * ✅ FIX: Tambahkan Anonymous Auth untuk mendapatkan Firebase token
   * sehingga tidak muncul warning "Firebase connection check failed"
   */
  async loginPetugas(
    desaId: string,
    idPetugas: string,
    password: string,
  ): Promise<{ petugas: PetugasAccount; desa: DesaConfig } | null> {
    console.log('🔑 [Login Petugas] Starting login process...');
    console.log('   Desa ID:', desaId);
    console.log('   Petugas ID:', idPetugas);

    // 1. Cari petugas berdasarkan idPetugas
    const petugas = await this.getPetugasByIdLogin(desaId, idPetugas);
    if (!petugas) {
      console.log('❌ [Login Petugas] Petugas tidak ditemukan');
      return null;
    }
    console.log('✅ [Login Petugas] Petugas ditemukan:', petugas.nama);

    // 2. Verifikasi password
    if (!verifyPassword(password, petugas.passwordHash)) {
      console.log('❌ [Login Petugas] Password salah');
      return null;
    }
    console.log('✅ [Login Petugas] Password valid');

    // 3. Cek status akun
    if (petugas.status !== 'active') {
      console.log('❌ [Login Petugas] Status tidak aktif:', petugas.status);
      throw new Error(
        petugas.status === 'inactive'
          ? 'Akun Anda dinonaktifkan. Hubungi admin desa.'
          : 'Akun Anda belum diaktifkan.',
      );
    }
    console.log('✅ [Login Petugas] Status aktif');

    // ✅ 4. Login Anonymous untuk mendapatkan Firebase token
    try {
      // Sign out existing user jika ada (admin atau anonymous sebelumnya)
      if (firebaseAuth.currentUser) {
        console.log('🔄 [Login Petugas] Signing out previous user:', 
          firebaseAuth.currentUser.isAnonymous ? 'anonymous' : 'google');
        await signOut(firebaseAuth);
        // Delay sebentar setelah sign out
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      
      // Sign in anonymously
      console.log('🟢 [Login Petugas] Signing in anonymously...');
      const userCredential = await signInAnonymously(firebaseAuth);
      console.log('✅ [Login Petugas] Anonymous auth berhasil');
      console.log('   Anonymous UID:', userCredential.user.uid);
    } catch (authError: any) {
      // Handle specific errors
      if (authError.code === 'auth/admin-restricted-operation') {
        console.warn('⚠️ [Login Petugas] Anonymous auth belum di-enable di Firebase Console');
        console.warn('   Buka: Authentication > Sign-in method > Anonymous > Enable');
      } else if (authError.code === 'auth/too-many-requests') {
        console.warn('⚠️ [Login Petugas] Terlalu banyak request, menggunakan existing auth');
      } else {
        console.warn('⚠️ [Login Petugas] Anonymous auth warning:', authError.code, authError.message);
      }
      // Tetap lanjutkan meskipun anonymous auth gagal
      // karena data petugas masih bisa dibaca (security rules: allow read: if true)
    }

    // 5. Ambil data desa
    console.log('🔍 [Login Petugas] Mengambil data desa...');
    const desa = await desaConfigService.getDesaConfig(desaId);
    if (!desa) {
      console.log('❌ [Login Petugas] Data desa tidak ditemukan');
      throw new Error('Data desa tidak ditemukan.');
    }
    console.log('✅ [Login Petugas] Data desa ditemukan:', desa.nama);

    console.log('🎉 [Login Petugas] Login SUKSES!');
    return { petugas, desa };
  },

  /**
   * Ambil petugas berdasarkan idPetugas (string login ID)
   */
  async getPetugasByIdLogin(
    desaId: string,
    idPetugas: string,
  ): Promise<PetugasAccount | null> {
    const trimmedId = idPetugas.trim();
    console.log('🔍 [getPetugasByIdLogin] Mencari:', { desaId, idPetugas: trimmedId });
    
    const q = query(
      collection(db, 'desa', desaId, 'petugas'),
      where('idPetugas', '==', trimmedId),
    );
    
    const snap = await getDocs(q);
    
    if (snap.empty) {
      console.log('❌ [getPetugasByIdLogin] Tidak ditemukan');
      return null;
    }
    
    const d = snap.docs[0];
    const data = d.data();
    console.log('✅ [getPetugasByIdLogin] Ditemukan:', {
      id: d.id,
      nama: data.nama,
      idPetugas: data.idPetugas,
      role: data.role,
      status: data.status
    });
    
    return { id: d.id, ...data } as PetugasAccount;
  },

  /**
   * Ambil semua petugas dalam suatu desa
   */
  async getAllPetugas(desaId: string): Promise<PetugasAccount[]> {
    console.log('🔍 [getAllPetugas] Mengambil data petugas untuk desa:', desaId);
    const snap = await getDocs(collection(db, 'desa', desaId, 'petugas'));
    console.log('📊 [getAllPetugas] Total petugas:', snap.size);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as PetugasAccount));
  },

  /**
   * Update lastLoginAt petugas — HANYA dipanggil oleh admin
   * yang sudah login via Firebase Auth.
   */
  async updateLastLogin(desaId: string, petugasDocId: string): Promise<void> {
    await updateDoc(doc(db, 'desa', desaId, 'petugas', petugasDocId), {
      lastLoginAt: serverTimestamp(),
    });
  },

  /**
   * Update status petugas (active / inactive)
   */
  async updatePetugasStatus(
    desaId: string,
    petugasDocId: string,
    status: PetugasStatus,
  ): Promise<void> {
    await updateDoc(doc(db, 'desa', desaId, 'petugas', petugasDocId), {
      status,
      updatedAt: serverTimestamp(),
    });
  },

  /**
   * Update password petugas
   */
  async updatePetugasPassword(
    desaId: string,
    petugasDocId: string,
    newPassword: string,
  ): Promise<void> {
    await updateDoc(doc(db, 'desa', desaId, 'petugas', petugasDocId), {
      passwordHash: hashPassword(newPassword),
      updatedAt: serverTimestamp(),
    });
  },

  /**
   * Hapus akun petugas
   */
  async deletePetugas(desaId: string, petugasDocId: string): Promise<void> {
    await deleteDoc(doc(db, 'desa', desaId, 'petugas', petugasDocId));
  },

  /**
   * Update data petugas (nama, role, dll)
   */
  async updatePetugas(
    desaId: string,
    petugasDocId: string,
    data: Partial<Pick<PetugasAccount, 'nama' | 'role' | 'status'>>,
  ): Promise<void> {
    await updateDoc(doc(db, 'desa', desaId, 'petugas', petugasDocId), {
      ...data,
      updatedAt: serverTimestamp(),
    });
  },

  /**
   * ✅ Helper: Memastikan user sudah anonymous auth
   * Berguna untuk restore session saat app restart
   */
  async ensureAnonymousAuth(): Promise<void> {
    try {
      // Cek apakah sudah ada user
      if (firebaseAuth.currentUser) {
        // Jika user saat ini bukan anonymous, sign out dulu
        if (!firebaseAuth.currentUser.isAnonymous) {
          console.log('🔄 [ensureAnonymousAuth] Signing out non-anonymous user...');
          await signOut(firebaseAuth);
          await new Promise(resolve => setTimeout(resolve, 500));
        } else {
          console.log('✅ [ensureAnonymousAuth] Already anonymous user');
          return;
        }
      }
      
      // Sign in anonymously
      console.log('🟢 [ensureAnonymousAuth] Signing in anonymously...');
      const userCredential = await signInAnonymously(firebaseAuth);
      console.log('✅ [ensureAnonymousAuth] Anonymous auth success, UID:', userCredential.user.uid);
      
    } catch (error: any) {
      if (error.code === 'auth/admin-restricted-operation') {
        console.warn('⚠️ [ensureAnonymousAuth] Anonymous auth not enabled in Firebase Console');
        console.warn('   Please enable: Authentication > Sign-in method > Anonymous');
      } else if (error.code === 'auth/too-many-requests') {
        console.warn('⚠️ [ensureAnonymousAuth] Too many requests, skipping');
      } else {
        console.warn('⚠️ [ensureAnonymousAuth] Warning:', error.code, error.message);
      }
      // Jangan throw error, biarkan app tetap berjalan
    }
  },
};