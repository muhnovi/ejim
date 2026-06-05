import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  Modal, FlatList, Alert, ActivityIndicator, ScrollView, TextInput,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc } from 'firebase/firestore';
import { databaseService } from '../services/database';
import { db } from '../services/firebase';
import { auth } from '../utils/auth';
import { COLORS, MONTHS } from '../constants/Colors';

// ==========================================
// TIMEZONE WIB
// ==========================================
const getNowWIB = () => {
  const now = new Date();
  const wibOffset = 7 * 60;
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + wibOffset * 60000);
};

const toDateStrWIB = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// ==========================================
// AMBIL NOMINAL DARI FIRESTORE
// ==========================================
const getNominalIuran = async (): Promise<number> => {
  try {
    const desaId = auth.desaId;
    if (!desaId) return 500;
    
    const desaRef = doc(db, 'desa', desaId);
    const desaSnap = await getDoc(desaRef);
    
    if (desaSnap.exists()) {
      const data = desaSnap.data();
      return data.nominalIuran || 500;
    }
    return 500;
  } catch (error) {
    console.error('Error getting nominal:', error);
    return 500;
  }
};

// ==========================================
// LOGIKA PERIODE
// ==========================================
const getPeriodStart = (offset: number = 0): Date => {
  const now = getNowWIB();
  const day = now.getDate();
  const month = now.getMonth();
  const year = now.getFullYear();

  let currentPeriodInMonth: number;
  if (day <= 7) currentPeriodInMonth = 0;
  else if (day <= 14) currentPeriodInMonth = 1;
  else if (day <= 21) currentPeriodInMonth = 2;
  else currentPeriodInMonth = 3;

  const totalCurrentPeriod = year * 48 + month * 4 + currentPeriodInMonth;
  const totalTargetPeriod = totalCurrentPeriod + offset;

  const targetPeriodInMonth = ((totalTargetPeriod % 4) + 4) % 4;
  const totalMonths = Math.floor((totalTargetPeriod - targetPeriodInMonth) / 4);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  const startDays = [1, 8, 15, 22];
  const startDay = startDays[targetPeriodInMonth];

  return new Date(targetYear, targetMonth, startDay, 0, 0, 0, 0);
};

const getPeriodDates = (offset: number = 0): Date[] => {
  const start = getPeriodStart(offset);
  const year = start.getFullYear();
  const month = start.getMonth();
  const startDay = start.getDate();

  let endDay: number;
  if (startDay === 1) endDay = 7;
  else if (startDay === 8) endDay = 14;
  else if (startDay === 15) endDay = 21;
  else endDay = new Date(year, month + 1, 0).getDate();

  const dates: Date[] = [];
  for (let d = startDay; d <= endDay; d++) {
    dates.push(new Date(year, month, d, 0, 0, 0, 0));
  }
  return dates;
};

// ==========================================
// TYPES
// ==========================================
type DayStatus = 'scanned' | 'empty' | 'future' | 'unscanned';

type PeriodDay = {
  dateStr: string;
  dayName: string;
  dayNumber: number;
  monthName: string;
  isToday: boolean;
  isFuture: boolean;
  status: DayStatus;
};

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [scanResult, setScanResult] = useState<{ success: boolean; message: string } | null>(null);
  const [kkList, setKkList] = useState<any[]>([]);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualSearch, setManualSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [loadingText, setLoadingText] = useState('Tunggu sebentar...');

  const [showDateModal, setShowDateModal] = useState(false);
  const [currentKK, setCurrentKK] = useState<any>(null);
  const [periodDays, setPeriodDays] = useState<PeriodDay[]>([]);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [loadingPeriod, setLoadingPeriod] = useState(false);
  const [periodOffset, setPeriodOffset] = useState(0);
  const [periodLabel, setPeriodLabel] = useState('');
  const [periodRange, setPeriodRange] = useState('');

  const [nominalPerHari, setNominalPerHari] = useState(500);

  const currentKKRef = useRef<any>(null);
  const selectedDatesRef = useRef<string[]>([]);
  const periodOffsetRef = useRef(0);

  useEffect(() => { currentKKRef.current = currentKK; }, [currentKK]);
  useEffect(() => { selectedDatesRef.current = selectedDates; }, [selectedDates]);
  useEffect(() => { periodOffsetRef.current = periodOffset; }, [periodOffset]);

  // ✅ FIX: Load KK list setiap screen focus
  useFocusEffect(
    useCallback(() => {
      loadKKList();
      setScanned(false);
      setScanResult(null);
    }, [])
  );

  useEffect(() => {
    if (loading) {
      const texts = [
        'Tunggu sebentar.', 'Tunggu sebentar..', 'Tunggu sebentar...',
        'Menyimpan data.', 'Menyimpan data..', 'Menyimpan data...',
        'Hampir selesai.', 'Hampir selesai..', 'Hampir selesai...',
      ];
      let i = 0;
      const interval = setInterval(() => {
        setLoadingText(texts[i % texts.length]);
        i++;
      }, 500);
      return () => clearInterval(interval);
    }
  }, [loading]);

  // ✅ FIX: loadKKList dengan getNominalIuran
  const loadKKList = async () => {
    try {
      console.log('🔍 [Scanner] Loading KK...');
      console.log('  desaId:', auth.desaId);
      
      const [kk, nominal] = await Promise.all([
        databaseService.getAllKK(),
        getNominalIuran(),
      ]);
      
      console.log('📊 [Scanner] KK loaded:', kk.length);
      console.log('💰 [Scanner] Nominal:', nominal);
      
      setKkList(kk);
      setNominalPerHari(nominal);
      
      if (kk.length === 0) {
        Alert.alert(
          'Belum Ada Data KK',
          'Silakan setup KK terlebih dahulu di menu Setup KK.',
          [{ text: 'OK', onPress: () => router.back() }]
        );
      }
    } catch (error: any) {
      console.error('❌ [Scanner] Error:', error);
      Alert.alert('Error', 'Gagal memuat data KK. ' + (error.message || ''));
    }
  };

  const loadPeriodStatus = async (kkId: string, offset: number) => {
    setLoadingPeriod(true);
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const todayStr = toDateStrWIB(getNowWIB());
    const dates = getPeriodDates(offset);

    const firstDate = dates[0];
    const lastDate = dates[dates.length - 1];
    setPeriodLabel(`${MONTHS[firstDate.getMonth()]} ${firstDate.getFullYear()}`);
    setPeriodRange(`${toDateStrWIB(firstDate)} — ${toDateStrWIB(lastDate)}`);

    const startDate = toDateStrWIB(firstDate);
    const endDate = toDateStrWIB(lastDate);

    const [scans, emptyNotes] = await Promise.all([
      databaseService.getScansInRange(startDate, endDate),
      databaseService.getEmptyNotesInRange(startDate, endDate),
    ]);

    const scannedDates = scans
      .filter((s: any) => s.kkId === kkId)
      .map((s: any) => s.date);

    const emptyDates = emptyNotes
      .filter((n: any) => n.kkId === kkId)
      .map((n: any) => n.timestamp?.toDate?.()?.toISOString?.()?.split('T')[0] || '')
      .filter(Boolean);

    const days: PeriodDay[] = dates.map((d) => {
      const ds = toDateStrWIB(d);
      const isFuture = ds > todayStr;
      const isToday = ds === todayStr;

      let status: DayStatus;
      if (scannedDates.includes(ds)) status = 'scanned';
      else if (emptyDates.includes(ds)) status = 'empty';
      else if (isFuture) status = 'future';
      else status = 'unscanned';

      return {
        dateStr: ds,
        dayName: dayNames[d.getDay()],
        dayNumber: d.getDate(),
        monthName: MONTHS[d.getMonth()].substring(0, 3),
        isToday,
        isFuture,
        status,
      };
    });

    const currentPeriodDateStrs = days.map(d => d.dateStr);
    const otherPeriodSelected = selectedDatesRef.current.filter(
      d => !currentPeriodDateStrs.includes(d)
    );

    let newSelected = [...otherPeriodSelected];
    if (offset === 0) {
      const todayDay = days.find(d => d.isToday);
      if (todayDay && todayDay.status !== 'scanned') {
        newSelected = [...newSelected, todayStr];
      }
    }

    setPeriodDays(days);
    setSelectedDates(newSelected);
    setLoadingPeriod(false);
  };

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned || loading) return;
    setScanned(true);

    const kkId = data.trim();
    const kk = kkList.find((k) => k.id === kkId);

    if (!kk) {
      showResult(false, `❌ QR Code tidak dikenal!\n\nID: ${kkId}`);
      return;
    }

    const todayStr = toDateStrWIB(getNowWIB());
    const alreadyScanned = await databaseService.checkExistingScan(kkId, todayStr);
    await Haptics.notificationAsync(
      alreadyScanned
        ? Haptics.NotificationFeedbackType.Warning
        : Haptics.NotificationFeedbackType.Success
    );

    setCurrentKK(kk);
    currentKKRef.current = kk;
    setPeriodOffset(0);
    periodOffsetRef.current = 0;
    selectedDatesRef.current = [];
    setSelectedDates([]);

    await loadPeriodStatus(kkId, 0);
    setShowDateModal(true);
  };

  const navigatePeriod = async (direction: number) => {
    const newOffset = periodOffsetRef.current + direction;
    periodOffsetRef.current = newOffset;
    setPeriodOffset(newOffset);
    if (currentKKRef.current) {
      await loadPeriodStatus(currentKKRef.current.id, newOffset);
    }
  };

  const resetToCurrentPeriod = async () => {
    periodOffsetRef.current = 0;
    setPeriodOffset(0);
    if (currentKKRef.current) {
      await loadPeriodStatus(currentKKRef.current.id, 0);
    }
  };

  const toggleDate = (day: PeriodDay) => {
    if (day.status === 'scanned') return;
    setSelectedDates((prev) => {
      if (prev.includes(day.dateStr)) {
        return prev.filter((d) => d !== day.dateStr);
      } else {
        return [...prev, day.dateStr].sort();
      }
    });
  };

  const handleConfirmScan = async () => {
    if (selectedDates.length === 0) {
      Alert.alert('Perhatian', 'Pilih minimal 1 tanggal!');
      return;
    }

    setShowDateModal(false);
    setLoading(true);

    try {
      const user = await AsyncStorage.getItem('jimpitanUser');
      const kk = currentKK;
      const totalBayar = nominalPerHari * selectedDates.length;
      const todayStr = toDateStrWIB(getNowWIB());

      let savedCount = 0;
      for (const dateStr of selectedDates) {
        const exists = await databaseService.checkExistingScan(kk.id, dateStr);
        if (!exists) {
          await databaseService.addJimpitan({
            kkId: kk.id,
            nama: kk.nama,
            alamat: kk.alamat,
            date: dateStr,
            scannedBy: user || 'Petugas',
            status: 'ada',
            nominal: nominalPerHari,
          });
          savedCount++;
        }
      }

      if (selectedDates.includes(todayStr)) {
        const activeNotes = await databaseService.getActiveEmptyNotes();
        const note = activeNotes.find((n: any) => n.kkId === kk.id);
        if (note) await databaseService.resolveEmptyNote(note.id);
      }

      const unselectedPast = periodDays.filter(
        (d) => !selectedDates.includes(d.dateStr) &&
               !d.isFuture &&
               d.status !== 'scanned' &&
               d.status !== 'empty'
      );
      for (const d of unselectedPast) {
        await databaseService.addEmptyNote({
          kkId: kk.id,
          description: `Tidak bayar tgl ${d.dayNumber}`,
          reportedBy: user || 'Petugas',
        });
      }

      const pastDates = selectedDates.filter(ds => ds <= todayStr);
      const futureDates = selectedDates.filter(ds => ds > todayStr);
      const fmt = (dsList: string[]) =>
        dsList.map(ds => { const d = new Date(ds); return `${d.getDate()}/${d.getMonth() + 1}`; }).join(', ');

      let resultMsg =
        `✅ BERHASIL!\n\n${kk.nama}\n${kk.alamat}\n\n` +
        `💰 Rp ${nominalPerHari.toLocaleString('id-ID')} × ${selectedDates.length} hari\n` +
        `💵 Total: Rp ${totalBayar.toLocaleString('id-ID')}\n\n`;
      if (pastDates.length > 0) resultMsg += `📅 Lalu: ${fmt(pastDates)}\n`;
      if (futureDates.length > 0) resultMsg += `🔮 Muka: ${fmt(futureDates)}\n`;
      resultMsg += `✅ ${savedCount} data tersimpan`;

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showResult(true, resultMsg);
    } catch (error) {
      console.error('Scan error:', error);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showResult(false, '❌ GAGAL!\n\nGagal menyimpan data.\nSilakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const showResult = (success: boolean, message: string) => {
    setScanResult({ success, message });
    setTimeout(() => {
      setScanResult(null);
      setScanned(false);
    }, success ? 4500 : 3000);
  };

  const handleManualSelect = (kkId: string) => {
    setShowManualInput(false);
    setScanned(false);
    handleBarCodeScanned({ data: kkId });
  };

  const totalBayar = nominalPerHari * selectedDates.length;
  const isCurrentPeriod = periodOffset === 0;

  const getDayChipStyle = (day: PeriodDay) => {
    const isSelected = selectedDates.includes(day.dateStr);
    if (day.status === 'scanned') return styles.chipScanned;
    if (isSelected && day.isFuture) return styles.chipSelectedFuture;
    if (isSelected) return styles.chipSelected;
    if (day.status === 'empty') return styles.chipEmpty;
    if (day.isFuture) return styles.chipFuture;
    if (day.status === 'unscanned') return styles.chipUnscanned;
    return styles.chipDefault;
  };

  const getDayTextStyle = (day: PeriodDay) => {
    const isSelected = selectedDates.includes(day.dateStr);
    if (day.status === 'scanned' || isSelected) return styles.chipTextDark;
    if (day.status === 'empty' || day.status === 'unscanned') return styles.chipTextRed;
    return styles.chipTextGray;
  };

  const getDayIcon = (day: PeriodDay) => {
    const isSelected = selectedDates.includes(day.dateStr);
    if (day.status === 'scanned') return '✅';
    if (isSelected && day.isFuture) return '🔮';
    if (isSelected) return '✓';
    if (day.status === 'empty') return '❌';
    if (day.isFuture) return '○';
    if (day.status === 'unscanned') return '⬜';
    return '';
  };

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.white} />
        <Text style={styles.waitText}>Memuat kamera...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.permIcon}>📷</Text>
        <Text style={styles.permTitle}>Izin Kamera Diperlukan</Text>
        <Text style={styles.permDesc}>Aplikasi membutuhkan akses kamera untuk scan QR Code</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>BERIKAN IZIN</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.manualBtn2} onPress={() => setShowManualInput(true)}>
          <Text style={styles.manualBtnText2}>📋 INPUT MANUAL</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const now = getNowWIB();
  const currentPeriodDates = getPeriodDates(0);
  const pStart = currentPeriodDates[0]?.getDate() ?? 1;
  const pEnd = currentPeriodDates[currentPeriodDates.length - 1]?.getDate() ?? 7;
  const periodLabelStr = `${MONTHS[now.getMonth()]} ${now.getFullYear()} • Tgl ${pStart}–${pEnd}`;

  const scannedCount = periodDays.filter(d => d.status === 'scanned').length;
  const belumCount = periodDays.filter(d => (d.status === 'empty' || d.status === 'unscanned') && !d.isFuture).length;
  const futureCount = periodDays.filter(d => d.isFuture).length;
  const futurePaidCount = selectedDates.filter(ds => periodDays.find(d => d.dateStr === ds && d.isFuture)).length;

  return (
    <View style={styles.container}>
      <View style={styles.camWrap}>
        <CameraView
          style={styles.cam}
          facing="back"
          onCameraReady={() => setCameraReady(true)}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        >
          {cameraReady && (
            <View style={styles.overlay}>
              <View style={styles.uf} />
              <View style={styles.sr}>
                <View style={styles.uf} />
                <View style={styles.sf}>
                  <View style={[styles.cn, styles.tl]} />
                  <View style={[styles.cn, styles.tr]} />
                  <View style={[styles.cn, styles.bl]} />
                  <View style={[styles.cn, styles.br]} />
                </View>
                <View style={styles.uf} />
              </View>
              <View style={styles.uf} />
            </View>
          )}
        </CameraView>
      </View>

      <View style={styles.inst}>
        <Text style={styles.instText}>📷 Arahkan kamera ke QR Code</Text>
        <Text style={styles.periodBadge}>{periodLabelStr}</Text>
      </View>

      <View style={styles.bottom}>
        <TouchableOpacity style={styles.manualBtn3} onPress={() => setShowManualInput(true)}>
          <Text style={styles.manualBtnText3}>📋 INPUT MANUAL</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← KEMBALI</Text>
        </TouchableOpacity>
      </View>

      {/* MODAL PERIODE */}
      <Modal visible={showDateModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.dateModal}>
            <Text style={styles.dateModalTitle}>📅 Pilih Tanggal Bayar</Text>
            <Text style={styles.dateModalKK}>{currentKK?.nama}</Text>
            <Text style={styles.dateModalAlamat}>{currentKK?.alamat}</Text>

            <View style={styles.nav}>
              <TouchableOpacity onPress={() => navigatePeriod(-1)} style={styles.navBtn}>
                <Text style={styles.navText}>◀</Text>
              </TouchableOpacity>
              <View style={styles.navMid}>
                <Text style={styles.navLabel}>{periodLabel}</Text>
                <Text style={styles.navRange}>{periodRange}</Text>
                {!isCurrentPeriod && (
                  <TouchableOpacity onPress={resetToCurrentPeriod} style={styles.todayBtn}>
                    <Text style={styles.todayBtnText}>📅 Periode Ini</Text>
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity onPress={() => navigatePeriod(1)} style={styles.navBtn}>
                <Text style={styles.navText}>▶</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.success }]} />
                <Text style={styles.legendText}>Sudah bayar</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.error }]} />
                <Text style={styles.legendText}>Belum bayar</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.gray300 }]} />
                <Text style={styles.legendText}>Bayar muka</Text>
              </View>
            </View>

            {loadingPeriod ? (
              <ActivityIndicator size="large" color={COLORS.success} style={{ marginVertical: 30 }} />
            ) : (
              <>
                <ScrollView style={styles.gridScroll} showsVerticalScrollIndicator={false}>
                  <View style={styles.dateGrid}>
                    {periodDays.map((day) => {
                      const isSelected = selectedDates.includes(day.dateStr);
                      const canTap = day.status !== 'scanned';
                      return (
                        <TouchableOpacity
                          key={day.dateStr}
                          style={[styles.dayChip, getDayChipStyle(day), day.isToday && styles.chipTodayBorder]}
                          onPress={() => canTap && toggleDate(day)}
                          activeOpacity={canTap ? 0.7 : 1}
                        >
                          <Text style={styles.chipIcon}>{getDayIcon(day)}</Text>
                          <Text style={[styles.chipDayName, getDayTextStyle(day)]}>{day.dayName}</Text>
                          <Text style={[styles.chipDayNum, getDayTextStyle(day)]}>{day.dayNumber}</Text>
                          <Text style={styles.chipMonth}>{day.monthName}</Text>
                          {day.isToday && <Text style={styles.chipTodayLabel}>HARI INI</Text>}
                          {day.isFuture && !isSelected && <Text style={styles.chipFutureLabel}>MUKA</Text>}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>

                <View style={styles.infoBox}>
                  <Text style={styles.infoText}>
                    ✅ {scannedCount} lunas{'  '}❌ {belumCount} belum{'  '}○ {futureCount} akan datang
                  </Text>
                  {selectedDates.length > 0 && (
                    <Text style={styles.selectedInfo}>
                      📌 {selectedDates.length} hari dipilih{futurePaidCount > 0 ? ` (${futurePaidCount} bayar muka)` : ''}
                    </Text>
                  )}
                </View>

                {selectedDates.length > 0 && (
                  <View style={styles.totalBox}>
                    <Text style={styles.totalLabel}>TOTAL PEMBAYARAN</Text>
                    <Text style={styles.totalValue}>Rp {totalBayar.toLocaleString('id-ID')}</Text>
                    <Text style={styles.totalDetail}>
                      Rp {nominalPerHari.toLocaleString('id-ID')} × {selectedDates.length} hari{futurePaidCount > 0 ? ` (${futurePaidCount} hari ke depan)` : ''}
                    </Text>
                  </View>
                )}

                <View style={styles.modalBtnRow}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => { setShowDateModal(false); setScanned(false); }}
                  >
                    <Text style={styles.cancelBtnText}>BATAL</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.confirmBtn, selectedDates.length === 0 && styles.confirmBtnDisabled]}
                    onPress={handleConfirmScan}
                    disabled={selectedDates.length === 0}
                  >
                    <Text style={styles.confirmBtnText}>
                      {selectedDates.length === 0 ? '✅ SEMUA LUNAS' : `💰 BAYAR (${selectedDates.length} HR)`}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {loading && (
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.success} />
            <Text style={styles.loadingAnimText}>{loadingText}</Text>
            <Text style={styles.loadingSubText}>Jangan tutup aplikasi</Text>
          </View>
        </View>
      )}

      {scanResult && (
        <TouchableOpacity
          style={[styles.resultOverlay, scanResult.success ? styles.successBg : styles.errorBg]}
          onPress={() => { setScanResult(null); setScanned(false); }}
          activeOpacity={1}
        >
          <Text style={styles.resultIcon}>{scanResult.success ? '✅' : '❌'}</Text>
          <Text style={styles.resultTitle}>{scanResult.success ? 'BERHASIL' : 'GAGAL'}</Text>
          <Text style={styles.resultMessage}>{scanResult.message}</Text>
          <Text style={styles.resultClose}>Tap untuk tutup</Text>
        </TouchableOpacity>
      )}

      <Modal visible={showManualInput} animationType="slide" transparent>
        <View style={styles.manualModal}>
          <View style={styles.manualContent}>
            <Text style={styles.manualTitle}>Pilih Kepala Keluarga</Text>
            <Text style={styles.manualSub}>{kkList.length} KK terdaftar</Text>
            <View style={styles.manualSearchRow}>
              <TextInput
                style={styles.manualSearchInput}
                value={manualSearch}
                onChangeText={setManualSearch}
                placeholder="🔍  Cari nama / RT..."
                placeholderTextColor={COLORS.gray400}
              />
              {manualSearch.length > 0 && (
                <TouchableOpacity onPress={() => setManualSearch('')} style={styles.manualSearchClear}>
                  <Text style={{ color: COLORS.gray300, fontSize: 16 }}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
            <FlatList
              data={kkList.filter(k =>
                k.nama.toLowerCase().includes(manualSearch.toLowerCase()) ||
                (k.rt || '').toLowerCase().includes(manualSearch.toLowerCase()) ||
                k.id.toLowerCase().includes(manualSearch.toLowerCase())
              )}
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 400 }}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.kkItem} onPress={() => handleManualSelect(item.id)}>
                  <View style={styles.kkItemLeft}>
                    <Text style={styles.kkItemId}>{item.id}</Text>
                  </View>
                  <View style={styles.kkItemInfo}>
                    <Text style={styles.kkName}>{item.nama}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, flexWrap: 'wrap', gap: 5 }}>
                      {item.rt ? (
                        <View style={styles.kkRtBadge}>
                          <Text style={styles.kkRtBadgeText}>{item.rt}</Text>
                        </View>
                      ) : null}
                      {item.alamat && item.alamat !== item.rt ? (
                        <Text style={styles.kkAddr}>{item.alamat}</Text>
                      ) : null}
                    </View>
                  </View>
                  <Text style={styles.kkArrow}>→</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity
              style={styles.closeManualBtn}
              onPress={() => { setShowManualInput(false); setScanned(false); setManualSearch(''); }}
            >
              <Text style={styles.closeManualText}>TUTUP</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  center: { flex: 1, backgroundColor: COLORS.black, justifyContent: 'center', alignItems: 'center', padding: 30 },
  waitText: { color: COLORS.white, marginTop: 15, fontSize: 14, fontFamily: 'SpaceGrotesk-Regular' },
  permIcon: { fontSize: 60, marginBottom: 20 },
  permTitle: { fontSize: 20, fontWeight: 'bold', color: COLORS.white, marginBottom: 10, textAlign: 'center' },
  permDesc: { fontSize: 13, color: COLORS.gray300, textAlign: 'center', marginBottom: 30, lineHeight: 20 },
  permBtn: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingVertical: 15, borderRadius: 8, marginBottom: 15, width: '100%', alignItems: 'center' },
  permBtnText: { color: COLORS.black, fontWeight: 'bold', letterSpacing: 2, fontSize: 14 },
  manualBtn2: { paddingHorizontal: 30, paddingVertical: 15, borderWidth: 1, borderColor: COLORS.white, borderRadius: 8, width: '100%', alignItems: 'center' },
  manualBtnText2: { color: COLORS.white, fontWeight: 'bold', letterSpacing: 2, fontSize: 14 },
  camWrap: { flex: 1 },
  cam: { flex: 1 },
  overlay: { flex: 1 },
  uf: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sr: { flexDirection: 'row', height: 280 },
  sf: { width: 280, height: 280, position: 'relative' },
  cn: { position: 'absolute', width: 40, height: 40, borderColor: COLORS.white },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 },
  inst: { position: 'absolute', top: 50, left: 20, right: 20, alignItems: 'center', gap: 6 },
  instText: { fontSize: 14, color: COLORS.white, fontWeight: 'bold', backgroundColor: 'rgba(0,0,0,0.8)', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20 },
  periodBadge: { fontSize: 11, color: COLORS.success, fontFamily: 'SpaceMono-Regular', backgroundColor: 'rgba(0,0,0,0.8)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, letterSpacing: 1 },
  bottom: { padding: 20, gap: 10 },
  manualBtn3: { backgroundColor: COLORS.white, padding: 16, alignItems: 'center', borderRadius: 8 },
  manualBtnText3: { color: COLORS.black, fontWeight: 'bold', fontSize: 14, letterSpacing: 2 },
  backBtn: { padding: 16, alignItems: 'center', borderWidth: 1, borderColor: COLORS.white, borderRadius: 8 },
  backBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: 14, letterSpacing: 2 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'flex-end' },
  dateModal: { backgroundColor: COLORS.gray500, borderTopWidth: 2, borderTopColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '93%' },
  dateModalTitle: { fontSize: 18, fontFamily: 'SpaceMono-Bold', color: COLORS.white, textAlign: 'center', marginBottom: 4 },
  dateModalKK: { fontSize: 17, fontFamily: 'SpaceMono-Bold', color: COLORS.success, textAlign: 'center' },
  dateModalAlamat: { fontSize: 11, color: COLORS.gray300, textAlign: 'center', fontFamily: 'SpaceGrotesk-Regular' },
  nav: { flexDirection: 'row', alignItems: 'center', padding: 8, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 10, marginTop: 10, marginBottom: 10 },
  navBtn: { padding: 10 },
  navText: { color: COLORS.white, fontSize: 16, fontFamily: 'SpaceMono-Bold' },
  navMid: { flex: 1, alignItems: 'center' },
  navLabel: { fontSize: 13, fontFamily: 'SpaceMono-Bold', color: COLORS.white },
  navRange: { fontSize: 8, color: COLORS.gray400, marginTop: 2 },
  todayBtn: { backgroundColor: COLORS.success, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, marginTop: 4 },
  todayBtnText: { fontSize: 8, color: COLORS.black, fontFamily: 'SpaceMono-Bold' },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 9, color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Regular' },
  gridScroll: { maxHeight: 260 },
  dateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  dayChip: { width: '22%', padding: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center', gap: 2 },
  chipDefault: { backgroundColor: COLORS.black, borderColor: COLORS.gray400 },
  chipScanned: { backgroundColor: COLORS.success, borderColor: COLORS.success },
  chipSelected: { backgroundColor: '#00AA00', borderColor: COLORS.success },
  chipSelectedFuture: { backgroundColor: '#005500', borderColor: COLORS.success, borderStyle: 'dashed' },
  chipEmpty: { backgroundColor: 'rgba(255,0,0,0.15)', borderColor: COLORS.error },
  chipUnscanned: { backgroundColor: 'rgba(255,0,0,0.08)', borderColor: '#FF6666' },
  chipFuture: { backgroundColor: 'rgba(255,255,255,0.05)', borderColor: COLORS.gray300, borderStyle: 'dashed' },
  chipTodayBorder: { borderWidth: 2, borderColor: COLORS.white, borderStyle: 'solid' },
  chipIcon: { fontSize: 11 },
  chipDayName: { fontSize: 9, fontFamily: 'SpaceMono-Bold' },
  chipDayNum: { fontSize: 16, fontFamily: 'DepartureMono-Regular' },
  chipMonth: { fontSize: 8, color: COLORS.gray400 },
  chipTodayLabel: { fontSize: 6, color: COLORS.white, fontFamily: 'SpaceMono-Bold', backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 3, paddingVertical: 1, borderRadius: 3, overflow: 'hidden' },
  chipFutureLabel: { fontSize: 6, color: COLORS.gray300, fontFamily: 'SpaceMono-Bold', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 3, paddingVertical: 1, borderRadius: 3, overflow: 'hidden' },
  chipTextDark: { color: COLORS.black },
  chipTextRed: { color: COLORS.error },
  chipTextGray: { color: COLORS.gray300 },
  infoBox: { backgroundColor: COLORS.black, padding: 10, borderRadius: 8, marginTop: 8, marginBottom: 8 },
  infoText: { fontSize: 10, color: COLORS.white, textAlign: 'center', fontFamily: 'SpaceGrotesk-Regular' },
  selectedInfo: { fontSize: 11, color: COLORS.success, textAlign: 'center', fontFamily: 'SpaceMono-Bold', marginTop: 4 },
  totalBox: { backgroundColor: COLORS.black, padding: 12, borderRadius: 12, alignItems: 'center', marginBottom: 10, borderWidth: 2, borderColor: COLORS.success },
  totalLabel: { fontSize: 10, color: COLORS.gray300, fontFamily: 'SpaceMono-Bold', letterSpacing: 2 },
  totalValue: { fontSize: 24, color: COLORS.success, fontFamily: 'DepartureMono-Regular', marginVertical: 4 },
  totalDetail: { fontSize: 10, color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Regular', textAlign: 'center' },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, padding: 14, borderWidth: 1, borderColor: COLORS.error, borderRadius: 8, alignItems: 'center' },
  cancelBtnText: { color: COLORS.error, fontFamily: 'SpaceMono-Bold', fontSize: 13 },
  confirmBtn: { flex: 2, backgroundColor: COLORS.success, padding: 14, borderRadius: 8, alignItems: 'center' },
  confirmBtnDisabled: { backgroundColor: COLORS.gray400, opacity: 0.6 },
  confirmBtnText: { color: COLORS.black, fontFamily: 'SpaceMono-Bold', fontSize: 13, letterSpacing: 1 },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center', zIndex: 20 },
  loadingBox: { backgroundColor: COLORS.gray500, padding: 30, borderRadius: 16, alignItems: 'center', borderWidth: 2, borderColor: COLORS.white },
  loadingAnimText: { fontSize: 16, color: COLORS.white, fontFamily: 'SpaceMono-Bold', marginTop: 16, letterSpacing: 1 },
  loadingSubText: { fontSize: 11, color: COLORS.gray400, fontFamily: 'SpaceGrotesk-Regular', marginTop: 6 },
  resultOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center', padding: 30, zIndex: 15 },
  successBg: { backgroundColor: 'rgba(0,200,0,0.95)' },
  errorBg: { backgroundColor: 'rgba(220,0,0,0.95)' },
  resultIcon: { fontSize: 60, marginBottom: 10 },
  resultTitle: { fontSize: 24, fontWeight: 'bold', color: COLORS.white, letterSpacing: 3, marginBottom: 15 },
  resultMessage: { fontSize: 13, color: COLORS.white, textAlign: 'center', lineHeight: 22, fontFamily: 'SpaceGrotesk-Regular' },
  resultClose: { fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 20, fontFamily: 'SpaceMono-Regular' },
  manualModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'flex-end' },
  manualContent: { backgroundColor: COLORS.gray500, borderTopWidth: 2, borderTopColor: COLORS.white, maxHeight: '85%', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 15 },
  manualTitle: { fontSize: 20, fontFamily: 'SpaceMono-Bold', color: COLORS.white, textAlign: 'center', marginBottom: 4 },
  manualSub: { fontSize: 11, color: COLORS.gray300, textAlign: 'center', marginBottom: 15, fontFamily: 'SpaceGrotesk-Regular' },
  kkItem: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: COLORS.black, marginBottom: 6, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  kkItemLeft: { width: 55, alignItems: 'center' },
  kkItemId: { fontSize: 11, color: COLORS.gray400, fontFamily: 'SpaceMono-Bold' },
  kkItemInfo: { flex: 1 },
  kkName: { fontSize: 14, fontFamily: 'SpaceMono-Bold', color: COLORS.white, marginBottom: 2 },
  kkAddr: { fontSize: 11, color: COLORS.gray300, fontFamily: 'SpaceGrotesk-Regular' },
  kkArrow: { fontSize: 18, color: COLORS.gray400, marginLeft: 10 },
  kkRtBadge: { backgroundColor: 'rgba(255,255,0,0.15)', borderWidth: 1, borderColor: COLORS.warning, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  kkRtBadgeText: { color: COLORS.warning, fontSize: 10, fontFamily: 'SpaceMono-Bold' },
  manualSearchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.black, borderWidth: 1, borderColor: COLORS.gray300, borderRadius: 8, marginBottom: 12 },
  manualSearchInput: { flex: 1, color: COLORS.white, padding: 10, fontFamily: 'SpaceGrotesk-Regular', fontSize: 13 },
  manualSearchClear: { padding: 10 },
  closeManualBtn: { marginTop: 15, padding: 15, borderWidth: 1, borderColor: COLORS.error, alignItems: 'center', borderRadius: 8 },
  closeManualText: { color: COLORS.error, fontFamily: 'SpaceMono-Bold', letterSpacing: 2, fontSize: 13 },
});