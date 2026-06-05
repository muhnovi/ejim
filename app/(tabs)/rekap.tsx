import * as FileSystem from "expo-file-system/legacy";
import { router, useFocusEffect } from "expo-router";
import * as Sharing from "expo-sharing";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS, MONTHS } from "../../constants/Colors";
import { databaseService } from "../../services/database";
import { auth } from "../../utils/auth"; // ✅ Import auth

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function RekapScreen() {
  const [kkList, setKkList] = useState<any[]>([]);
  const [rekapData, setRekapData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const years = Array.from({ length: 11 }, (_, i) => currentYear - 5 + i);
  const yearIndex = years.indexOf(selectedYear);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isMountedRef = useRef(true);

  // ✅ Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  // ✅ Load KK list & rekap setiap screen focus
  useFocusEffect(
    useCallback(() => {
      console.log('🔄 [Rekap] Screen focused, reloading data...');
      console.log('  desaId:', auth.desaId);
      
      loadAllData();

      // ✅ Auto refresh setiap 15 detik
      intervalRef.current = setInterval(() => {
        if (isMountedRef.current && kkList.length > 0) {
          fetchRekapData();
        }
      }, 15000);

      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      };
    }, [selectedMonth, selectedYear]) // ✅ Re-run when month/year changes
  );

  // ✅ Load all data
  const loadAllData = async () => {
    setLoading(true);
    try {
      const kk = await databaseService.getAllKK();
      console.log('📊 [Rekap] KK loaded:', kk.length);
      
      if (isMountedRef.current) {
        setKkList(kk);
        
        if (kk.length > 0) {
          await fetchRekapDataForKK(kk);
        } else {
          setRekapData([]);
        }
      }
    } catch (error) {
      console.error('❌ [Rekap] Error loading KK:', error);
      if (isMountedRef.current) {
        Alert.alert("Error", "Gagal memuat data KK");
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  };

  // ✅ Fetch rekap untuk KK list tertentu
  const fetchRekapDataForKK = async (kk: any[]) => {
    try {
      console.log('🔄 [Rekap] Fetching rekap for', kk.length, 'KK...');
      
      const recapPromises = kk.map(async (item) => {
        const totalScans = await databaseService.getMonthlyRecap(
          item.id,
          String(selectedMonth + 1),
          String(selectedYear),
        );
        const totalDays = new Date(selectedYear, selectedMonth + 1, 0).getDate(); // ✅ Actual days in month
        const percentage = totalDays > 0 
          ? parseFloat(((totalScans / totalDays) * 100).toFixed(1)) 
          : 0;
          
        return {
          id: item.id,
          nama: item.nama,
          rt: item.rt || '',
          alamat: item.alamat || '',
          totalScans,
          totalDays,
          percentage,
        };
      });
      
      const data = await Promise.all(recapPromises);
      
      if (isMountedRef.current) {
        // ✅ Sort by percentage (lowest first) untuk highlight masalah
        data.sort((a, b) => a.percentage - b.percentage);
        setRekapData(data);
        console.log('✅ [Rekap] Data updated:', data.length, 'records');
      }
    } catch (error) {
      console.error('❌ [Rekap] Error fetching rekap:', error);
    }
  };

  // ✅ Fetch rekap data (gunakan kkList yang sudah ada)
  const fetchRekapData = async () => {
    if (kkList.length === 0) return;
    await fetchRekapDataForKK(kkList);
  };

  const getTotalScans = () =>
    rekapData.reduce((sum, item) => sum + item.totalScans, 0);

  const getAveragePercentage = () => {
    if (rekapData.length === 0) return "0.0";
    return (
      rekapData.reduce((sum, item) => sum + item.percentage, 0) /
      rekapData.length
    ).toFixed(1);
  };

  const getKKWithLowPercentage = () => {
    return rekapData.filter(item => item.percentage < 50).length;
  };

  const exportToCSV = async () => {
    try {
      let csvContent = "No,ID KK,Nama KK,RT,Alamat,Total Hari,Total Scan,Persentase,Status\n";
      rekapData.forEach((item, index) => {
        const status = item.percentage >= 80 ? 'Baik' : item.percentage >= 50 ? 'Cukup' : 'Kurang';
        csvContent += `${index + 1},${item.id},"${item.nama}","${item.rt}","${item.alamat}",${item.totalDays},${item.totalScans},${item.percentage}%,${status}\n`;
      });

      const fileName = `Rekap_Jimpitan_${MONTHS[selectedMonth]}_${selectedYear}.csv`;
      const filePath = FileSystem.cacheDirectory + fileName;

      await FileSystem.writeAsStringAsync(filePath, csvContent);
      await Sharing.shareAsync(filePath);
    } catch (error: any) {
      console.error("Export error:", error);
      Alert.alert(
        "Info",
        "Export CSV hanya berfungsi di HP, bukan web/emulator.",
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* Period Selector */}
      <View style={styles.selectorContainer}>
        <Text style={styles.selectorLabel}>Pilih Periode</Text>

        <View style={styles.yearRow}>
          <TouchableOpacity
            style={styles.arrowBtn}
            onPress={() => {
              const newIdx = yearIndex - 1;
              if (newIdx >= 0) setSelectedYear(years[newIdx]);
            }}
          >
            <Text style={styles.arrowText}>◀</Text>
          </TouchableOpacity>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.yearScrollContent}
            ref={(ref) => {
              if (ref && yearIndex >= 0)
                setTimeout(
                  () =>
                    ref.scrollTo({
                      x: yearIndex * 85 - SCREEN_WIDTH / 2 + 50,
                      animated: true,
                    }),
                  300,
                );
            }}
          >
            {years.map((year) => (
              <TouchableOpacity
                key={year}
                style={[
                  styles.yearChip,
                  year === selectedYear && styles.yearChipActive,
                ]}
                onPress={() => setSelectedYear(year)}
              >
                <Text
                  style={[
                    styles.yearChipText,
                    year === selectedYear && styles.yearChipTextActive,
                  ]}
                >
                  {year}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity
            style={styles.arrowBtn}
            onPress={() => {
              const newIdx = yearIndex + 1;
              if (newIdx < years.length) setSelectedYear(years[newIdx]);
            }}
          >
            <Text style={styles.arrowText}>▶</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.monthGrid}>
          {MONTHS.map((month, index) => (
            <TouchableOpacity
              key={month}
              style={[
                styles.monthChip,
                selectedMonth === index && styles.monthChipActive,
              ]}
              onPress={() => setSelectedMonth(index)}
            >
              <Text
                style={[
                  styles.monthChipText,
                  selectedMonth === index && styles.monthChipTextActive,
                ]}
              >
                {month.substring(0, 3)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Summary */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{kkList.length}</Text>
          <Text style={styles.summaryLabel}>Total KK</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: COLORS.success }]}>
            {getTotalScans()}
          </Text>
          <Text style={styles.summaryLabel}>Total Scan</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: COLORS.warning }]}>
            {getAveragePercentage()}%
          </Text>
          <Text style={styles.summaryLabel}>Rata-rata</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={[styles.summaryValue, { color: COLORS.error }]}>
            {getKKWithLowPercentage()}
          </Text>
          <Text style={styles.summaryLabel}>Kurang 50%</Text>
        </View>
      </View>

      {/* Table Header */}
      <View style={styles.tableHeader}>
        <Text style={[styles.thText, styles.colNo]}>#</Text>
        <Text style={[styles.thText, styles.colName]}>Nama KK</Text>
        <Text style={[styles.thText, styles.colScan]}>Scan</Text>
        <Text style={[styles.thText, styles.colPercent]}>%</Text>
      </View>

      {/* KK List */}
      {loading ? (
        <ActivityIndicator
          size="large"
          color={COLORS.white}
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={rekapData}
          keyExtractor={(item) => item.id}
          style={styles.tableList}
          extraData={rekapData} // ✅ Force re-render when data changes
          renderItem={({ item, index }) => (
            <TouchableOpacity
              style={[
                styles.tableRow, 
                index % 2 === 0 && styles.tableRowEven,
                item.percentage < 30 && styles.tableRowDanger
              ]}
              onPress={() =>
                router.push({
                  pathname: "/rekap-detail" as any,
                  params: {
                    kkId: item.id,
                    nama: item.nama,
                    alamat: item.alamat,
                    month: String(selectedMonth + 1),
                    year: String(selectedYear),
                  },
                })
              }
            >
              <Text style={[styles.tdText, styles.colNo]}>{index + 1}</Text>
              <View style={styles.colName}>
                <Text style={styles.tdName} numberOfLines={1}>
                  {item.nama}
                </Text>
                <View style={styles.tdMeta}>
                  {item.rt ? (
                    <View style={styles.rtBadge}>
                      <Text style={styles.rtBadgeText}>{item.rt}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <Text style={[styles.tdText, styles.colScan]}>
                {item.totalScans}/{item.totalDays}
              </Text>
              <View style={styles.colPercent}>
                <Text
                  style={[
                    styles.tdText,
                    {
                      color:
                        item.percentage >= 80
                          ? COLORS.success
                          : item.percentage >= 50
                            ? COLORS.warning
                            : COLORS.error,
                      fontWeight: item.percentage < 30 ? 'bold' : 'normal',
                    },
                  ]}
                >
                  {item.percentage}%
                </Text>
                {item.percentage < 30 && (
                  <View style={styles.dangerDot} />
                )}
              </View>
            </TouchableOpacity>
          )}
          ListFooterComponent={
            <TouchableOpacity style={styles.exportBtn} onPress={exportToCSV}>
              <Text style={styles.exportBtnText}>📊 EXPORT CSV</Text>
            </TouchableOpacity>
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {kkList.length === 0 ? 'Tidak ada KK terdaftar' : 'Tidak ada data scan'}
            </Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  selectorContainer: {
    backgroundColor: COLORS.gray500,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.white,
  },
  selectorLabel: {
    color: COLORS.gray300,
    fontSize: 10,
    letterSpacing: 2,
    textAlign: "center",
    marginBottom: 8,
    textTransform: "uppercase",
    fontFamily: "SpaceGrotesk-Regular",
  },
  yearRow: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  arrowBtn: { paddingHorizontal: 10, paddingVertical: 10 },
  arrowText: {
    color: COLORS.white,
    fontSize: 14,
    fontFamily: "SpaceMono-Bold",
  },
  yearScrollContent: { alignItems: "center", gap: 8, paddingHorizontal: 5 },
  yearChip: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    marginHorizontal: 3,
  },
  yearChipActive: { backgroundColor: COLORS.white, borderColor: COLORS.white },
  yearChipText: {
    color: COLORS.gray300,
    fontSize: 16,
    fontFamily: "SpaceMono-Bold",
  },
  yearChipTextActive: {
    color: COLORS.black,
    fontSize: 18,
    fontFamily: "SpaceMono-Bold",
  },
  monthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
  },
  monthChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.gray300,
    minWidth: 50,
    alignItems: "center",
  },
  monthChipActive: { backgroundColor: COLORS.white, borderColor: COLORS.white },
  monthChipText: {
    color: COLORS.gray300,
    fontSize: 11,
    fontFamily: "SpaceMono-Bold",
  },
  monthChipTextActive: { color: COLORS.black },
  summaryRow: { flexDirection: "row", padding: 10, gap: 6 },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.gray500,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.white,
    borderRadius: 8,
    alignItems: "center",
  },
  summaryValue: {
    fontSize: 18,
    fontFamily: "DepartureMono-Regular",
    color: COLORS.white,
  },
  summaryLabel: {
    fontSize: 8,
    color: COLORS.gray300,
    marginTop: 3,
    letterSpacing: 1,
    fontFamily: "SpaceGrotesk-Regular",
    textAlign: 'center',
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: COLORS.white,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginHorizontal: 10,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    marginTop: 5,
  },
  thText: {
    fontFamily: "SpaceMono-Bold",
    fontSize: 10,
    color: COLORS.black,
    letterSpacing: 1,
  },
  tableList: { flex: 1, marginHorizontal: 10 },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
  },
  tableRowEven: { backgroundColor: "rgba(255,255,255,0.03)" },
  tableRowDanger: { 
    backgroundColor: "rgba(255,0,0,0.1)",
    borderLeftWidth: 3,
    borderLeftColor: COLORS.error,
  },
  tdText: {
    fontSize: 11,
    color: COLORS.white,
    fontFamily: "SpaceGrotesk-Regular",
  },
  tdName: {
    fontSize: 12,
    fontFamily: "SpaceMono-Bold",
    color: COLORS.white,
    marginBottom: 1,
  },
  colNo: { width: 25, textAlign: "center" },
  colName: { flex: 1, marginRight: 5 },
  colScan: { width: 55, textAlign: "center", fontSize: 10 },
  colPercent: { 
    width: 50, 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'flex-end',
    gap: 4,
  },
  dangerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.error,
  },
  exportBtn: {
    backgroundColor: COLORS.white,
    margin: 15,
    padding: 14,
    alignItems: "center",
    borderRadius: 8,
  },
  exportBtnText: {
    fontFamily: "SpaceMono-Bold",
    fontSize: 13,
    color: COLORS.black,
    letterSpacing: 2,
  },
  emptyText: {
    color: COLORS.gray400,
    textAlign: "center",
    marginTop: 40,
    fontSize: 14,
    fontFamily: "SpaceGrotesk-Regular",
  },
  tdMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  rtBadge: { backgroundColor: 'rgba(255,255,0,0.15)', borderWidth: 1, borderColor: COLORS.warning, borderRadius: 3, paddingHorizontal: 5, paddingVertical: 1 },
  rtBadgeText: { color: COLORS.warning, fontSize: 9, fontFamily: 'SpaceMono-Bold' },
});