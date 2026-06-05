import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  TextInput, Alert, ScrollView, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { databaseService } from '../../services/database';
import { COLORS } from '../../constants/Colors';

export default function NotesScreen() {
  const [kkList, setKkList] = useState<any[]>([]);
  const [filteredKKList, setFilteredKKList] = useState<any[]>([]);
  const [selectedKK, setSelectedKK] = useState<any>(null);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // SEARCH STATE
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  useFocusEffect(
    useCallback(() => { loadData(); }, [])
  );

  const loadData = async () => {
    try {
      setLoading(true);
      const kk = await databaseService.getAllKK();
      setKkList(kk);
      setFilteredKKList(kk);
      
      const activeNotes = await databaseService.getActiveEmptyNotes();
      const notesWithNames = activeNotes.map((note) => {
        const kkData = kk.find((k) => k.id === note.kkId);
        return { ...note, namaKK: kkData?.nama || 'Unknown', alamatKK: kkData?.alamat || 'Unknown' };
      });
      setNotes(notesWithNames);
    } catch (error) {
      Alert.alert('Error', 'Gagal memuat data');
    } finally {
      setLoading(false);
    }
  };

  // FILTER KK berdasarkan search
  const handleSearch = (text: string) => {
    setSearchQuery(text);
    if (text.trim() === '') {
      setFilteredKKList(kkList);
    } else {
      const filtered = kkList.filter(
        (kk) =>
          kk.nama.toLowerCase().includes(text.toLowerCase()) ||
          kk.alamat.toLowerCase().includes(text.toLowerCase()) ||
          kk.id.toLowerCase().includes(text.toLowerCase())
      );
      setFilteredKKList(filtered);
    }
  };

  const handleAddNote = async () => {
    if (!selectedKK) { Alert.alert('Error', 'Pilih Kepala Keluarga!'); return; }
    if (!description.trim()) { Alert.alert('Error', 'Isi alasan rumah kosong!'); return; }
    try {
      const user = await AsyncStorage.getItem('jimpitanUser');
      await databaseService.addEmptyNote({
        kkId: selectedKK.id, description: description.trim(), reportedBy: user || 'Petugas',
      });
      Alert.alert('Sukses', 'Catatan berhasil ditambahkan!');
      setSelectedKK(null); setDescription(''); setShowForm(false);
      setSearchQuery(''); setFilteredKKList(kkList);
      loadData();
    } catch (error) {
      Alert.alert('Error', 'Gagal menambahkan catatan');
    }
  };

  const handleResolve = async (noteId: string) => {
    Alert.alert('Konfirmasi', 'Tandai rumah ini sudah tidak kosong?', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Ya, Selesai', onPress: async () => {
        try {
          await databaseService.resolveEmptyNote(noteId);
          Alert.alert('Sukses', 'Catatan berhasil diselesaikan!');
          loadData();
        } catch (error) {
          Alert.alert('Error', 'Gagal menyelesaikan catatan');
        }
      }},
    ]);
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return '';
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      return date.toLocaleDateString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
      });
    } catch { return ''; }
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <TouchableOpacity style={styles.addButton} onPress={() => setShowForm(!showForm)}>
        <Text style={styles.addButtonText}>
          {showForm ? '✕ TUTUP FORM' : '+ TAMBAH CATATAN KOSONG'}
        </Text>
      </TouchableOpacity>

      {showForm && (
        <View style={styles.formContainer}>
          <Text style={styles.formTitle}>Tambah Catatan Rumah Kosong</Text>
          
          {/* SEARCH BAR */}
          <Text style={styles.label}>Cari Kepala Keluarga</Text>
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="🔍 Cari nama"
              placeholderTextColor={COLORS.gray400}
              value={searchQuery}
              onChangeText={handleSearch}
            />
            {searchQuery !== '' && (
              <TouchableOpacity 
                style={styles.clearSearch}
                onPress={() => {
                  setSearchQuery('');
                  setFilteredKKList(kkList);
                }}
              >
                <Text style={styles.clearSearchText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
          
          {/* RESULT COUNT */}
          {searchQuery !== '' && (
            <Text style={styles.searchResultCount}>
              Ditemukan: {filteredKKList.length} KK
            </Text>
          )}
          
          {/* KK LIST */}
          <Text style={styles.label}>Pilih Kepala Keluarga</Text>
          <ScrollView horizontal style={styles.kkScrollView} showsHorizontalScrollIndicator={false}>
            {filteredKKList.length === 0 ? (
              <View style={styles.noResult}>
                <Text style={styles.noResultText}>Tidak ditemukan</Text>
              </View>
            ) : (
              filteredKKList.map((kk) => (
                <TouchableOpacity
                  key={kk.id}
                  style={[styles.kkChip, selectedKK?.id === kk.id && styles.kkChipActive]}
                  onPress={() => setSelectedKK(kk)}
                >
                  <Text style={[styles.kkChipText, selectedKK?.id === kk.id && styles.kkChipTextActive]}>
                    {kk.nama}
                  </Text>
                  <Text style={[styles.kkChipAddress, selectedKK?.id === kk.id && styles.kkChipTextActive]}>
                    {kk.alamat}
                  </Text>
                  <Text style={[styles.kkChipId, selectedKK?.id === kk.id && styles.kkChipTextActive]}>
                    {kk.id}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
          
          <Text style={styles.label}>Alasan Kosong</Text>
          <TextInput
            style={styles.textArea}
            placeholder="ketik"
            placeholderTextColor={COLORS.gray400}
            multiline numberOfLines={4} textAlignVertical="top"
            value={description} onChangeText={setDescription}
          />
          <TouchableOpacity style={styles.saveButton} onPress={handleAddNote}>
            <Text style={styles.saveButtonText}>SIMPAN CATATAN</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.notesContainer}>
        <Text style={styles.sectionTitle}>Daftar Rumah Kosong Aktif</Text>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.white} style={{ marginTop: 30 }} />
        ) : notes.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>🏠</Text>
            <Text style={styles.emptyText}>Tidak ada catatan rumah kosong</Text>
            <Text style={styles.emptySubtext}>Semua rumah terpantau aktif</Text>
          </View>
        ) : (
          notes.map((note) => (
            <View key={note.id} style={styles.noteCard}>
              <View style={styles.noteHeader}>
                <View style={styles.noteHeaderLeft}>
                  <Text style={styles.noteName}>{note.namaKK}</Text>
                  <Text style={styles.noteAddress}>{note.alamatKK}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <View style={styles.statusDot} />
                  <Text style={styles.statusText}>AKTIF</Text>
                </View>
              </View>
              <View style={styles.divider} />
              <Text style={styles.noteDescription}>{note.description}</Text>
              <View style={styles.noteFooter}>
                <Text style={styles.noteMeta}>Dilaporkan: {note.reportedBy || 'Petugas'}</Text>
                <Text style={styles.noteMeta}>{formatDate(note.timestamp)}</Text>
              </View>
              <TouchableOpacity style={styles.resolveButton} onPress={() => handleResolve(note.id)}>
                <Text style={styles.resolveButtonText}>TANDAI SELESAI</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  addButton: { backgroundColor: COLORS.white, margin: 15, padding: 15, alignItems: 'center', borderRadius: 8 },
  addButtonText: { fontFamily: 'SpaceMono-Bold', fontSize: 14, color: COLORS.black, letterSpacing: 2 },
  formContainer: {
    backgroundColor: COLORS.gray500, margin: 15, marginTop: 0, padding: 20,
    borderWidth: 2, borderColor: COLORS.white, borderRadius: 8,
  },
  formTitle: { fontSize: 18, fontFamily: 'SpaceMono-Bold', color: COLORS.white, marginBottom: 20, letterSpacing: 1 },
  label: { fontSize: 12, color: COLORS.gray300, marginBottom: 10, letterSpacing: 1, fontFamily: 'SpaceGrotesk-Regular' },
  
  // SEARCH
  searchContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.black, borderWidth: 1, borderColor: COLORS.white,
    borderRadius: 8, marginBottom: 10,
  },
  searchInput: {
    flex: 1, padding: 12, color: COLORS.white, fontSize: 13,
    fontFamily: 'SpaceGrotesk-Regular',
  },
  clearSearch: {
    padding: 10, marginRight: 5,
  },
  clearSearchText: {
    color: COLORS.gray400, fontSize: 14, fontFamily: 'SpaceMono-Bold',
  },
  searchResultCount: {
    fontSize: 10, color: COLORS.success, fontFamily: 'SpaceGrotesk-Regular',
    marginBottom: 10, marginTop: -5,
  },
  noResult: {
    padding: 15, alignItems: 'center', justifyContent: 'center',
  },
  noResultText: {
    color: COLORS.gray400, fontSize: 12, fontFamily: 'SpaceGrotesk-Regular',
  },
  
  kkScrollView: { maxHeight: 120, marginBottom: 20 },
  kkChip: {
    backgroundColor: COLORS.black, padding: 12, marginRight: 10,
    borderWidth: 1, borderColor: COLORS.white, borderRadius: 8, minWidth: 110, alignItems: 'center',
  },
  kkChipActive: { backgroundColor: COLORS.white },
  kkChipText: { fontSize: 12, fontFamily: 'SpaceMono-Bold', color: COLORS.white, marginBottom: 3 },
  kkChipAddress: { fontSize: 10, color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Regular' },
  kkChipId: { fontSize: 9, color: COLORS.gray400, fontFamily: 'SpaceMono-Regular', marginTop: 2 },
  kkChipTextActive: { color: COLORS.black },
  textArea: {
    backgroundColor: COLORS.black, borderWidth: 1, borderColor: COLORS.white,
    borderRadius: 8, padding: 15, color: COLORS.white, fontSize: 14,
    minHeight: 100, marginBottom: 20, fontFamily: 'SpaceGrotesk-Regular',
  },
  saveButton: { backgroundColor: COLORS.white, padding: 15, alignItems: 'center', borderRadius: 8 },
  saveButtonText: { fontFamily: 'SpaceMono-Bold', fontSize: 14, color: COLORS.black, letterSpacing: 2 },
  notesContainer: { padding: 15, paddingTop: 0 },
  sectionTitle: { fontSize: 18, fontFamily: 'SpaceMono-Bold', color: COLORS.white, marginBottom: 15, letterSpacing: 1 },
  emptyContainer: { alignItems: 'center', padding: 40 },
  emptyIcon: { fontSize: 60, marginBottom: 15 },
  emptyText: { fontSize: 16, color: COLORS.gray300, marginBottom: 5, fontFamily: 'SpaceGrotesk-Medium' },
  emptySubtext: { fontSize: 12, color: COLORS.gray400, fontFamily: 'SpaceGrotesk-Regular' },
  noteCard: {
    backgroundColor: COLORS.gray500, padding: 15, borderWidth: 1,
    borderColor: COLORS.white, borderRadius: 8, marginBottom: 10,
  },
  noteHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  noteHeaderLeft: { flex: 1 },
  noteName: { fontSize: 16, fontFamily: 'SpaceMono-Bold', color: COLORS.white, marginBottom: 3 },
  noteAddress: { fontSize: 12, color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Regular' },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.black,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: COLORS.error,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.error, marginRight: 5 },
  statusText: { fontSize: 9, fontFamily: 'SpaceMono-Bold', color: COLORS.error, letterSpacing: 1 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginBottom: 10 },
  noteDescription: { fontSize: 14, color: COLORS.white, marginBottom: 10, lineHeight: 20, fontFamily: 'SpaceGrotesk-Regular' },
  noteFooter: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  noteMeta: { fontSize: 10, color: COLORS.gray400, fontFamily: 'SpaceGrotesk-Light' },
  resolveButton: { borderWidth: 1, borderColor: COLORS.success, paddingVertical: 10, alignItems: 'center', borderRadius: 6 },
  resolveButtonText: { fontSize: 12, fontFamily: 'SpaceMono-Bold', color: COLORS.success, letterSpacing: 1 },
});