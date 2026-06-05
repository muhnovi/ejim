/**
 * app/index.tsx (updated)
 * Halaman login dengan 2 metode:
 *   1. Google Sign-In  → admin
 *   2. ID Desa + Password → petugas
 *
 * FIX: Keyboard tidak menutupi inputan
 * - Gunakan KeyboardAvoidingView dengan behavior='padding'
 * - Tambahkan keyboardVerticalOffset
 * - ScrollView dengan automaticallyAdjustKeyboardInsets
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { COLORS } from '../constants/Colors';
import { db, firebaseAuth } from '../services/firebase';
import { auth } from '../utils/auth';
import { petugasService, desaConfigService } from '../services/auth-service';

const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const ABOUT_URL = 'https://ejim.about.muhfi.my.id';

GoogleSignin.configure({
  webClientId: googleWebClientId,
  offlineAccess: true,
});

type Tab = 'google' | 'petugas';

export default function LoginScreen() {
  const [activeTab, setActiveTab] = useState<Tab>('google');

  // Google
  const [googleLoading, setGoogleLoading] = useState(false);

  // Petugas
  const [desaId, setDesaId] = useState('');
  const [idPetugas, setIdPetugas] = useState('');
  const [password, setPassword] = useState('');
  const [petugasLoading, setPetugasLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // ---- Google Login ----
  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const userInfo = await GoogleSignin.signIn();
      const idToken = userInfo.data?.idToken;
      if (!idToken) throw new Error('Token Google kosong');

      const credential = GoogleAuthProvider.credential(idToken);
      const result = await signInWithCredential(firebaseAuth, credential);
      const user = result.user;

      await setDoc(
        doc(db, 'users', user.uid),
        {
          uid: user.uid,
          nama: user.displayName || user.email || 'Admin Desa',
          email: user.email || '',
          photoURL: user.photoURL || '',
          provider: 'google',
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      const desaConfig = await desaConfigService.getDesaByAdminUid(user.uid);
      await auth.loginWithGoogleUser(user, desaConfig);
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        // User cancel
      } else if (error.code === statusCodes.IN_PROGRESS) {
        Alert.alert('Login sedang berjalan');
      } else {
        console.error('Google login error:', error);
        Alert.alert('Login Google Gagal', error.message || 'Terjadi kesalahan');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  // ---- Petugas Login ----
  const handlePetugasLogin = async () => {
    Keyboard.dismiss();
    const trimDesaId = desaId.trim();
    const trimId = idPetugas.trim();
    const trimPass = password.trim();

    if (!trimDesaId || !trimId || !trimPass) {
      Alert.alert('Form Tidak Lengkap', 'Isi ID Desa, ID Petugas, dan Password.');
      return;
    }

    setPetugasLoading(true);
    try {
      const result = await petugasService.loginPetugas(trimDesaId, trimId, trimPass);
      if (!result) {
        Alert.alert('Login Gagal', 'ID Petugas atau Password salah.');
        return;
      }
      await auth.loginWithPetugas(result.petugas, result.desa);
    } catch (error: any) {
      Alert.alert('Login Gagal', error.message || 'Terjadi kesalahan');
    } finally {
      setPetugasLoading(false);
    }
  };

  const handleAbout = () => {
    Linking.openURL(ABOUT_URL).catch((err) => {
      console.error('Failed to open URL:', err);
      Alert.alert('Error', 'Tidak dapat membuka link.');
    });
  };

  return (
    // ✅ FIX: behavior='padding' + keyboardVerticalOffset
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        // ✅ FIX: Otomatis scroll ke input aktif
        automaticallyAdjustKeyboardInsets={true}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ── LOGO ── */}
        <View style={styles.logoContainer}>
          <Text style={styles.logoTitle}>E-JIMPITAN</Text>
          <Text style={styles.logoSubtitle}>
            Pencatatan Iuran Keamanan Desa • Scan QR Code
          </Text>
        </View>

        {/* ── TAB SELECTOR ── */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'google' && styles.tabActive]}
            onPress={() => {
              setActiveTab('google');
              Keyboard.dismiss();
            }}
          >
            <Text style={[styles.tabText, activeTab === 'google' && styles.tabTextActive]}>
              ADMIN / GOOGLE
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'petugas' && styles.tabActive]}
            onPress={() => setActiveTab('petugas')}
          >
            <Text style={[styles.tabText, activeTab === 'petugas' && styles.tabTextActive]}>
              PETUGAS
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── PANEL GOOGLE ── */}
        {activeTab === 'google' && (
          <View style={styles.formContainer}>
            <Text style={styles.formTitle}>LOGIN ADMIN DESA</Text>
            <Text style={styles.formDesc}>
              Akun Google digunakan oleh admin desa. Setelah login, admin dapat
              mengatur data desa dan membuat akun petugas.
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, googleLoading && styles.disabled]}
              onPress={handleGoogleLogin}
              disabled={googleLoading}
            >
              {googleLoading ? (
                <ActivityIndicator color={COLORS.black} />
              ) : (
                <Text style={styles.primaryBtnText}>MASUK DENGAN GOOGLE</Text>
              )}
            </TouchableOpacity>
            
            {/* About Button */}
            <TouchableOpacity 
              style={styles.aboutBtn}
              onPress={handleAbout}
              activeOpacity={0.7}
            >
              <View style={styles.aboutContent}>
                <Text style={styles.aboutText}>About App</Text>
                <Text style={styles.aboutArrow}>→</Text>
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* ── PANEL PETUGAS ── */}
        {activeTab === 'petugas' && (
          <View style={styles.formContainer}>
            <Text style={styles.formTitle}>LOGIN PETUGAS</Text>
            <Text style={styles.formDesc}>
              Masukkan ID Desa, ID Petugas, dan Password yang diberikan oleh admin
              desa.
            </Text>

            {/* ID Desa */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ID DESA</Text>
              <TextInput
                style={styles.input}
                value={desaId}
                onChangeText={setDesaId}
                placeholder="Contoh: desa-sukamaju"
                placeholderTextColor={COLORS.gray400}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                editable={!petugasLoading}
              />
            </View>

            {/* ID Petugas */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ID PETUGAS</Text>
              <TextInput
                style={styles.input}
                value={idPetugas}
                onChangeText={setIdPetugas}
                placeholder="Masukkan ID petugas"
                placeholderTextColor={COLORS.gray400}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                editable={!petugasLoading}
              />
            </View>

            {/* Password */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PASSWORD</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  style={[styles.input, styles.passwordInput]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Masukkan password"
                  placeholderTextColor={COLORS.gray400}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handlePetugasLogin}
                  editable={!petugasLoading}
                />
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowPassword((v) => !v)}
                >
                  <Text style={styles.eyeText}>{showPassword ? 'HIDE' : 'SHOW'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, petugasLoading && styles.disabled]}
              onPress={handlePetugasLogin}
              disabled={petugasLoading}
            >
              {petugasLoading ? (
                <ActivityIndicator color={COLORS.black} />
              ) : (
                <Text style={styles.primaryBtnText}>MASUK</Text>
              )}
            </TouchableOpacity>

            <Text style={styles.hint}>
              Hubungi admin desa untuk mendapatkan ID dan Password
            </Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.black },
  scrollView: { flex: 1, backgroundColor: COLORS.black },
  container: { 
    flexGrow: 1, 
    justifyContent: 'center', 
    padding: 20, 
    gap: 20,
    paddingBottom: 40, // ✅ Extra padding bawah
  },

  // Logo
  logoContainer: { alignItems: 'center', marginBottom: 8 },
  logoTitle: {
    fontSize: 42,
    fontFamily: 'DepartureMono-Regular',
    color: COLORS.white,
    letterSpacing: 5,
  },
  logoSubtitle: {
    fontSize: 12,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray300,
    marginTop: 8,
    textAlign: 'center',
  },

  // Tabs
  tabRow: {
    flexDirection: 'row',
    borderWidth: 2,
    borderColor: COLORS.white,
    borderRadius: 8,
    overflow: 'hidden',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  tabActive: { backgroundColor: COLORS.white },
  tabText: {
    fontSize: 11,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.gray300,
    letterSpacing: 1,
  },
  tabTextActive: { color: COLORS.black },

  // Form
  formContainer: {
    backgroundColor: COLORS.gray500,
    padding: 24,
    borderWidth: 2,
    borderColor: COLORS.white,
    borderRadius: 12,
    gap: 12,
  },
  formTitle: {
    fontSize: 16,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    textAlign: 'center',
    letterSpacing: 2,
  },
  formDesc: {
    color: COLORS.gray300,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    fontFamily: 'SpaceGrotesk-Regular',
  },

  // Input
  inputGroup: { gap: 4 },
  inputLabel: {
    fontSize: 10,
    fontFamily: 'SpaceMono-Regular',
    color: COLORS.gray300,
    letterSpacing: 1,
  },
  input: {
    backgroundColor: COLORS.black,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    padding: 12,
    color: COLORS.white,
    fontFamily: 'SpaceGrotesk-Regular',
    fontSize: 14,
  },
  passwordRow: { flexDirection: 'row', gap: 8 },
  passwordInput: { flex: 1 },
  eyeBtn: {
    backgroundColor: COLORS.black,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  eyeText: {
    color: COLORS.gray300,
    fontSize: 9,
    fontFamily: 'SpaceMono-Regular',
  },

  // Button
  primaryBtn: {
    backgroundColor: COLORS.white,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    minHeight: 52,
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    fontSize: 14,
    color: COLORS.black,
    letterSpacing: 2,
    fontFamily: 'SpaceMono-Bold',
  },
  disabled: { opacity: 0.6 },

  // About Button
  aboutBtn: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.15)',
  },
  aboutContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  aboutText: {
    fontSize: 12,
    fontFamily: 'SpaceGrotesk-Medium',
    color: COLORS.gray400,
    letterSpacing: 1,
  },
  aboutArrow: {
    fontSize: 14,
    color: COLORS.gray400,
    fontFamily: 'SpaceGrotesk-Regular',
  },

  hint: {
    fontSize: 11,
    fontFamily: 'SpaceGrotesk-Light',
    color: COLORS.gray400,
    textAlign: 'center',
  },
});