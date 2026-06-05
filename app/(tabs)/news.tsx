import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  FlatList, Alert, Image, ActivityIndicator, ScrollView,
  KeyboardAvoidingView, Platform, Dimensions, Linking,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { databaseService } from '../../services/database';
import { uploadImage } from '../../services/storage';
import { COLORS, MONTHS } from '../../constants/Colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_IMAGE_HEIGHT = 220;

export default function NewsScreen() {
  const [allBerita, setAllBerita] = useState<any[]>([]);
  const [filteredBerita, setFilteredBerita] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [judul, setJudul] = useState('');
  const [konten, setKonten] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const years = Array.from({ length: 7 }, (_, i) => currentYear - 3 + i);

  useFocusEffect(
    useCallback(() => {
      loadBerita();
    }, [])
  );

  useEffect(() => {
    filterBerita();
  }, [allBerita, selectedMonth, selectedYear]);

  const loadBerita = async () => {
    setLoading(true);
    try {
      const data = await databaseService.getAllBerita();
      setAllBerita(data);
    } catch (error) {
      console.error('Error loading berita:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterBerita = () => {
    const filtered = allBerita.filter(item => {
      try {
        const date = item.timestamp?.toDate
          ? item.timestamp.toDate()
          : new Date(item.timestamp?.seconds * 1000);
        return date.getMonth() === selectedMonth && date.getFullYear() === selectedYear;
      } catch {
        return false;
      }
    });
    setFilteredBerita(filtered);
  };

  // ✅ FIX: pickImage dengan proper permission handling
  const pickImage = async () => {
    try {
      const { status, canAskAgain } = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (status !== 'granted') {
        if (!canAskAgain) {
          Alert.alert(
            'Izin Diperlukan',
            'Akses foto diblokir. Buka Settings > Apps > E-Jimpitan > Permissions > Files and media > Allow',
            [
              { text: 'Batal', style: 'cancel' },
              { text: 'Buka Settings', onPress: () => Linking.openSettings() },
            ]
          );
        } else {
          Alert.alert('Izin Diperlukan', 'Aplikasi butuh akses galeri untuk upload foto.');
        }
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: false,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('pickImage error:', error);
      Alert.alert('Error', 'Gagal membuka galeri. Coba lagi.');
    }
  };

// ✅ PERBAIKAN takePhoto
const takePhoto = async () => {
  try {
    // Step 1: Cek permission kamera dulu
    const cameraPermission = await ImagePicker.getCameraPermissionsAsync();
    
    let finalStatus = cameraPermission.status;

    // Step 2: Request hanya jika belum granted
    if (finalStatus !== 'granted') {
      const { status, canAskAgain } = await ImagePicker.requestCameraPermissionsAsync();
      finalStatus = status;

      if (finalStatus !== 'granted') {
        if (!canAskAgain) {
          Alert.alert(
            'Izin Kamera Diblokir',
            'Akses kamera diblokir. Buka Settings > Apps > E-Jimpitan > Permissions > Camera > Allow',
            [
              { text: 'Batal', style: 'cancel' },
              { text: 'Buka Settings', onPress: () => Linking.openSettings() },
            ]
          );
        } else {
          Alert.alert('Izin Diperlukan', 'Aplikasi butuh akses kamera untuk foto berita.');
        }
        return;
      }
    }

    // Step 3: Launch kamera — TANPA mediaTypes (ini untuk ImagePicker galeri, bukan kamera)
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      allowsEditing: false,
      // ❌ JANGAN tambahkan mediaTypes di sini
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setImageUri(result.assets[0].uri);
    }
  } catch (error: any) {
    console.error('takePhoto error:', error);
    // Tampilkan pesan error yang lebih spesifik
    const msg = error?.message || 'Gagal membuka kamera.';
    Alert.alert('Error Kamera', `${msg}\n\nSilakan Coba Lagi.`);
  }
};

  const handleSubmit = async () => {
    if (!judul.trim()) { Alert.alert('Error', 'Judul harus diisi!'); return; }
    if (!konten.trim()) { Alert.alert('Error', 'Konten harus diisi!'); return; }

    setUploading(true);
    try {
      const user = await AsyncStorage.getItem('jimpitanUser');
      let imageUrl = '';

      if (imageUri) {
        try {
          imageUrl = await uploadImage(imageUri);
        } catch (uploadError) {
          console.error('Upload image failed:', uploadError);
          Alert.alert(
            'Upload Foto Gagal',
            'Berita akan diposting tanpa foto. Lanjutkan?',
            [
              { text: 'Batal', style: 'cancel', onPress: () => setUploading(false) },
              {
                text: 'Lanjutkan',
                onPress: async () => {
                  await databaseService.addBerita({
                    judul: judul.trim(), konten: konten.trim(),
                    imageUrl: '', uploadedBy: user || 'Petugas',
                  });
                  Alert.alert('Sukses', 'Berita berhasil diposting tanpa foto!');
                  setJudul(''); setKonten(''); setImageUri(null); setShowForm(false);
                  loadBerita();
                  setUploading(false);
                }
              },
            ]
          );
          return;
        }
      }

      await databaseService.addBerita({
        judul: judul.trim(), konten: konten.trim(),
        imageUrl, uploadedBy: user || 'Petugas',
      });

      Alert.alert('Sukses', 'Berita berhasil diposting! 🎉');
      setJudul(''); setKonten(''); setImageUri(null); setShowForm(false);
      loadBerita();
    } catch (error) {
      console.error('handleSubmit error:', error);
      Alert.alert('Error', 'Gagal memposting berita. Coba lagi.');
    } finally {
      setUploading(false);
    }
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return '';
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp.seconds * 1000);
      return date.toLocaleDateString('id-ID', {
        day: 'numeric', month: 'long', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });
    } catch { return ''; }
  };

  const goToCurrentPeriod = () => {
    setSelectedMonth(currentMonth);
    setSelectedYear(currentYear);
  };

  const isCurrentPeriod = selectedMonth === currentMonth && selectedYear === currentYear;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.addBtn}
        onPress={() => {
          setShowForm(!showForm);
          if (showForm) { setJudul(''); setKonten(''); setImageUri(null); }
        }}
      >
        <Text style={styles.addBtnText}>
          {showForm ? '✕ TUTUP FORM' : '📝 TULIS BERITA'}
        </Text>
      </TouchableOpacity>

      {/* Filter Periode */}
      <View style={styles.filterContainer}>
        <View style={styles.filterHeader}>
          <Text style={styles.filterTitle}>📅 Filter Periode</Text>
          {!isCurrentPeriod && (
            <TouchableOpacity onPress={goToCurrentPeriod} style={styles.currentBtn}>
              <Text style={styles.currentBtnText}>Sekarang</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal showsHorizontalScrollIndicator={false}
          style={styles.yearScroll} contentContainerStyle={styles.scrollContent}
        >
          {years.map((year) => (
            <TouchableOpacity
              key={year}
              style={[styles.yearChip, year === selectedYear && styles.yearChipActive]}
              onPress={() => setSelectedYear(year)}
            >
              <Text style={[styles.yearText, year === selectedYear && styles.yearTextActive]}>
                {year}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView
          horizontal showsHorizontalScrollIndicator={false}
          style={styles.monthScroll} contentContainerStyle={styles.scrollContent}
        >
          {MONTHS.map((month, index) => (
            <TouchableOpacity
              key={month}
              style={[
                styles.monthChip,
                index === selectedMonth && styles.monthChipActive,
                index === currentMonth && selectedYear === currentYear && styles.monthChipNow
              ]}
              onPress={() => setSelectedMonth(index)}
            >
              <Text style={[styles.monthText, index === selectedMonth && styles.monthTextActive]}>
                {month.substring(0, 3)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={styles.resultInfo}>
          📰 {filteredBerita.length} berita • {MONTHS[selectedMonth]} {selectedYear}
        </Text>
      </View>

      {/* Form */}
      {showForm && (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.formWrapper}
        >
          <ScrollView
            style={styles.formScroll}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.formContent}
          >
            <Text style={styles.label}>📝 Judul Berita</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: Perbaikan Poskamling"
              placeholderTextColor={COLORS.gray400}
              value={judul}
              onChangeText={setJudul}
            />

            <Text style={styles.label}>📄 Isi Berita</Text>
            <TextInput
              style={styles.textArea}
              placeholder="Jelaskan detail penggunaan dana..."
              placeholderTextColor={COLORS.gray400}
              multiline numberOfLines={5} textAlignVertical="top"
              value={konten} onChangeText={setKonten}
            />

            <Text style={styles.label}>📸 Foto (opsional)</Text>
            {imageUri ? (
              <View style={styles.previewBox}>
                <Image
                  source={{ uri: imageUri }}
                  style={styles.previewImage}
                  resizeMode="cover"
                />
                <TouchableOpacity style={styles.removeBtn} onPress={() => setImageUri(null)}>
                  <Text style={styles.removeBtnText}>✕ Hapus Foto</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.imageBtnRow}>
                <TouchableOpacity style={styles.imageBtn} onPress={takePhoto}>
                  <Text style={styles.imageBtnIcon}>📷</Text>
                  <Text style={styles.imageBtnLabel}>Kamera</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.imageBtn} onPress={pickImage}>
                  <Text style={styles.imageBtnIcon}>🖼️</Text>
                  <Text style={styles.imageBtnLabel}>Galeri</Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, uploading && styles.submitBtnDisabled]}
              onPress={handleSubmit} disabled={uploading} activeOpacity={0.8}
            >
              {uploading ? (
                <View style={styles.uploadingRow}>
                  <ActivityIndicator size="small" color={COLORS.black} />
                  <Text style={styles.submitBtnText}>MENGUPLOAD...</Text>
                </View>
              ) : (
                <Text style={styles.submitBtnText}>📤 POSTING BERITA</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* List Berita */}
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.white} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={filteredBerita}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{item.judul}</Text>
              {item.imageUrl ? (
                <View style={styles.cardImageContainer}>
                  <Image
                    source={{ uri: item.imageUrl }}
                    style={styles.cardImage}
                    resizeMode="cover"
                  />
                </View>
              ) : null}
              <Text style={styles.cardContent}>{item.konten}</Text>
              <View style={styles.cardFooter}>
                <Text style={styles.cardAuthor}>👤 {item.uploadedBy || 'Petugas'}</Text>
                <Text style={styles.cardDate}>{formatDate(item.timestamp)}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>📭</Text>
              <Text style={styles.emptyText}>Tidak ada berita</Text>
              <Text style={styles.emptySub}>
                {isCurrentPeriod ? 'Tekan "TULIS BERITA" untuk posting' : 'Coba pilih periode lain'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  addBtn: {
    backgroundColor: COLORS.white, marginHorizontal: 15, marginTop: 15, marginBottom: 8,
    padding: 14, alignItems: 'center', borderRadius: 10,
  },
  addBtnText: {
    fontFamily: 'SpaceMono-Bold', fontSize: 14, color: COLORS.black, letterSpacing: 2,
  },
  filterContainer: {
    marginHorizontal: 15, marginBottom: 8, padding: 14,
    backgroundColor: COLORS.gray500, borderRadius: 12, borderWidth: 1, borderColor: COLORS.white,
  },
  filterHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10,
  },
  filterTitle: {
    color: COLORS.white, fontSize: 13, fontFamily: 'SpaceMono-Bold', letterSpacing: 1,
  },
  currentBtn: {
    backgroundColor: COLORS.success, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12,
  },
  currentBtnText: { color: COLORS.black, fontSize: 10, fontFamily: 'SpaceMono-Bold' },
  yearScroll: { marginBottom: 8 },
  monthScroll: { marginBottom: 8 },
  scrollContent: { gap: 8, paddingRight: 10 },
  yearChip: {
    paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: COLORS.gray300,
  },
  yearChipActive: { backgroundColor: COLORS.white, borderColor: COLORS.white },
  yearText: { color: COLORS.gray300, fontFamily: 'SpaceMono-Bold', fontSize: 14 },
  yearTextActive: { color: COLORS.black, fontSize: 16 },
  monthChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.gray300,
  },
  monthChipActive: { backgroundColor: COLORS.white, borderColor: COLORS.white },
  monthChipNow: { borderColor: COLORS.success, borderWidth: 2 },
  monthText: { color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Medium', fontSize: 11 },
  monthTextActive: { color: COLORS.black, fontFamily: 'SpaceGrotesk-Bold' },
  resultInfo: {
    color: COLORS.success, fontSize: 10, textAlign: 'center', marginTop: 4,
    fontFamily: 'SpaceMono-Regular', letterSpacing: 1,
  },
  formWrapper: { maxHeight: 420, marginHorizontal: 15, marginBottom: 8 },
  formScroll: {
    backgroundColor: COLORS.gray500, borderRadius: 12,
    borderWidth: 2, borderColor: COLORS.white,
  },
  formContent: { padding: 18, paddingBottom: 24 },
  label: {
    fontSize: 12, color: COLORS.gray300, marginBottom: 8,
    fontFamily: 'SpaceGrotesk-Medium', letterSpacing: 1,
  },
  input: {
    backgroundColor: COLORS.black, borderWidth: 1, borderColor: COLORS.white,
    borderRadius: 8, padding: 14, color: COLORS.white, fontSize: 14,
    fontFamily: 'SpaceGrotesk-Regular', marginBottom: 14,
  },
  textArea: {
    backgroundColor: COLORS.black, borderWidth: 1, borderColor: COLORS.white,
    borderRadius: 8, padding: 14, color: COLORS.white, fontSize: 14,
    minHeight: 90, fontFamily: 'SpaceGrotesk-Regular', marginBottom: 14,
  },
  imageBtnRow: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  imageBtn: {
    flex: 1, backgroundColor: COLORS.black, padding: 18, borderRadius: 10,
    alignItems: 'center', borderWidth: 1, borderColor: COLORS.white, gap: 8,
  },
  imageBtnIcon: { fontSize: 28 },
  imageBtnLabel: { color: COLORS.white, fontFamily: 'SpaceMono-Regular', fontSize: 11 },
  previewBox: { marginBottom: 18, alignItems: 'center' },
  previewImage: {
    width: '100%', height: 180, borderRadius: 10,
    borderWidth: 2, borderColor: COLORS.white, backgroundColor: COLORS.black, marginBottom: 8,
  },
  removeBtn: { paddingVertical: 6, paddingHorizontal: 16, backgroundColor: COLORS.error, borderRadius: 6 },
  removeBtnText: { color: COLORS.white, fontFamily: 'SpaceMono-Bold', fontSize: 11 },
  submitBtn: {
    backgroundColor: COLORS.success, padding: 16, borderRadius: 10, alignItems: 'center', marginTop: 4,
  },
  submitBtnDisabled: { opacity: 0.6 },
  uploadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  submitBtnText: { color: COLORS.black, fontFamily: 'SpaceMono-Bold', fontSize: 15, letterSpacing: 2 },
  listContent: { padding: 15, paddingTop: 5, paddingBottom: 30 },
  card: {
    backgroundColor: COLORS.gray500, borderRadius: 12, padding: 16,
    marginBottom: 14, borderWidth: 1, borderColor: COLORS.white,
  },
  cardTitle: {
    fontSize: 18, fontFamily: 'SpaceMono-Bold', color: COLORS.white,
    marginBottom: 12, letterSpacing: 1,
  },
  cardImageContainer: {
    width: '100%', height: CARD_IMAGE_HEIGHT, borderRadius: 10,
    overflow: 'hidden', marginBottom: 12, backgroundColor: COLORS.black,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  cardImage: { width: '100%', height: '100%' },
  cardContent: {
    fontSize: 14, color: COLORS.gray200, lineHeight: 22,
    fontFamily: 'SpaceGrotesk-Regular', marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: 10,
  },
  cardAuthor: { fontSize: 11, color: COLORS.gray300, fontFamily: 'SpaceMono-Regular' },
  cardDate: { fontSize: 10, color: COLORS.gray400, fontFamily: 'SpaceGrotesk-Regular' },
  emptyBox: { alignItems: 'center', padding: 40 },
  emptyIcon: { fontSize: 50, marginBottom: 10 },
  emptyText: { fontSize: 16, color: COLORS.gray400, fontFamily: 'SpaceGrotesk-Medium', marginBottom: 4 },
  emptySub: { fontSize: 12, color: COLORS.gray500, fontFamily: 'SpaceGrotesk-Regular', textAlign: 'center' },
});