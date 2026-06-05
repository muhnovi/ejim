import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { databaseService } from '../services/database';
import { COLORS, MONTHS } from '../constants/Colors';

export default function RekapDetailScreen() {
  const params = useLocalSearchParams<{
    kkId: string; nama: string; alamat: string;
    month: string; year: string;
  }>();

  const [detailData, setDetailData] = useState<any>(null);
  const [scanHistory, setScanHistory] = useState<any[]>([]);
  const [emptyNotes, setEmptyNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDetailData();
  }, []);

  const loadDetailData = async () => {
    try {
      const kkId = params.kkId || '';
      const month = params.month || '1';
      const year = params.year || '2024';
      
      const [totalScans, scans, notes] = await Promise.all([
        databaseService.getMonthlyRecap(kkId, month, year),
        databaseService.getKKScanHistory(kkId, month, year),
        databaseService.getKKEmptyNotes(kkId, month, year),
      ]);

      const totalDays = 30;
      const percentage = ((totalScans / totalDays) * 100).toFixed(1);

      setDetailData({
        totalScans,
        totalDays,
        percentage: parseFloat(percentage),
        emptyDays: totalDays - totalScans,
      });
      
      setScanHistory(scans);
      setEmptyNotes(notes);
      
    } catch (error) {
      console.error('Error loading detail:', error);
    } finally {
      setLoading(false);
    }
  };

  const getMonthName = () => MONTHS[parseInt(params.month || '1') - 1] || '';
  
  const getDayStatus = (day: number) => {
    const dateStr = `${params.year}-${String(params.month || '1').padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const scanned = scanHistory.find(s => s.date === dateStr);
    const empty = emptyNotes.find(n => {
      const noteDate = n.timestamp?.toDate?.()?.toISOString?.()?.split('T')[0] || 
                       (n.timestamp?.seconds ? new Date(n.timestamp.seconds * 1000).toISOString().split('T')[0] : null);
      return noteDate === dateStr;
    });
    
    if (scanned) return 'scanned';
    if (empty) return 'empty';
    
    // Cek apakah tanggal sudah lewat
    const today = new Date();
    const checkDate = new Date(parseInt(params.year), parseInt(params.month) - 1, day);
    if (checkDate < today) return 'overdue';
    
    return 'none';
  };

  const calendarDays = Array.from({ length: 30 }, (_, i) => i + 1);

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.headerCard}>
        <Text style={styles.headerTitle}>{params.nama}</Text>
        <Text style={styles.headerAddress}>{params.alamat}</Text>
        <Text style={styles.headerBadge}>ID: {params.kkId}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.white} style={{ marginTop: 30 }} />
      ) : detailData ? (
        <>
          {/* Stats */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{detailData.totalDays}</Text>
              <Text style={styles.statLabel}>Total Hari</Text>
            </View>
            <View style={[styles.statCard, { borderLeftColor: COLORS.success }]}>
              <Text style={[styles.statValue, { color: COLORS.success }]}>{detailData.totalScans}</Text>
              <Text style={styles.statLabel}>Jimpitan</Text>
            </View>
            <View style={[styles.statCard, { borderLeftColor: COLORS.error }]}>
              <Text style={[styles.statValue, { color: COLORS.error }]}>{detailData.emptyDays}</Text>
              <Text style={styles.statLabel}>Kosong</Text>
            </View>
          </View>

          {/* Progress */}
          <View style={styles.progressSection}>
            <Text style={styles.sectionTitle}>Progress {getMonthName()}</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${detailData.percentage}%` }]} />
            </View>
            <Text style={styles.progressText}>{detailData.totalScans}/{detailData.totalDays} hari • {detailData.percentage}%</Text>
          </View>

          {/* CALENDAR HISTORY */}
          <View style={styles.calendarSection}>
            <Text style={styles.sectionTitle}>History Harian</Text>
            <View style={styles.calendarGrid}>
              {calendarDays.map((day) => {
                const status = getDayStatus(day);
                return (
                  <View key={day} style={[
                    styles.dayCell,
                    status === 'scanned' && styles.dayScanned,
                    status === 'empty' && styles.dayEmpty,
                    status === 'overdue' && styles.dayOverdue,
                  ]}>
                    <Text style={[
                      styles.dayText,
                      status === 'scanned' && styles.dayTextScanned,
                      status === 'empty' && styles.dayTextEmpty,
                      status === 'overdue' && styles.dayTextOverdue,
                    ]}>{day}</Text>
                    <Text style={[
                      styles.dayStatus,
                      status === 'overdue' && styles.dayStatusOverdue,
                    ]}>
                      {status === 'scanned' ? '✓' : status === 'empty' ? '✗' : status === 'overdue' ? '!' : '·'}
                    </Text>
                  </View>
                );
              })}
            </View>
            
            {/* Legend */}
            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.success }]} />
                <Text style={styles.legendText}>Scan</Text>
              </View>
              {/* <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#FF0000' }]} />
                <Text style={styles.legendText}>Terlewat</Text>
              </View> */}
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.error }]} />
                <Text style={styles.legendText}>Kosong/Terlewat</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: COLORS.gray400 }]} />
                <Text style={styles.legendText}>Mendatang</Text>
              </View>
            </View>
          </View>

          {/* SCAN LIST */}
          {scanHistory.length > 0 && (
            <View style={styles.listSection}>
              <Text style={styles.sectionTitle}>Riwayat Scan ({scanHistory.length})</Text>
              {scanHistory.map((scan, idx) => (
                <View key={idx} style={styles.scanItem}>
                  <Text style={styles.scanDate}>{scan.date}</Text>
                  <Text style={styles.scanBy}>{scan.scannedBy || 'Petugas'}</Text>
                </View>
              ))}
            </View>
          )}

          {/* EMPTY NOTES */}
          {emptyNotes.length > 0 && (
            <View style={styles.listSection}>
              <Text style={styles.sectionTitle}>Catatan Kosong ({emptyNotes.length})</Text>
              {emptyNotes.map((note, idx) => (
                <View key={idx} style={styles.emptyItem}>
                  <Text style={styles.emptyDesc}>{note.description}</Text>
                  <Text style={styles.emptyMeta}>
                    {note.reportedBy || 'Sistem'} • {note.timestamp?.toDate?.()?.toLocaleDateString('id-ID') || ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      ) : (
        <Text style={styles.errorText}>Gagal memuat data</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  headerCard: {
    backgroundColor: COLORS.gray500, margin: 15, padding: 20,
    borderWidth: 1, borderColor: COLORS.white, borderRadius: 8, alignItems: 'center',
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: COLORS.white, marginBottom: 5 },
  headerAddress: { fontSize: 14, color: COLORS.gray300, marginBottom: 8 },
  headerBadge: {
    backgroundColor: COLORS.black, paddingHorizontal: 15, paddingVertical: 5,
    borderRadius: 15, borderWidth: 1, borderColor: COLORS.gray300,
    fontSize: 11, color: COLORS.gray300, letterSpacing: 1,
  },
  statsRow: { flexDirection: 'row', marginHorizontal: 15, gap: 8 },
  statCard: {
    flex: 1, backgroundColor: COLORS.gray500, padding: 15,
    borderWidth: 1, borderColor: COLORS.white, borderRadius: 8, alignItems: 'center',
    borderLeftWidth: 3,
  },
  statValue: { fontSize: 28, fontWeight: 'bold', color: COLORS.white, marginBottom: 4 },
  statLabel: { fontSize: 10, color: COLORS.gray300, letterSpacing: 1 },
  
  progressSection: { margin: 15, padding: 15, backgroundColor: COLORS.gray500, borderRadius: 8, borderWidth: 1, borderColor: COLORS.white },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', color: COLORS.white, marginBottom: 10 },
  progressBar: {
    height: 14, backgroundColor: COLORS.black, borderRadius: 7,
    overflow: 'hidden', borderWidth: 1, borderColor: COLORS.gray300,
  },
  progressFill: { height: '100%', backgroundColor: COLORS.success, borderRadius: 7 },
  progressText: { fontSize: 10, color: COLORS.gray300, textAlign: 'center', marginTop: 8 },
  
  calendarSection: { margin: 15, marginTop: 0, padding: 15, backgroundColor: COLORS.gray500, borderRadius: 8, borderWidth: 1, borderColor: COLORS.white },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center' },
  dayCell: {
    width: 38, height: 42, justifyContent: 'center', alignItems: 'center',
    borderRadius: 6, backgroundColor: COLORS.black, borderWidth: 1, borderColor: COLORS.gray400,
  },
  dayScanned: { backgroundColor: '#003300', borderColor: COLORS.success },
  dayEmpty: { backgroundColor: '#330000', borderColor: COLORS.error },
  dayOverdue: { backgroundColor: '#4A0000', borderColor: '#FF0000', borderWidth: 2 },
  dayText: { fontSize: 13, fontWeight: 'bold', color: COLORS.gray400 },
  dayTextScanned: { color: COLORS.success },
  dayTextEmpty: { color: COLORS.error },
  dayTextOverdue: { color: '#FF4444' },
  dayStatus: { fontSize: 9, color: COLORS.gray300, marginTop: 1 },
  dayStatusOverdue: { color: '#FF0000', fontWeight: 'bold' },
  
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 12, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 9, color: COLORS.gray300 },
  
  listSection: { margin: 15, marginTop: 0, padding: 15, backgroundColor: COLORS.gray500, borderRadius: 8, borderWidth: 1, borderColor: COLORS.white },
  scanItem: {
    flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  scanDate: { fontSize: 13, color: COLORS.white, fontWeight: 'bold' },
  scanBy: { fontSize: 11, color: COLORS.gray300 },
  
  emptyItem: {
    paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,0,0,0.2)',
  },
  emptyDesc: { fontSize: 12, color: COLORS.error, marginBottom: 4 },
  emptyMeta: { fontSize: 10, color: COLORS.gray400 },
  
  errorText: { color: COLORS.error, textAlign: 'center', marginTop: 30, fontSize: 14 },
});