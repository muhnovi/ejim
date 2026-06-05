/**
 * app/setup-desa.tsx
 * Halaman setup desa - Compact view dengan fitur klik saran ID
 * 
 * FIX: Ketika user klik saran ID, nama desa otomatis berubah
 */

import React, { useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../constants/Colors';
import { auth } from '../utils/auth';
import { firebaseAuth } from '../services/firebase';
import { desaConfigService, petugasService } from '../services/auth-service';
import { villageService } from '../services/village';

export default function SetupDesaScreen() {
  const insets = useSafeAreaInsets();
  
  const [namaDesa, setNamaDesa] = useState('');
  const [idPetugas, setIdPetugas] = useState('');
  const [passwordPetugas, setPasswordPetugas] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [checkingDesaId, setCheckingDesaId] = useState(false);
  const [desaIdAvailable, setDesaIdAvailable] = useState<boolean | null>(null);
  const [suggestedId, setSuggestedId] = useState('');
  const [suggestedName, setSuggestedName] = useState(''); // ✅ Simpan saran nama desa
  const [currentDesaId, setCurrentDesaId] = useState('');

  useEffect(() => {
    const user = firebaseAuth.currentUser;
    if (!user) {
      router.replace('/');
      return;
    }
    checkExistingDesa(user.uid);
  }, []);

  const checkExistingDesa = async (uid: string) => {
    try {
      const existingDesa = await desaConfigService.getDesaByAdminUid(uid);
      if (existingDesa) {
        Alert.alert('Sudah Terdaftar', 'Anda sudah menjadi admin desa.', [
          { text: 'Ke Dashboard', onPress: () => router.replace('/(tabs)/dashboard') }
        ]);
      }
    } catch (error) {
      console.error('Error checking desa:', error);
    }
  };

  // ✅ Cek ketersediaan ID desa dengan debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      if (namaDesa.trim().length >= 3) {
        checkDesaId();
      } else {
        setDesaIdAvailable(null);
        setSuggestedId('');
        setSuggestedName('');
        setCurrentDesaId('');
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [namaDesa]);

  const checkDesaId = async () => {
    const trimNama = namaDesa.trim();
    const baseId = villageService.makeVillageId(trimNama);
    setCurrentDesaId(baseId);
    setCheckingDesaId(true);
    
    try {
      const existing = await desaConfigService.getDesaConfig(baseId);
      if (existing) {
        setDesaIdAvailable(false);
        // ✅ Generate saran ID dan nama desa
        const { id: altId, name: altName } = await generateAlternativeId(trimNama);
        setSuggestedId(altId);
        setSuggestedName(altName);
      } else {
        setDesaIdAvailable(true);
        setSuggestedId('');
        setSuggestedName('');
      }
    } catch (error) {
      setDesaIdAvailable(null);
    } finally {
      setCheckingDesaId(false);
    }
  };

  // ✅ Generate ID alternatif + nama desa yang sesuai
  const generateAlternativeId = async (nama: string): Promise<{ id: string; name: string }> => {
    const baseId = villageService.makeVillageId(nama);
    
    // Daftar suffix dengan nama desa yang sesuai
    const alternatives = [
      { suffix: '-indah', name: `${nama} Indah` },
      { suffix: '-jaya', name: `${nama} Jaya` },
      { suffix: '-makmur', name: `${nama} Makmur` },
      { suffix: '-sejahtera', name: `${nama} Sejahtera` },
      { suffix: '-bersatu', name: `${nama} Bersatu` },
      { suffix: '-baru', name: `${nama} Baru` },
      { suffix: '-asri', name: `${nama} Asri` },
      { suffix: '-lestari', name: `${nama} Lestari` },
      { suffix: '-permai', name: `${nama} Permai` },
      { suffix: '-1', name: `${nama} 1` },
      { suffix: '-2', name: `${nama} 2` },
      { suffix: '-3', name: `${nama} 3` },
    ];
    
    // Cek satu per satu
    for (const alt of alternatives) {
      const altId = `${baseId}${alt.suffix}`;
      const exists = await desaConfigService.getDesaConfig(altId);
      if (!exists) {
        return { id: altId, name: alt.name };
      }
    }
    
    // Fallback
    const random = Date.now().toString(36).slice(-4);
    return {
      id: `${baseId}-${random}`,
      name: `${nama} ${random.toUpperCase()}`
    };
  };

  // ✅ Handler ketika user klik saran ID
  const handleUseSuggestion = () => {
    if (suggestedName && suggestedId) {
      // ✅ Ubah nama desa sesuai saran
      setNamaDesa(suggestedName);
      // ✅ Set ID desa ke yang disarankan
      setCurrentDesaId(suggestedId);
      // ✅ Tandai sebagai tersedia
      setDesaIdAvailable(true);
      // ✅ Clear saran
      setSuggestedId('');
      setSuggestedName('');
      
      // Beri feedback ke user
      Alert.alert(
        '✅ Saran Digunakan',
        `Nama desa diubah menjadi "${suggestedName}"\nID Desa: ${suggestedId}`,
        [{ text: 'OK' }]
      );
    }
  };

  const handleSetup = async () => {
    Keyboard.dismiss();
    
    const trimNama = namaDesa.trim();
    const trimId = idPetugas.trim();
    const trimPass = passwordPetugas.trim();
    const trimConfirm = confirmPassword.trim();

    if (!trimNama || !trimId || !trimPass) {
      Alert.alert('Form Tidak Lengkap', 'Isi semua kolom.');
      return;
    }
    if (trimPass !== trimConfirm) {
      Alert.alert('Password Tidak Cocok', 'Ulangi password.');
      return;
    }
    if (trimPass.length < 6) {
      Alert.alert('Password Pendek', 'Minimal 6 karakter.');
      return;
    }

    const user = firebaseAuth.currentUser;
    if (!user) {
      router.replace('/');
      return;
    }

    setLoading(true);
    try {
      let desaId = currentDesaId || villageService.makeVillageId(trimNama);
      
      // Final check sebelum simpan
      const finalCheck = await desaConfigService.getDesaConfig(desaId);
      if (finalCheck) {
        Alert.alert(
          'ID Desa Tidak Tersedia',
          `ID "${desaId}" sudah digunakan. Coba ubah nama desa sedikit berbeda.`
        );
        setLoading(false);
        return;
      }

      await desaConfigService.saveDesaConfig({
        id: desaId,
        nama: trimNama,
        adminUid: user.uid,
        adminEmail: user.email || '',
        adminNama: user.displayName || 'Admin',
      });

      await villageService.setActiveVillage({ id: desaId, name: trimNama });

      await petugasService.createPetugas(
        desaId,
        {
          idPetugas: trimId,
          nama: `Petugas ${trimNama}`,
          password: trimPass,
          role: 'petugas',
        },
        user.uid,
      );

      const desaConfig = await desaConfigService.getDesaConfig(desaId);
      await auth.loginWithGoogleUser(user, desaConfig);

      Alert.alert(
        '✅ Setup Berhasil!',
        `Desa "${trimNama}" siap digunakan.\n\n📋 Info Penting:\n• ID Desa: ${desaId}\n• ID Petugas: ${trimId}\n\n⚠️ Simpan informasi ini!`,
        [{ text: 'Ke Dashboard', onPress: () => router.replace('/(tabs)/dashboard') }]
      );
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Terjadi kesalahan');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header Compact */}
        <View style={styles.header}>
          <Text style={styles.headerEmoji}>🏗️</Text>
          <Text style={styles.headerTitle}>SETUP DESA</Text>
          <Text style={styles.headerDesc}>
            Daftarkan desa Anda dan buat akun petugas pertama
          </Text>
        </View>

        {/* Form Compact */}
        <View style={styles.formCard}>
          {/* Nama Desa */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>NAMA DESA</Text>
            <TextInput
              style={styles.input}
              value={namaDesa}
              onChangeText={setNamaDesa}
              placeholder="Contoh: Desa Sukamaju"
              placeholderTextColor={COLORS.gray400}
              autoCapitalize="words"
              editable={!loading}
            />
            
            {/* ✅ Status ID & Saran */}
            {currentDesaId && (
              <View style={styles.idPreview}>
                <Text style={styles.idPreviewText}>
                  ID: {currentDesaId}
                </Text>
                {checkingDesaId ? (
                  <ActivityIndicator size="small" color={COLORS.gray400} />
                ) : desaIdAvailable === true ? (
                  <Text style={styles.available}>✅ Tersedia</Text>
                ) : desaIdAvailable === false ? (
                  <Text style={styles.unavailable}>⚠️ Sudah dipakai</Text>
                ) : null}
              </View>
            )}
            
            {/* ✅ Saran ID yang bisa diklik */}
            {desaIdAvailable === false && suggestedId && suggestedName && (
              <TouchableOpacity 
                style={styles.suggestionBox}
                onPress={handleUseSuggestion}
                activeOpacity={0.7}
              >
                <View style={styles.suggestionHeader}>
                  <Text style={styles.suggestionIcon}>💡</Text>
                  <Text style={styles.suggestionTitle}>Saran Alternatif (klik untuk gunakan)</Text>
                </View>
                <View style={styles.suggestionContent}>
                  <View style={styles.suggestionItem}>
                    <Text style={styles.suggestionLabel}>Nama Desa:</Text>
                    <Text style={styles.suggestionValue}>{suggestedName}</Text>
                  </View>
                  <View style={styles.suggestionItem}>
                    <Text style={styles.suggestionLabel}>ID Desa:</Text>
                    <Text style={styles.suggestionValueId}>{suggestedId}</Text>
                  </View>
                </View>
                <Text style={styles.suggestionTapHint}>👆 Tap untuk gunakan saran ini</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ID Petugas */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>ID PETUGAS</Text>
            <TextInput
              style={styles.input}
              value={idPetugas}
              onChangeText={setIdPetugas}
              placeholder="Contoh: petugas01"
              placeholderTextColor={COLORS.gray400}
              autoCapitalize="none"
              editable={!loading}
            />
          </View>

          {/* Password */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={styles.passRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={passwordPetugas}
                onChangeText={setPasswordPetugas}
                placeholder="Min. 6 karakter"
                placeholderTextColor={COLORS.gray400}
                secureTextEntry={!showPass}
                editable={!loading}
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                onPress={() => setShowPass(!showPass)}
              >
                <Text style={styles.eyeText}>{showPass ? 'HIDE' : 'SHOW'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Konfirmasi Password */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>KONFIRMASI PASSWORD</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Ulangi password"
              placeholderTextColor={COLORS.gray400}
              secureTextEntry={!showPass}
              editable={!loading}
              onSubmitEditing={handleSetup}
            />
          </View>

          {/* Tombol Simpan */}
          <TouchableOpacity
            style={[styles.saveBtn, loading && styles.disabled]}
            onPress={handleSetup}
            disabled={loading || desaIdAvailable === false}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.black} />
            ) : (
              <Text style={styles.saveBtnText}>
                {desaIdAvailable === false ? '⚠️ UBAH NAMA DESA' : '✅ SIMPAN & MULAI'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Info */}
        <Text style={styles.info}>
          ⚠️ Setup hanya sekali. Data tidak dapat diubah setelah disimpan.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.black,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: 16,
  },
  
  // Header
  header: {
    alignItems: 'center',
    gap: 8,
  },
  headerEmoji: {
    fontSize: 36,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    letterSpacing: 3,
  },
  headerDesc: {
    fontSize: 11,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray300,
    textAlign: 'center',
    lineHeight: 16,
  },
  
  // Form
  formCard: {
    backgroundColor: COLORS.gray500,
    borderWidth: 2,
    borderColor: COLORS.white,
    borderRadius: 12,
    padding: 20,
    gap: 14,
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    fontSize: 10,
    fontFamily: 'SpaceMono-Bold',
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
    fontSize: 13,
  },
  
  // ID Preview
  idPreview: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    paddingHorizontal: 2,
  },
  idPreviewText: {
    fontSize: 10,
    fontFamily: 'SpaceMono-Regular',
    color: COLORS.white,
  },
  available: {
    fontSize: 10,
    color: COLORS.success,
    fontFamily: 'SpaceGrotesk-Medium',
  },
  unavailable: {
    fontSize: 10,
    color: COLORS.warning,
    fontFamily: 'SpaceGrotesk-Medium',
  },
  
  // ✅ Suggestion Box (Bisa diklik)
  suggestionBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderWidth: 1.5,
    borderColor: COLORS.warning,
    borderRadius: 10,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  suggestionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  suggestionIcon: {
    fontSize: 14,
  },
  suggestionTitle: {
    fontSize: 11,
    fontFamily: 'SpaceGrotesk-Bold',
    color: COLORS.warning,
    flex: 1,
  },
  suggestionContent: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 8,
    padding: 10,
    gap: 6,
  },
  suggestionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  suggestionLabel: {
    fontSize: 10,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray300,
  },
  suggestionValue: {
    fontSize: 11,
    fontFamily: 'SpaceGrotesk-Bold',
    color: COLORS.white,
  },
  suggestionValueId: {
    fontSize: 11,
    fontFamily: 'SpaceMono-Regular',
    color: COLORS.warning,
    letterSpacing: 1,
  },
  suggestionTapHint: {
    fontSize: 9,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.warning,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  
  // Password
  passRow: {
    flexDirection: 'row',
    gap: 8,
  },
  eyeBtn: {
    backgroundColor: COLORS.black,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  eyeText: {
    color: COLORS.gray300,
    fontSize: 9,
    fontFamily: 'SpaceMono-Regular',
  },
  
  // Button
  saveBtn: {
    backgroundColor: COLORS.white,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    fontSize: 14,
    color: COLORS.black,
    letterSpacing: 2,
    fontFamily: 'SpaceMono-Bold',
  },
  disabled: {
    opacity: 0.6,
  },
  
  // Info
  info: {
    fontSize: 10,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray400,
    textAlign: 'center',
    lineHeight: 16,
  },
});