import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  RefreshControl, Alert, Platform,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { databaseService } from '../../services/database';
import { COLORS } from '../../constants/Colors';
import { auth } from '../../utils/auth';
import { shareToWhatsApp } from '../../utils/shareReport';

export default function DashboardScreen() {
  const [userName, setUserName] = useState('');
  const [todayScanned, setTodayScanned] = useState(0);
  const [todayEmpty, setTodayEmpty] = useState(0);
  const [totalKK, setTotalKK] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setUserName(auth.userName);
      loadStats();
    }, [])
  );

  const loadStats = async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const [allKK, scans, notes, total] = await Promise.all([
        databaseService.getAllKK(),
        databaseService.getTodayScans(today),
        databaseService.getActiveEmptyNotes(),
        databaseService.getTotalKK(),
      ]);
      setTotalKK(total);
      setTodayScanned(scans);
      setTodayEmpty(notes.length);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  };

  const handleLogout = () => {
    Alert.alert(
      'Konfirmasi Keluar',
      'Apakah Anda yakin ingin keluar dari aplikasi?',
      [
        { 
          text: 'Batal', 
          style: 'cancel' 
        },
        {
          text: 'Keluar',
          style: 'destructive',
          onPress: async () => {
            try {
              await auth.logout();
            } catch {
              router.replace('/');
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    setShareLoading(true);
    try {
      await shareToWhatsApp(userName || 'Petugas');
    } catch {
      Alert.alert('Gagal', 'Laporan gagal dikirim ke WhatsApp');
    } finally {
      setShareLoading(false);
    }
  };

  const getCurrentDate = () => {
    return new Date().toLocaleDateString('id-ID', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
  };

  const belumScan = totalKK - todayScanned - todayEmpty;
  const persentase = totalKK > 0 ? Math.round((todayScanned / totalKK) * 100) : 0;

  const getRoleBadge = () => {
    if (auth.isAdmin) {
      return { label: 'ADMIN', color: '#6366f1', icon: 'shield-checkmark' as const };
    }
    return { label: 'PETUGAS', color: COLORS.success, icon: 'person' as const };
  };

  const badge = getRoleBadge();

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
          tintColor={COLORS.white} colors={[COLORS.white]} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {/* Avatar */}
          <View style={styles.avatarCircle}>
            <Ionicons name={badge.icon} size={24} color={COLORS.white} />
          </View>
          
          <View style={styles.headerInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {userName || 'Petugas'}
              </Text>
              <View style={[styles.roleBadge, { backgroundColor: badge.color }]}>
                <Text style={styles.roleBadgeText}>{badge.label}</Text>
              </View>
            </View>
            <Text style={styles.date} numberOfLines={1}>{getCurrentDate()}</Text>
          </View>
        </View>
        
        {/* Tombol Logout - LEBIH KECIL */}
        <TouchableOpacity 
          style={styles.logoutBtn} 
          onPress={handleLogout}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons 
            name="log-out-outline" 
            size={20} 
            color={COLORS.error} 
          />
        </TouchableOpacity>
      </View>

      {/* SCAN BUTTON */}
      <TouchableOpacity
        style={styles.scanBtn}
        onPress={() => router.push('/scanner')}
        activeOpacity={0.8}
      >
        <View style={styles.scanRing}>
          <View style={styles.scanInner}>
            <Ionicons name="qr-code" size={32} color={COLORS.white} />
          </View>
        </View>
        <Text style={styles.scanTitle}>SCAN QR JIMPITAN</Text>
        <Text style={styles.scanSub}>Scan QR warga & catat iuran</Text>
      </TouchableOpacity>

      {/* Progress Bar */}
      {totalKK > 0 && (
        <View style={styles.progressSection}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>📊 Capaian Scan Hari Ini</Text>
            <Text style={styles.progressPercent}>{persentase}%</Text>
          </View>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${persentase}%` }]} />
          </View>
          <Text style={styles.progressDetail}>
            ✅ {todayScanned} KK sudah scan • ⏳ {belumScan} KK belum scan
          </Text>
        </View>
      )}

      {/* Stats Cards */}
      <View style={styles.statsGrid}>
        <View style={[styles.statCard, styles.statTotal]}>
          <FontAwesome5 name="users" size={22} color={COLORS.white} style={styles.statIcon} />
          <Text style={styles.statValue}>{totalKK}</Text>
          <Text style={styles.statLabel}>Total KK</Text>
        </View>

        <View style={[styles.statCard, styles.statSuccess]}>
          <Ionicons name="checkmark-circle" size={22} color={COLORS.success} style={styles.statIcon} />
          <Text style={[styles.statValue, styles.statValueGreen]}>{todayScanned}</Text>
          <Text style={styles.statLabel}>Sudah Bayar</Text>
        </View>

        <View style={[styles.statCard, styles.statWarning]}>
          <MaterialCommunityIcons name="clock-outline" size={22} color={COLORS.warning} style={styles.statIcon} />
          <Text style={[styles.statValue, styles.statValueYellow]}>{belumScan}</Text>
          <Text style={styles.statLabel}>Belum Bayar</Text>
        </View>

        <View style={[styles.statCard, styles.statError]}>
          <Ionicons name="home-outline" size={22} color={COLORS.error} style={styles.statIcon} />
          <Text style={[styles.statValue, styles.statValueRed]}>{todayEmpty}</Text>
          <Text style={styles.statLabel}>Rumah Kosong</Text>
        </View>
      </View>

      {/* Share Button */}
      <TouchableOpacity
        style={styles.shareBtn}
        onPress={handleShare}
        disabled={shareLoading}
        activeOpacity={0.85}
      >
        <Ionicons name="share-social" size={20} color={COLORS.white} />
        <Text style={styles.shareBtnText}>
          {shareLoading ? 'MENGIRIM...' : 'BAGI LAPORAN KE WHATSAPP'}
        </Text>
      </TouchableOpacity>

      {/* Info */}
      <View style={styles.infoContainer}>
        <Ionicons name="information-circle-outline" size={14} color={COLORS.gray400} />
        <Text style={styles.infoText}>
          Kirim rekap iuran hari ini ke grup WhatsApp desa
        </Text>
      </View>

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  
  // Header
  header: {
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: Platform.OS === 'ios' ? 50 : 12,
    backgroundColor: COLORS.gray500,
    borderBottomWidth: 2, 
    borderBottomColor: COLORS.white,
  },
  headerLeft: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    flex: 1,
    marginRight: 12,
  },
  avatarCircle: {
    width: 40, 
    height: 40, 
    borderRadius: 20, 
    backgroundColor: COLORS.black,
    justifyContent: 'center', 
    alignItems: 'center', 
    borderWidth: 1.5,
    borderColor: COLORS.white, 
    marginRight: 10,
  },
  headerInfo: { 
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  userName: { 
    fontSize: 15, 
    color: COLORS.white, 
    fontFamily: 'SpaceMono-Bold',
    flexShrink: 1,
  },
  roleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 3,
  },
  roleBadgeText: {
    fontSize: 8,
    fontFamily: 'SpaceMono-Bold',
    color: COLORS.white,
    letterSpacing: 1,
  },
  date: { 
    fontSize: 10, 
    color: COLORS.gray400, 
    fontFamily: 'SpaceGrotesk-Light',
  },
  
  // Logout Button - LEBIH KECIL
  logoutBtn: {
    width: 36, 
    height: 36, 
    borderRadius: 18, 
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    justifyContent: 'center', 
    alignItems: 'center', 
    borderWidth: 1.5, 
    borderColor: COLORS.error,
    ...Platform.select({
      ios: {
        shadowColor: COLORS.error,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  
  // Scan Button
  scanBtn: {
    backgroundColor: COLORS.gray500, 
    marginHorizontal: 16, 
    marginTop: 16, 
    marginBottom: 16,
    padding: 20, 
    borderWidth: 2, 
    borderColor: COLORS.white, 
    borderRadius: 16, 
    alignItems: 'center',
  },
  scanRing: {
    width: 64, 
    height: 64, 
    borderRadius: 32, 
    borderWidth: 3, 
    borderColor: COLORS.white,
    justifyContent: 'center', 
    alignItems: 'center', 
    marginBottom: 12,
  },
  scanInner: {
    width: 48, 
    height: 48, 
    borderRadius: 24, 
    backgroundColor: COLORS.black,
    justifyContent: 'center', 
    alignItems: 'center',
  },
  scanTitle: { 
    color: COLORS.white, 
    fontSize: 15, 
    fontFamily: 'SpaceMono-Bold', 
    letterSpacing: 3, 
    marginBottom: 4 
  },
  scanSub: { 
    fontSize: 11, 
    color: COLORS.gray300, 
    fontFamily: 'SpaceGrotesk-Regular', 
    letterSpacing: 1 
  },
  
  // Progress
  progressSection: { 
    marginHorizontal: 16, 
    marginBottom: 16 
  },
  progressHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: 8 
  },
  progressLabel: { 
    fontSize: 11, 
    color: COLORS.gray300, 
    fontFamily: 'SpaceGrotesk-Medium', 
    letterSpacing: 1 
  },
  progressPercent: { 
    fontSize: 14, 
    color: COLORS.success, 
    fontFamily: 'SpaceMono-Bold' 
  },
  progressBar: {
    height: 8, 
    backgroundColor: COLORS.gray500, 
    borderRadius: 4, 
    overflow: 'hidden',
    borderWidth: 1, 
    borderColor: COLORS.gray300,
  },
  progressFill: { 
    height: '100%', 
    backgroundColor: COLORS.success, 
    borderRadius: 4 
  },
  progressDetail: { 
    fontSize: 10, 
    color: COLORS.gray400, 
    fontFamily: 'SpaceGrotesk-Regular', 
    textAlign: 'center', 
    marginTop: 6 
  },
  
  // Stats Grid
  statsGrid: { 
    flexDirection: 'row', 
    flexWrap: 'wrap', 
    paddingHorizontal: 16, 
    gap: 8 
  },
  statCard: {
    width: '47%', 
    backgroundColor: COLORS.gray500, 
    padding: 16, 
    borderWidth: 1,
    borderColor: COLORS.white, 
    borderLeftWidth: 4, 
    borderRadius: 12, 
    alignItems: 'center', 
    marginBottom: 8,
  },
  statTotal: { borderLeftColor: COLORS.white },
  statSuccess: { borderLeftColor: COLORS.success },
  statWarning: { borderLeftColor: COLORS.warning },
  statError: { borderLeftColor: COLORS.error },
  statIcon: { marginBottom: 6 },
  statValue: { 
    fontSize: 28, 
    color: COLORS.white, 
    fontFamily: 'DepartureMono-Regular', 
    marginBottom: 4 
  },
  statValueGreen: { color: COLORS.success },
  statValueYellow: { color: COLORS.warning },
  statValueRed: { color: COLORS.error },
  statLabel: { 
    fontSize: 9, 
    color: COLORS.gray300, 
    fontFamily: 'SpaceGrotesk-Medium', 
    textAlign: 'center', 
    letterSpacing: 1 
  },
  
  // Share Button
  shareBtn: {
    backgroundColor: '#25D366', 
    margin: 16, 
    marginBottom: 12, 
    padding: 14,
    alignItems: 'center', 
    justifyContent: 'center', 
    borderRadius: 10,
    borderWidth: 2, 
    borderColor: '#075E54', 
    flexDirection: 'row', 
    gap: 8,
  },
  shareBtnText: { 
    color: COLORS.white, 
    fontFamily: 'SpaceMono-Bold', 
    fontSize: 13, 
    letterSpacing: 2 
  },
  
  // Info
  infoContainer: {
    marginHorizontal: 16, 
    padding: 12, 
    backgroundColor: COLORS.gray500,
    borderWidth: 1, 
    borderColor: COLORS.white, 
    borderRadius: 10, 
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
  },
  infoText: { 
    fontSize: 10, 
    color: COLORS.gray400, 
    fontFamily: 'SpaceGrotesk-Regular', 
    letterSpacing: 1 
  },
});