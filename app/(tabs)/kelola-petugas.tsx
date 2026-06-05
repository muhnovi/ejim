/**
 * app/(tabs)/kelola-petugas.tsx (updated)
 * Halaman Kelola Petugas — hanya bisa diakses oleh admin Google.
 *
 * FIX: Modal dengan KeyboardAvoidingView yang tepat agar input naik saat keyboard muncul
 * di Android dan iOS. Menggunakan behavior 'padding' dengan offset yang sesuai.
 */

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS } from '../../constants/Colors';
import { auth } from '../../utils/auth';
import {
  petugasService,
  type PetugasAccount,
  type PetugasStatus,
} from '../../services/auth-service';

// ==========================================
// BADGE
// ==========================================

function StatusBadge({ status }: { status: PetugasStatus }) {
  const configs: Record<PetugasStatus, { label: string; bg: string; fg: string }> = {
    active: { label: 'AKTIF', bg: COLORS.success, fg: COLORS.black },
    inactive: { label: 'NONAKTIF', bg: COLORS.gray400, fg: COLORS.white },
    pending: { label: 'PENDING', bg: '#f59e0b', fg: COLORS.black },
  };
  const c = configs[status] || configs.pending;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]}>{c.label}</Text>
    </View>
  );
}

function RoleBadge({ role }: { role: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: role === 'admin' ? '#6366f1' : COLORS.gray400 }]}>
      <Text style={[styles.badgeText, { color: COLORS.white }]}>
        {role === 'admin' ? 'ADMIN' : 'PETUGAS'}
      </Text>
    </View>
  );
}

// ==========================================
// MAIN SCREEN
// ==========================================

export default function KelolaPetugasScreen() {
  const [petugas, setPetugas] = useState<PetugasAccount[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal tambah petugas
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [newId, setNewId] = useState('');
  const [newNama, setNewNama] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPassConfirm, setNewPassConfirm] = useState('');
  const [addLoading, setAddLoading] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);

  // Modal reset password
  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetTarget, setResetTarget] = useState<PetugasAccount | null>(null);
  const [resetPass, setResetPass] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const desaId = auth.desaId;

  const loadPetugas = async () => {
    if (!desaId) return;
    setLoading(true);
    try {
      const list = await petugasService.getAllPetugas(desaId);
      list.sort((a, b) => {
        if (a.role === 'admin' && b.role !== 'admin') return -1;
        if (a.role !== 'admin' && b.role === 'admin') return 1;
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (a.status !== 'active' && b.status === 'active') return 1;
        return a.nama.localeCompare(b.nama);
      });
      setPetugas(list);
    } catch (error) {
      console.error('Load petugas error:', error);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { loadPetugas(); }, [desaId]));

  if (!auth.isAdmin) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.noAccessText}>⛔ Akses terbatas untuk admin.</Text>
      </View>
    );
  }

  // ==========================================
  // HANDLER: TAMBAH PETUGAS
  // ==========================================

  const handleAddPetugas = async () => {
    const trimId = newId.trim();
    const trimNama = newNama.trim();
    const trimPass = newPass.trim();

    if (!trimId || !trimNama || !trimPass) {
      Alert.alert('Form Tidak Lengkap', 'Isi semua kolom yang diperlukan.');
      return;
    }
    if (trimPass !== newPassConfirm.trim()) {
      Alert.alert('Password Tidak Cocok', 'Ulangi password dengan benar.');
      return;
    }
    if (trimPass.length < 6) {
      Alert.alert('Password Terlalu Pendek', 'Minimal 6 karakter.');
      return;
    }

    setAddLoading(true);
    try {
      const user = require('../../services/firebase').firebaseAuth.currentUser;
      await petugasService.createPetugas(
        desaId,
        { idPetugas: trimId, nama: trimNama, password: trimPass, role: 'petugas' },
        user?.uid,
      );
      setAddModalVisible(false);
      setNewId(''); setNewNama(''); setNewPass(''); setNewPassConfirm('');
      loadPetugas();
      Alert.alert(
        'Berhasil!',
        `Akun petugas "${trimNama}" dibuat.\n\nInfo login:\n• ID Desa: ${desaId}\n• ID Petugas: ${trimId}\n• Password: ${trimPass}`,
      );
    } catch (error: any) {
      Alert.alert('Gagal', error.message || 'Terjadi kesalahan');
    } finally {
      setAddLoading(false);
    }
  };

  // ==========================================
  // HANDLER: TOGGLE STATUS
  // ==========================================

  const handleToggleStatus = (item: PetugasAccount) => {
    const nextStatus: PetugasStatus = item.status === 'active' ? 'inactive' : 'active';
    const label = nextStatus === 'active' ? 'aktifkan' : 'nonaktifkan';
    Alert.alert(
      `${label.charAt(0).toUpperCase() + label.slice(1)} Petugas`,
      `Yakin ingin ${label} akun "${item.nama}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: label.charAt(0).toUpperCase() + label.slice(1),
          style: nextStatus === 'inactive' ? 'destructive' : 'default',
          onPress: async () => {
            try {
              await petugasService.updatePetugasStatus(desaId, item.id, nextStatus);
              loadPetugas();
            } catch (error: any) {
              Alert.alert('Gagal', error.message);
            }
          },
        },
      ],
    );
  };

  // ==========================================
  // HANDLER: HAPUS
  // ==========================================

  const handleDelete = (item: PetugasAccount) => {
    Alert.alert(
      'Hapus Akun Petugas',
      `Yakin hapus akun "${item.nama}"? Tindakan ini tidak bisa dibatalkan.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              await petugasService.deletePetugas(desaId, item.id);
              loadPetugas();
            } catch (error: any) {
              Alert.alert('Gagal', error.message);
            }
          },
        },
      ],
    );
  };

  // ==========================================
  // HANDLER: RESET PASSWORD
  // ==========================================

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    const trimPass = resetPass.trim();
    if (trimPass.length < 6) {
      Alert.alert('Password Terlalu Pendek', 'Minimal 6 karakter.');
      return;
    }
    setResetLoading(true);
    try {
      await petugasService.updatePetugasPassword(desaId, resetTarget.id, trimPass);
      setResetModalVisible(false);
      setResetPass('');
      setResetTarget(null);
      Alert.alert('Berhasil', `Password "${resetTarget.nama}" berhasil diubah.`);
    } catch (error: any) {
      Alert.alert('Gagal', error.message);
    } finally {
      setResetLoading(false);
    }
  };

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {/* Info Desa */}
      <View style={styles.infoBox}>
        <Text style={styles.infoLabel}>ID DESA</Text>
        <Text style={styles.infoValue} selectable>{desaId}</Text>
        <Text style={styles.infoHint}>
          Bagikan ID ini kepada petugas saat login
        </Text>
      </View>

      {/* Header + Tombol Tambah */}
      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>
          DAFTAR PETUGAS ({petugas.length})
        </Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setAddModalVisible(true)}
        >
          <Text style={styles.addBtnText}>+ TAMBAH</Text>
        </TouchableOpacity>
      </View>

      {/* List */}
      {loading ? (
        <ActivityIndicator color={COLORS.white} style={{ marginTop: 30 }} />
      ) : petugas.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>Belum ada akun petugas.</Text>
          <Text style={styles.emptySubText}>Tap "+ TAMBAH" untuk membuat akun.</Text>
        </View>
      ) : (
        petugas.map((item) => (
          <View key={item.id} style={styles.petugasCard}>
            <View style={styles.petugasHeader}>
              <View style={styles.petugasInfo}>
                <Text style={styles.petugasNama}>{item.nama}</Text>
                <Text style={styles.petugasId} selectable>
                  ID: {item.idPetugas}
                </Text>
              </View>
              <View style={styles.badgeRow}>
                <RoleBadge role={item.role} />
                <StatusBadge status={item.status} />
              </View>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  item.status === 'active' ? styles.actionBtnWarn : styles.actionBtnSuccess,
                ]}
                onPress={() => handleToggleStatus(item)}
              >
                <Text style={styles.actionBtnText}>
                  {item.status === 'active' ? 'NONAKTIFKAN' : 'AKTIFKAN'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnNeutral]}
                onPress={() => {
                  setResetTarget(item);
                  setResetPass('');
                  setResetModalVisible(true);
                }}
              >
                <Text style={styles.actionBtnText}>RESET PASS</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnDanger]}
                onPress={() => handleDelete(item)}
              >
                <Text style={styles.actionBtnText}>HAPUS</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      {/* ---- MODAL TAMBAH (FIXED) ---- */}
      <Modal 
        visible={addModalVisible} 
        transparent 
        animationType="slide"
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'android' ? -50 : 0}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setAddModalVisible(false)}
          />
          
          <ScrollView
            style={styles.modalScrollView}
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
            centerContent={false}
          >
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>TAMBAH PETUGAS</Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>ID PETUGAS *</Text>
                <TextInput
                  style={styles.input}
                  value={newId}
                  onChangeText={setNewId}
                  placeholder="petugas01"
                  placeholderTextColor={COLORS.gray400}
                  autoCapitalize="none"
                  returnKeyType="next"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>NAMA PETUGAS *</Text>
                <TextInput
                  style={styles.input}
                  value={newNama}
                  onChangeText={setNewNama}
                  placeholder="Nama lengkap"
                  placeholderTextColor={COLORS.gray400}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>PASSWORD *</Text>
                <View style={styles.passwordRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={newPass}
                    onChangeText={setNewPass}
                    placeholder="Min. 6 karakter"
                    placeholderTextColor={COLORS.gray400}
                    secureTextEntry={!showNewPass}
                    autoCapitalize="none"
                    returnKeyType="next"
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    onPress={() => setShowNewPass((v) => !v)}
                  >
                    <Text style={styles.eyeText}>{showNewPass ? 'HIDE' : 'SHOW'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>KONFIRMASI PASSWORD *</Text>
                <TextInput
                  style={styles.input}
                  value={newPassConfirm}
                  onChangeText={setNewPassConfirm}
                  placeholder="Ulangi password"
                  placeholderTextColor={COLORS.gray400}
                  secureTextEntry={!showNewPass}
                  autoCapitalize="none"
                  returnKeyType="done"
                  onSubmitEditing={handleAddPetugas}
                />
              </View>

              <View style={styles.modalBtnRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnCancel]}
                  onPress={() => setAddModalVisible(false)}
                >
                  <Text style={styles.modalBtnText}>BATAL</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalBtnSave, addLoading && styles.disabled]}
                  onPress={handleAddPetugas}
                  disabled={addLoading}
                >
                  {addLoading ? (
                    <ActivityIndicator color={COLORS.black} size="small" />
                  ) : (
                    <Text style={[styles.modalBtnText, { color: COLORS.black }]}>SIMPAN</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* ---- MODAL RESET PASSWORD (FIXED) ---- */}
      <Modal 
        visible={resetModalVisible} 
        transparent 
        animationType="slide"
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'android' ? -50 : 0}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setResetModalVisible(false)}
          />
          
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>RESET PASSWORD</Text>
            {resetTarget && (
              <Text style={styles.modalSubTitle}>Petugas: {resetTarget.nama}</Text>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PASSWORD BARU *</Text>
              <TextInput
                style={styles.input}
                value={resetPass}
                onChangeText={setResetPass}
                placeholder="Min. 6 karakter"
                placeholderTextColor={COLORS.gray400}
                secureTextEntry
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleResetPassword}
              />
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setResetModalVisible(false)}
              >
                <Text style={styles.modalBtnText}>BATAL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnSave, resetLoading && styles.disabled]}
                onPress={handleResetPassword}
                disabled={resetLoading}
              >
                {resetLoading ? (
                  <ActivityIndicator color={COLORS.black} size="small" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: COLORS.black }]}>SIMPAN</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, backgroundColor: COLORS.black },
  container: { padding: 16, gap: 14, paddingBottom: 40 },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.black,
  },
  noAccessText: {
    color: COLORS.white,
    fontFamily: 'SpaceGrotesk-Regular',
    fontSize: 14,
  },

  infoBox: {
    backgroundColor: COLORS.gray500,
    borderWidth: 2,
    borderColor: COLORS.white,
    borderRadius: 10,
    padding: 14,
    gap: 4,
  },
  infoLabel: {
    fontSize: 10,
    fontFamily: 'SpaceMono-Regular',
    color: COLORS.gray300,
    letterSpacing: 1,
  },
  infoValue: {
    fontSize: 16,
    fontFamily: 'DepartureMono-Regular',
    color: COLORS.white,
    letterSpacing: 1,
  },
  infoHint: {
    fontSize: 11,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray400,
  },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: {
    fontSize: 13,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    letterSpacing: 1,
  },
  addBtn: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
  },
  addBtnText: {
    fontSize: 11,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.black,
    letterSpacing: 1,
  },

  emptyBox: {
    alignItems: 'center',
    paddingVertical: 30,
    gap: 8,
  },
  emptyText: {
    color: COLORS.white,
    fontFamily: 'SpaceGrotesk-Regular',
    fontSize: 14,
  },
  emptySubText: {
    color: COLORS.gray400,
    fontFamily: 'SpaceGrotesk-Regular',
    fontSize: 12,
  },

  petugasCard: {
    backgroundColor: COLORS.gray500,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 10,
    padding: 14,
    gap: 12,
  },
  petugasHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  petugasInfo: { flex: 1, gap: 2 },
  petugasNama: {
    fontSize: 15,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
  },
  petugasId: {
    fontSize: 11,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray300,
  },
  badgeRow: { flexDirection: 'row', gap: 6, flexShrink: 0 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 9,
    fontFamily: 'SpaceMono-Bold',
    letterSpacing: 1,
  },

  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 9,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    letterSpacing: 1,
  },
  actionBtnSuccess: { borderColor: COLORS.success, backgroundColor: 'transparent' },
  actionBtnWarn: { borderColor: '#f59e0b', backgroundColor: 'transparent' },
  actionBtnNeutral: { borderColor: COLORS.gray300, backgroundColor: 'transparent' },
  actionBtnDanger: { borderColor: '#ef4444', backgroundColor: 'transparent' },

  // Modal styles (FIXED)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    flex: 1,
  },
  modalScrollView: {
    maxHeight: '90%',
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingBottom: 20,
  },
  modalBox: {
    backgroundColor: COLORS.gray500,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 24,
    gap: 12,
    borderTopWidth: 2,
    borderTopColor: COLORS.white,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    textAlign: 'center',
    letterSpacing: 2,
  },
  modalSubTitle: {
    fontSize: 12,
    fontFamily: 'SpaceGrotesk-Regular',
    color: COLORS.gray300,
    textAlign: 'center',
  },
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
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  modalBtnCancel: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: COLORS.gray300,
  },
  modalBtnSave: { backgroundColor: COLORS.white },
  modalBtnText: {
    fontSize: 12,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    letterSpacing: 1,
  },
  disabled: { opacity: 0.6 },
});