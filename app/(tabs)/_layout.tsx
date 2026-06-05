/**
 * app/(tabs)/_layout.tsx (updated)
 * Tab layout yang menampilkan tab "Petugas" dan "Setup KK" hanya untuk admin.
 */

import React from 'react';
import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../constants/Colors';
import { auth } from '../../utils/auth';

type TabIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const icons: Record<string, TabIconName> = {
  home: 'home-variant-outline',
  history: 'history',
  notes: 'note-text-outline',
  news: 'newspaper-variant-outline',
  setup: 'cog-outline',
  rekap: 'chart-box-outline',
  petugas: 'account-multiple-outline',
  'setup-desa': 'office-building-outline',
};

function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  return (
    <View style={[styles.tabIconWrap, focused && styles.tabIconWrapActive]}>
      <MaterialCommunityIcons
        name={icons[name] || 'circle-outline'}
        size={22}
        color={focused ? COLORS.black : COLORS.gray300}
      />
      {focused && <View style={styles.activeDot} />}
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const isAdmin = auth.isAdmin;

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: COLORS.black,
          borderBottomWidth: 2,
          borderBottomColor: COLORS.white,
        },
        headerTintColor: COLORS.white,
        headerTitleStyle: {
          fontFamily: 'SpaceMono-Bold',
          fontSize: 16,
          letterSpacing: 2,
        },
        tabBarStyle: {
          backgroundColor: COLORS.gray500,
          borderTopColor: COLORS.white,
          borderTopWidth: 2,
          height: 60 + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 4,
        },
        tabBarActiveTintColor: COLORS.white,
        tabBarInactiveTintColor: COLORS.gray300,
        tabBarLabelStyle: {
          fontFamily: 'SpaceMono-Regular',
          fontSize: 9,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Home',
          headerTitle: 'E-Jimpitan',
          tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          headerTitle: 'History Scan',
          tabBarIcon: ({ focused }) => <TabIcon name="history" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="notes"
        options={{
          title: 'Notes',
          headerTitle: 'Catatan Kosong',
          tabBarIcon: ({ focused }) => <TabIcon name="notes" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="news"
        options={{
          title: 'Berita',
          headerTitle: 'Berita Jimpitan',
          tabBarIcon: ({ focused }) => <TabIcon name="news" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="rekap"
        options={{
          title: 'Rekap',
          headerTitle: 'Rekap Bulanan',
          tabBarIcon: ({ focused }) => <TabIcon name="rekap" focused={focused} />,
        }}
      />

      {/* Tab Setup KK — hanya tampil untuk admin (login Google) */}
      <Tabs.Screen
        name="setup"
        options={{
          title: 'Setup KK',
          headerTitle: 'Setup Data KK',
          tabBarIcon: ({ focused }) => <TabIcon name="setup" focused={focused} />,
          tabBarItemStyle: isAdmin ? {} : { display: 'none' },
        }}
      />

      {/* Tab Petugas — hanya tampil untuk admin */}
      <Tabs.Screen
        name="kelola-petugas"
        options={{
          title: 'Petugas',
          headerTitle: 'Kelola Petugas',
          tabBarIcon: ({ focused }) => <TabIcon name="petugas" focused={focused} />,
          tabBarItemStyle: isAdmin ? {} : { display: 'none' },
        }}
      />

      {/* Setup Desa — tersembunyi dari tab bar, tetapi dapat diakses sebagai screen */}
      <Tabs.Screen
        name="setup-desa"
        options={{
          title: 'Setup Desa',
          headerTitle: 'Setup Desa',
          tabBarItemStyle: { display: 'none' },
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 36,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.gray300,
  },
  tabIconWrapActive: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.white,
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.success,
    position: 'absolute',
    bottom: -2,
  },
});