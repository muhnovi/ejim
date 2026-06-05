import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Modal,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { COLORS } from "../../constants/Colors";
import { databaseService } from "../../services/database";
import { auth } from "../../utils/auth"; // ✅ Import auth
import { exportKKQrPdf } from "../../utils/qrPdf";

type KKInput = {
  id: string;
  nama: string;
  rt: string;
  alamat: string;
};

const NOMINAL_OPTIONS = [500, 1000, 2000, 5000];
const PAGE_SIZE = 20;

const parseBulkKK = (value: string): KKInput[] =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [namaRaw, rtRaw = "", alamatRaw = ""] = line.split("|").map((part) => part.trim());
      return {
        id: `KK${String(index + 1).padStart(3, "0")}`,
        nama: namaRaw,
        rt: rtRaw,
        alamat: alamatRaw || rtRaw,
      };
    })
    .filter((kk) => kk.nama.length > 0);

export default function SetupScreen() {
  const [villageName, setVillageName] = useState("");
  const [activeVillageName, setActiveVillageName] = useState("");
  const [isVillageLocked, setIsVillageLocked] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [singleName, setSingleName] = useState("");
  const [singleRt, setSingleRt] = useState("");
  const [singleAddress, setSingleAddress] = useState("");
  const [nominalIuran, setNominalIuran] = useState("500");
  const [kkList, setKkList] = useState<KKInput[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Search & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(0);

  // Edit modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editingKK, setEditingKK] = useState<KKInput | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editRt, setEditRt] = useState("");
  const [editAlamat, setEditAlamat] = useState("");

  // ✅ FIX: Gunakan auth untuk cek desa aktif
  const loadSetup = async () => {
    console.log('🔍 [Setup] Loading...');
    console.log('  auth.desaId:', auth.desaId);
    console.log('  auth.namaDesa:', auth.namaDesa);
    
    // ✅ Cek desa dari auth
    if (auth.desaId && auth.namaDesa) {
      setVillageName(auth.namaDesa);
      setActiveVillageName(auth.namaDesa);
      setIsVillageLocked(true);
      console.log('✅ [Setup] Desa locked:', auth.namaDesa);
    } else {
      console.log('⚠️ [Setup] No desa in auth');
      setIsVillageLocked(false);
    }
    
    // ✅ Ambil KK dari databaseService
    try {
      const existingKK = await databaseService.getAllKK();
      console.log('📊 [Setup] KK count:', existingKK.length);
      
      setKkList(existingKK.map((kk: any, index: number) => ({
        id: kk.id || `KK${String(index + 1).padStart(3, "0")}`,
        nama: kk.nama || "",
        rt: kk.rt || "",
        alamat: kk.alamat || "",
      })));
    } catch (error) {
      console.error('❌ [Setup] Error loading KK:', error);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadSetup();
    }, [])
  );

  const previewBulk = () => {
    const parsed = parseBulkKK(bulkText);
    if (parsed.length === 0) {
      Alert.alert("Data kosong", "Isi daftar KK dulu. Contoh: Budi | RT 02 | Blok A No 1");
      return;
    }
    setKkList(parsed);
    setCurrentPage(0);
    setSearchQuery("");
  };

  const addSingleKK = () => {
    if (!singleName.trim()) {
      Alert.alert("Nama wajib", "Isi nama kepala keluarga dulu.");
      return;
    }
    setKkList((current) => [
      ...current,
      {
        id: `KK${String(current.length + 1).padStart(3, "0")}`,
        nama: singleName.trim(),
        rt: singleRt.trim(),
        alamat: singleAddress.trim() || singleRt.trim(),
      },
    ]);
    setSingleName("");
    setSingleRt("");
    setSingleAddress("");
  };

  const saveSetup = async () => {
    if (!villageName.trim()) {
      Alert.alert("Nama desa wajib", "Masukkan nama desa sebelum menyimpan.");
      return;
    }
    const nominal = Number(nominalIuran);
    if (!Number.isFinite(nominal) || nominal <= 0) {
      Alert.alert("Nominal tidak valid", "Masukkan nominal iuran yang benar.");
      return;
    }
    setLoading(true);
    try {
      // ✅ Pakai setupVillage dari databaseService
      const saved = await databaseService.setupVillage(villageName, kkList, nominal);
      setActiveVillageName(saved.name);
      setIsVillageLocked(true);
      Alert.alert(
        "Berhasil", 
        `${kkList.length} KK tersimpan untuk ${saved.name} dengan iuran Rp ${nominal.toLocaleString("id-ID")}.`
      );
    } catch (error: any) {
      console.error('❌ [Setup] Save error:', error);
      Alert.alert("Gagal", error.message || "Setup desa belum berhasil disimpan.");
    } finally {
      setLoading(false);
    }
  };

  const exportPdf = async () => {
    if (kkList.length === 0) {
      Alert.alert("Data kosong", "Tambahkan KK dulu sebelum export PDF.");
      return;
    }
    setExporting(true);
    try {
      await exportKKQrPdf(villageName || activeVillageName || "Desa", kkList);
    } catch {
      Alert.alert("Gagal", "PDF QR belum bisa dibuat. Cek koneksi internet untuk gambar QR.");
    } finally {
      setExporting(false);
    }
  };

  // Edit KK
  const openEdit = (kk: KKInput) => {
    setEditingKK(kk);
    setEditNama(kk.nama);
    setEditRt(kk.rt);
    setEditAlamat(kk.alamat);
    setEditModalVisible(true);
  };

  const saveEdit = () => {
    if (!editNama.trim()) {
      Alert.alert("Nama wajib", "Nama KK tidak boleh kosong.");
      return;
    }
    if (!editingKK) return;
    setKkList((current) =>
      current.map((kk) =>
        kk.id === editingKK.id
          ? { ...kk, nama: editNama.trim(), rt: editRt.trim(), alamat: editAlamat.trim() || editRt.trim() }
          : kk
      )
    );
    setEditModalVisible(false);
    setEditingKK(null);
  };

  const deleteKK = (id: string) => {
    Alert.alert("Hapus KK", "Yakin ingin menghapus data ini?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: () => setKkList((current) => current.filter((kk) => kk.id !== id)),
      },
    ]);
  };

  // Filter & pagination
  const filteredKK = kkList.filter(
    (kk) =>
      kk.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
      kk.rt.toLowerCase().includes(searchQuery.toLowerCase()) ||
      kk.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalPages = Math.ceil(filteredKK.length / PAGE_SIZE);
  const pagedKK = filteredKK.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  const goPage = (dir: number) => {
    const next = currentPage + dir;
    if (next >= 0 && next < totalPages) setCurrentPage(next);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Desa Aktif */}
      <View style={[styles.section, isVillageLocked && styles.sectionLocked]}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>Desa Aktif</Text>
          {isVillageLocked && (
            <View style={styles.lockBadge}>
              <Text style={styles.lockBadgeText}>🔒 TERKUNCI</Text>
            </View>
          )}
        </View>
        {isVillageLocked ? (
          <View style={styles.lockedInput}>
            <Text style={styles.lockedInputText}>{villageName}</Text>
          </View>
        ) : (
          <TextInput
            style={styles.input}
            value={villageName}
            onChangeText={setVillageName}
            placeholder="Contoh: Desa Baruna RW 08"
            placeholderTextColor={COLORS.gray400}
          />
        )}
        {isVillageLocked ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningIcon}>⚠️</Text>
            <Text style={styles.warningText}>
              Nama desa tidak dapat diubah setelah pertama kali disimpan.
            </Text>
          </View>
        ) : (
          <View style={styles.infoBox}>
            <Text style={styles.warningIcon}>ℹ️</Text>
            <Text style={styles.infoText}>
              Pastikan nama desa sudah benar. Setelah disimpan, nama desa{" "}
              <Text style={styles.infoTextBold}>tidak dapat diubah</Text>.
            </Text>
          </View>
        )}
      </View>

      {/* Nominal Iuran */}
      <View style={styles.section}>
        <Text style={styles.label}>Nominal Iuran per Hari</Text>
        <View style={styles.nominalGrid}>
          {NOMINAL_OPTIONS.map((value) => {
            const selected = nominalIuran === String(value);
            return (
              <TouchableOpacity
                key={value}
                style={[styles.nominalChip, selected && styles.nominalChipActive]}
                onPress={() => setNominalIuran(String(value))}
              >
                <Text style={[styles.nominalChipText, selected && styles.nominalChipTextActive]}>
                  Rp {value.toLocaleString("id-ID")}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TextInput
          style={styles.input}
          value={nominalIuran}
          onChangeText={(value) => setNominalIuran(value.replace(/[^0-9]/g, ""))}
          keyboardType="number-pad"
          placeholder="Nominal lain"
          placeholderTextColor={COLORS.gray400}
        />
        <Text style={styles.help}>Nominal ini dipakai saat scan pembayaran dan laporan harian.</Text>
      </View>

      {/* Input Banyak KK */}
      <View style={styles.section}>
        <Text style={styles.label}>Input Banyak KK</Text>
        <TextInput
          style={[styles.input, styles.bulkInput]}
          value={bulkText}
          onChangeText={setBulkText}
          multiline
          textAlignVertical="top"
          placeholder={"Budi Santoso | RT 02 | Blok A No 1\nSiti Aminah | RT 03 | Blok B No 2"}
          placeholderTextColor={COLORS.gray400}
        />
        <TouchableOpacity style={styles.secondaryBtn} onPress={previewBulk}>
          <Text style={styles.secondaryBtnText}>PREVIEW INPUT BANYAK</Text>
        </TouchableOpacity>
      </View>

      {/* Tambah Satu KK */}
      <View style={styles.section}>
        <Text style={styles.label}>Tambah Satu KK</Text>
        <TextInput style={styles.input} value={singleName} onChangeText={setSingleName} placeholder="Nama KK" placeholderTextColor={COLORS.gray400} />
        <TextInput style={styles.input} value={singleRt} onChangeText={setSingleRt} placeholder="RT" placeholderTextColor={COLORS.gray400} />
        <TextInput style={styles.input} value={singleAddress} onChangeText={setSingleAddress} placeholder="Alamat" placeholderTextColor={COLORS.gray400} />
        <TouchableOpacity style={styles.secondaryBtn} onPress={addSingleKK}>
          <Text style={styles.secondaryBtnText}>TAMBAH KK</Text>
        </TouchableOpacity>
      </View>

      {/* DAFTAR KK */}
      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>{kkList.length} KK Siap Disimpan</Text>
        <Text style={styles.summarySub}>
          {activeVillageName 
            ? `Desa: ${activeVillageName} • Iuran Rp ${Number(nominalIuran || 0).toLocaleString("id-ID")}/hari` 
            : "⚠️ Belum ada desa aktif - Simpan setup terlebih dahulu"}
        </Text>

        {/* Search bar */}
        {kkList.length > 0 && (
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={(v) => { setSearchQuery(v); setCurrentPage(0); }}
              placeholder="🔍 Cari nama / RT / ID..."
              placeholderTextColor={COLORS.gray400}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => { setSearchQuery(""); setCurrentPage(0); }} style={styles.clearBtn}>
                <Text style={styles.clearBtnText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* List KK */}
        {pagedKK.map((kk) => (
          <View key={kk.id} style={styles.kkRow}>
            <Text style={styles.kkId}>{kk.id}</Text>
            <View style={styles.kkInfo}>
              <Text style={styles.kkName}>{kk.nama}</Text>
              <View style={styles.kkMeta}>
                {kk.rt ? (
                  <View style={styles.rtBadge}>
                    <Text style={styles.rtBadgeText}>{kk.rt}</Text>
                  </View>
                ) : null}
                {kk.alamat && kk.alamat !== kk.rt ? (
                  <Text style={styles.kkAddress}>{kk.alamat}</Text>
                ) : null}
              </View>
            </View>
            <View style={styles.kkActions}>
              <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(kk)}>
                <Text style={styles.editBtnText}>✏️</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteKK(kk.id)}>
                <Text style={styles.deleteBtnText}>🗑</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        {filteredKK.length === 0 && searchQuery.length > 0 && (
          <Text style={styles.emptyText}>Tidak ada hasil untuk "{searchQuery}"</Text>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <View style={styles.pagination}>
            <TouchableOpacity
              style={[styles.pageBtn, currentPage === 0 && styles.pageBtnDisabled]}
              onPress={() => goPage(-1)}
              disabled={currentPage === 0}
            >
              <Text style={styles.pageBtnText}>‹ PREV</Text>
            </TouchableOpacity>
            <Text style={styles.pageInfo}>
              {currentPage + 1} / {totalPages}{" "}
              <Text style={styles.pageTotal}>({filteredKK.length} data)</Text>
            </Text>
            <TouchableOpacity
              style={[styles.pageBtn, currentPage >= totalPages - 1 && styles.pageBtnDisabled]}
              onPress={() => goPage(1)}
              disabled={currentPage >= totalPages - 1}
            >
              <Text style={styles.pageBtnText}>NEXT ›</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Tombol Simpan */}
      <TouchableOpacity 
        style={[styles.primaryBtn, loading && styles.disabled]} 
        onPress={saveSetup} 
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={COLORS.black} />
        ) : (
          <Text style={styles.primaryBtnText}>
            {isVillageLocked ? "💾 UPDATE DATA KK" : "🔒 SIMPAN SETUP DESA"}
          </Text>
        )}
      </TouchableOpacity>

      {/* Tombol Export PDF */}
      <TouchableOpacity 
        style={[styles.pdfBtn, exporting && styles.disabled]} 
        onPress={exportPdf} 
        disabled={exporting}
      >
        <Text style={styles.pdfBtnText}>
          {exporting ? "⏳ MEMBUAT PDF..." : "📥 DOWNLOAD PDF QR"}
        </Text>
      </TouchableOpacity>

      {/* EDIT MODAL */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit KK</Text>
            <Text style={styles.modalId}>{editingKK?.id}</Text>
            
            <Text style={styles.modalLabel}>Nama KK</Text>
            <TextInput
              style={styles.modalInput}
              value={editNama}
              onChangeText={setEditNama}
              placeholder="Nama kepala keluarga"
              placeholderTextColor={COLORS.gray400}
            />
            
            <Text style={styles.modalLabel}>RT</Text>
            <TextInput
              style={styles.modalInput}
              value={editRt}
              onChangeText={setEditRt}
              placeholder="Contoh: RT 02"
              placeholderTextColor={COLORS.gray400}
            />
            
            <Text style={styles.modalLabel}>Alamat</Text>
            <TextInput
              style={styles.modalInput}
              value={editAlamat}
              onChangeText={setEditAlamat}
              placeholder="Alamat lengkap"
              placeholderTextColor={COLORS.gray400}
            />
            
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEditModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>BATAL</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={saveEdit}>
                <Text style={styles.modalSaveText}>SIMPAN</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  content: { padding: 18, paddingBottom: 36 },
  section: {
    backgroundColor: COLORS.gray500,
    borderWidth: 1,
    borderColor: COLORS.white,
    borderRadius: 8,
    padding: 14,
    marginBottom: 14,
  },
  label: { color: COLORS.white, fontSize: 13, fontFamily: "SpaceMono-Bold", marginBottom: 8 },
  input: {
    backgroundColor: COLORS.black,
    color: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    padding: 12,
    fontFamily: "SpaceGrotesk-Regular",
    marginBottom: 10,
  },
  bulkInput: { minHeight: 130 },
  help: { color: COLORS.gray300, fontSize: 11, fontFamily: "SpaceGrotesk-Regular", lineHeight: 16 },
  nominalGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  nominalChip: {
    minWidth: "47%",
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
    backgroundColor: COLORS.black,
  },
  nominalChipActive: { backgroundColor: COLORS.white, borderColor: COLORS.white },
  nominalChipText: { color: COLORS.gray300, fontSize: 12, fontFamily: "SpaceMono-Bold" },
  nominalChipTextActive: { color: COLORS.black },
  secondaryBtn: { borderWidth: 1, borderColor: COLORS.white, borderRadius: 8, padding: 12, alignItems: "center" },
  secondaryBtnText: { color: COLORS.white, fontFamily: "SpaceMono-Bold", fontSize: 12, letterSpacing: 1 },

  // Summary / KK list
  summary: {
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    padding: 14,
    marginBottom: 14,
  },
  summaryTitle: { color: COLORS.white, fontSize: 16, fontFamily: "SpaceMono-Bold" },
  summarySub: { color: COLORS.gray300, fontSize: 11, fontFamily: "SpaceGrotesk-Regular", marginTop: 4, marginBottom: 10 },

  // Search
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    backgroundColor: COLORS.black,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
  },
  searchInput: {
    flex: 1,
    color: COLORS.white,
    padding: 10,
    fontFamily: "SpaceGrotesk-Regular",
    fontSize: 13,
  },
  clearBtn: { padding: 10 },
  clearBtnText: { color: COLORS.gray300, fontSize: 16 },

  // KK row
  kkRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  kkId: { width: 52, color: COLORS.warning, fontFamily: "SpaceMono-Bold", fontSize: 10 },
  kkInfo: { flex: 1 },
  kkName: { color: COLORS.white, fontFamily: "SpaceGrotesk-Medium", fontSize: 13 },
  kkMeta: { flexDirection: "row", alignItems: "center", marginTop: 3, flexWrap: "wrap", gap: 4 },
  rtBadge: {
    backgroundColor: "rgba(255,255,0,0.15)",
    borderWidth: 1,
    borderColor: COLORS.warning,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  rtBadgeText: { color: COLORS.warning, fontSize: 10, fontFamily: "SpaceMono-Bold" },
  kkAddress: { color: COLORS.gray300, fontFamily: "SpaceGrotesk-Regular", fontSize: 11 },
  kkActions: { flexDirection: "row", gap: 4 },
  editBtn: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 6,
    padding: 6,
    marginLeft: 4,
  },
  editBtnText: { fontSize: 14 },
  deleteBtn: {
    backgroundColor: "rgba(255,0,0,0.15)",
    borderRadius: 6,
    padding: 6,
  },
  deleteBtnText: { fontSize: 14 },
  emptyText: { color: COLORS.gray300, textAlign: "center", paddingVertical: 16, fontFamily: "SpaceGrotesk-Regular" },

  // Pagination
  pagination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.15)",
  },
  pageBtn: {
    borderWidth: 1,
    borderColor: COLORS.white,
    borderRadius: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  pageBtnDisabled: { borderColor: COLORS.gray400, opacity: 0.4 },
  pageBtnText: { color: COLORS.white, fontFamily: "SpaceMono-Bold", fontSize: 11 },
  pageInfo: { color: COLORS.white, fontFamily: "SpaceMono-Bold", fontSize: 12 },
  pageTotal: { color: COLORS.gray300, fontFamily: "SpaceGrotesk-Regular", fontSize: 11 },

  // Buttons
  primaryBtn: { backgroundColor: COLORS.white, borderRadius: 8, padding: 15, alignItems: "center", marginBottom: 12 },
  primaryBtnText: { color: COLORS.black, fontFamily: "SpaceMono-Bold", fontSize: 14, letterSpacing: 2 },
  pdfBtn: { backgroundColor: COLORS.success, borderRadius: 8, padding: 15, alignItems: "center" },
  pdfBtnText: { color: COLORS.black, fontFamily: "SpaceMono-Bold", fontSize: 14, letterSpacing: 2 },
  disabled: { opacity: 0.6 },
  sectionLocked: { borderColor: COLORS.warning, backgroundColor: 'rgba(255,255,0,0.04)' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  lockBadge: { backgroundColor: 'rgba(255,255,0,0.15)', borderWidth: 1, borderColor: COLORS.warning, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3 },
  lockBadgeText: { color: COLORS.warning, fontFamily: 'SpaceMono-Bold', fontSize: 10, letterSpacing: 1 },
  lockedInput: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: COLORS.gray400, borderRadius: 8, padding: 12, marginBottom: 10 },
  lockedInputText: { color: COLORS.white, fontFamily: 'SpaceGrotesk-Medium', fontSize: 15 },
  warningBox: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: 'rgba(255,200,0,0.08)', borderWidth: 1, borderColor: 'rgba(255,200,0,0.4)', borderRadius: 8, padding: 10, gap: 8 },
  warningIcon: { fontSize: 14, marginTop: 1 },
  warningText: { flex: 1, color: '#FFCC00', fontFamily: 'SpaceGrotesk-Regular', fontSize: 11, lineHeight: 17 },
  infoBox: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 8, padding: 10, gap: 8 },
  infoText: { flex: 1, color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Regular', fontSize: 11, lineHeight: 17 },
  infoTextBold: { color: COLORS.white, fontFamily: 'SpaceGrotesk-Medium' },

  // Edit Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "center", padding: 20 },
  modalContent: {
    backgroundColor: COLORS.gray500,
    borderRadius: 12,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.white,
  },
  modalTitle: { color: COLORS.white, fontFamily: "SpaceMono-Bold", fontSize: 18, marginBottom: 4 },
  modalId: { color: COLORS.warning, fontFamily: "SpaceMono-Bold", fontSize: 12, marginBottom: 16 },
  modalLabel: { color: COLORS.gray300, fontFamily: "SpaceGrotesk-Regular", fontSize: 12, marginBottom: 4 },
  modalInput: {
    backgroundColor: COLORS.black,
    color: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    borderRadius: 8,
    padding: 12,
    fontFamily: "SpaceGrotesk-Regular",
    marginBottom: 12,
  },
  modalBtns: { flexDirection: "row", gap: 10, marginTop: 4 },
  modalCancelBtn: { flex: 1, borderWidth: 1, borderColor: COLORS.gray300, borderRadius: 8, padding: 12, alignItems: "center" },
  modalCancelText: { color: COLORS.gray300, fontFamily: "SpaceMono-Bold", fontSize: 12 },
  modalSaveBtn: { flex: 1, backgroundColor: COLORS.white, borderRadius: 8, padding: 12, alignItems: "center" },
  modalSaveText: { color: COLORS.black, fontFamily: "SpaceMono-Bold", fontSize: 12 },
});