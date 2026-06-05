import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS, MONTHS } from "../../constants/Colors";
import { databaseService } from "../../services/database";

// ==========================================
// TIMEZONE WIB (UTC+7)
// ==========================================
const getNowWIB = () => {
  const now = new Date();
  const wibOffset = 7 * 60;
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + wibOffset * 60000);
};

const toDateStrWIB = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

// ==========================================
// LOGIKA PERIODE 7 HARI
// Periode 1: tgl 1-7, Periode 2: tgl 8-14,
// Periode 3: tgl 15-21, Periode 4: tgl 22-akhir bulan
// ==========================================
const getPeriodStart = (offset: number = 0): Date => {
  const now = getNowWIB();
  const date = now.getDate();

  // Tentukan periode saat ini (0-based)
  let currentPeriod: number;
  if (date <= 7) currentPeriod = 0;
  else if (date <= 14) currentPeriod = 1;
  else if (date <= 21) currentPeriod = 2;
  else currentPeriod = 3;

  // Hitung periode target
  const targetPeriod = currentPeriod + offset;

  // Hitung bulan dan periode dalam bulan
  let targetMonth = now.getMonth();
  let targetYear = now.getFullYear();
  let periodInMonth = targetPeriod;

  // Handle overflow/underflow bulan
  while (periodInMonth > 3) {
    periodInMonth -= 4;
    targetMonth++;
    if (targetMonth > 11) { targetMonth = 0; targetYear++; }
  }
  while (periodInMonth < 0) {
    periodInMonth += 4;
    targetMonth--;
    if (targetMonth < 0) { targetMonth = 11; targetYear--; }
  }

  // Tentukan tanggal mulai periode
  const startDays = [1, 8, 15, 22];
  const startDay = startDays[periodInMonth];

  return new Date(targetYear, targetMonth, startDay, 0, 0, 0, 0);
};

const getPeriodDates = (offset: number = 0): Date[] => {
  const start = getPeriodStart(offset);
  const year = start.getFullYear();
  const month = start.getMonth();
  const startDay = start.getDate();

  // Tentukan akhir periode
  let endDay: number;
  if (startDay === 1) endDay = 7;
  else if (startDay === 8) endDay = 14;
  else if (startDay === 15) endDay = 21;
  else {
    // Periode 4: sampai akhir bulan
    endDay = new Date(year, month + 1, 0).getDate();
  }

  const dates: Date[] = [];
  for (let d = startDay; d <= endDay; d++) {
    dates.push(new Date(year, month, d, 0, 0, 0, 0));
  }
  return dates;
};

// ==========================================
// TYPES
// ==========================================
type DailyStat = {
  date: string;
  dayName: string;
  dayNumber: number;
  month: number;
  count: number;
  persentase: number;
};

type DayDetail = {
  scanned: any[];
  empty: any[];
  belum: any[];
  loading: boolean;
};

export default function HistoryScreen() {
  const [loading, setLoading] = useState(true);
  const [periodOffset, setPeriodOffset] = useState(0);
  const [periodLabel, setPeriodLabel] = useState("");
  const [periodRange, setPeriodRange] = useState("");
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [totalKK, setTotalKK] = useState(0);
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([]);
  const [detailData, setDetailData] = useState<{ [date: string]: DayDetail }>({});

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const periodOffsetRef = useRef(periodOffset);
  const totalKKRef = useRef(totalKK);
  const expandedDayRef = useRef(expandedDay);

  useEffect(() => { periodOffsetRef.current = periodOffset; }, [periodOffset]);
  useEffect(() => { totalKKRef.current = totalKK; }, [totalKK]);
  useEffect(() => { expandedDayRef.current = expandedDay; }, [expandedDay]);

  useFocusEffect(
    useCallback(() => {
      loadHistory();

      intervalRef.current = setInterval(() => {
        loadHistorySilent();
      }, 15000);

      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      };
    }, [periodOffset]),
  );

  const loadHistory = async () => {
    setLoading(true);
    setExpandedDay(null);
    setDetailData({});

    try {
      const total = await databaseService.getTotalKK();
      setTotalKK(total);
      totalKKRef.current = total;
    } catch {
      totalKKRef.current = 59;
    }

    await fetchStats();
    setLoading(false);
  };

  const loadHistorySilent = async () => {
    await fetchStats();
    const currentExpanded = expandedDayRef.current;
    if (currentExpanded) loadDayDetail(currentExpanded, true);
  };

  const fetchStats = async () => {
    try {
      const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
      const dates = getPeriodDates(periodOffsetRef.current);

      // Label periode
      const firstDate = dates[0];
      const lastDate = dates[dates.length - 1];
      const monthName = MONTHS[firstDate.getMonth()];
      const year = firstDate.getFullYear();
      const startDay = firstDate.getDate();
      const endDay = lastDate.getDate();

      setPeriodLabel(`${monthName} ${year}`);
      setPeriodRange(
        `${toDateStrWIB(firstDate)} — ${toDateStrWIB(lastDate)}`
      );

      // Fetch count semua hari paralel
      const dateStrs = dates.map((d) => toDateStrWIB(d));
      const counts = await Promise.all(
        dateStrs.map((ds) => databaseService.getTodayScans(ds))
      );

      const kk = totalKKRef.current || 59;

      const stats: DailyStat[] = dates.map((d, i) => ({
        date: dateStrs[i],
        dayName: dayNames[d.getDay()],
        dayNumber: d.getDate(),
        month: d.getMonth(),
        count: counts[i],
        persentase: kk > 0 ? Math.round((counts[i] / kk) * 100) : 0,
      }));

      setDailyStats(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  const loadDayDetail = async (dateStr: string, forceReload = false) => {
    if (detailData[dateStr] && !detailData[dateStr].loading && !forceReload) return;

    setDetailData((prev) => ({
      ...prev,
      [dateStr]: { scanned: [], empty: [], belum: [], loading: true },
    }));

    try {
      const [allKK, scans, emptyNotes] = await Promise.all([
        databaseService.getAllKK(),
        databaseService.getScansInRange(dateStr, dateStr),
        databaseService.getEmptyNotesInRange(dateStr, dateStr),
      ]);

      const scannedIds = scans.map((s: any) => s.kkId);
      const emptyIds = emptyNotes
        .filter((n: any) => {
          const nd = n.timestamp?.toDate?.()?.toISOString?.()?.split("T")[0];
          return nd === dateStr;
        })
        .map((n: any) => n.kkId);

      const scanned = allKK.filter((k: any) => scannedIds.includes(k.id));
      const empty = allKK.filter((k: any) => emptyIds.includes(k.id));
      const belum = allKK.filter(
        (k: any) => !scannedIds.includes(k.id) && !emptyIds.includes(k.id),
      );

      setDetailData((prev) => ({
        ...prev,
        [dateStr]: { scanned, empty, belum, loading: false },
      }));
    } catch (error) {
      console.error("Error loading detail:", error);
      setDetailData((prev) => ({
        ...prev,
        [dateStr]: { scanned: [], empty: [], belum: [], loading: false },
      }));
    }
  };

  const handleToggleDay = (dateStr: string) => {
    if (expandedDay === dateStr) {
      setExpandedDay(null);
    } else {
      setExpandedDay(dateStr);
      loadDayDetail(dateStr);
    }
  };

  const isToday = (d: string) => d === toDateStrWIB(getNowWIB());
  const isCurrentPeriod = periodOffset === 0;

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.topBarTitle}>HISTORY SCAN</Text>
      </View>

      {/* Navigasi Periode */}
      <View style={styles.nav}>
        <TouchableOpacity
          onPress={() => setPeriodOffset((o) => o - 1)}
          style={styles.navBtn}
        >
          <Text style={styles.navText}>◀</Text>
        </TouchableOpacity>

        <View style={styles.navMid}>
          <Text style={styles.navLabel}>{periodLabel}</Text>
          <Text style={styles.navRange}>{periodRange}</Text>
          {!isCurrentPeriod && (
            <TouchableOpacity
              onPress={() => setPeriodOffset(0)}
              style={styles.todayBtn}
            >
              <Text style={styles.todayBtnText}>📅 Periode Ini</Text>
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          onPress={() => !isCurrentPeriod && setPeriodOffset((o) => o + 1)}
          style={[styles.navBtn, isCurrentPeriod && styles.navBtnOff]}
          disabled={isCurrentPeriod}
        >
          <Text style={[styles.navText, isCurrentPeriod && styles.navTextOff]}>
            ▶
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={COLORS.white}
          style={{ marginTop: 50 }}
        />
      ) : (
        <ScrollView style={styles.list}>
          {dailyStats.map((day: DailyStat) => {
            const today = isToday(day.date);
            const isExpanded = expandedDay === day.date;
            const detail = detailData[day.date];
            const isLoadingDetail = detail?.loading;

            return (
              <View
                key={day.date}
                style={[styles.card, today && styles.cardToday]}
              >
                <TouchableOpacity
                  style={styles.cardHeader}
                  onPress={() => handleToggleDay(day.date)}
                  activeOpacity={0.7}
                >
                  <View style={styles.cardLeft}>
                    <View style={[styles.badge, today && styles.badgeToday]}>
                      <Text style={styles.badgeDay}>{day.dayName}</Text>
                      <Text style={styles.badgeNum}>{day.dayNumber}</Text>
                      <Text style={styles.badgeMonth}>
                        {MONTHS[day.month].substring(0, 3)}
                      </Text>
                    </View>
                    {today && <Text style={styles.todayBadge}>TODAY</Text>}
                  </View>

                  <View style={styles.cardMid}>
                    <View style={styles.bar}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${Math.min(day.persentase, 100)}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.barText}>{day.persentase}%</Text>
                  </View>

                  <View style={styles.cardRight}>
                    <Text style={styles.countText}>
                      <Text style={{ color: COLORS.success }}>{day.count}</Text>
                      <Text style={{ fontSize: 11, color: COLORS.white }}>
                        /{totalKK}
                      </Text>
                    </Text>
                    <Text style={styles.expandIcon}>
                      {isExpanded ? "▲" : "▼"}
                    </Text>
                  </View>
                </TouchableOpacity>

                {isExpanded && (
                  <View style={styles.detail}>
                    {isLoadingDetail ? (
                      <ActivityIndicator
                        size="small"
                        color={COLORS.white}
                        style={{ padding: 10 }}
                      />
                    ) : detail ? (
                      <>
                        {detail.scanned.length > 0 && (
                          <View style={styles.dList}>
                            <Text style={styles.dTitle}>
                              ✅ Sudah Scan ({detail.scanned.length})
                            </Text>
                            {detail.scanned.map((kk: any, i: number) => (
                              <Text key={kk.id} style={styles.dNameDone}>
                                {i + 1}. {kk.nama} - {kk.alamat}
                              </Text>
                            ))}
                          </View>
                        )}
                        {detail.empty.length > 0 && (
                          <View style={styles.dList}>
                            <Text style={styles.dTitleEmpty}>
                              🏠 Kosong ({detail.empty.length})
                            </Text>
                            {detail.empty.map((kk: any, i: number) => (
                              <Text key={kk.id} style={styles.dNameEmpty}>
                                {i + 1}. {kk.nama}
                              </Text>
                            ))}
                          </View>
                        )}
                        {detail.belum.length > 0 &&
                          detail.belum.length < totalKK && (
                            <Text style={styles.dInfo}>
                              Belum scan: {detail.belum.length} KK
                            </Text>
                          )}
                      </>
                    ) : null}
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.black },
  topBar: {
    backgroundColor: COLORS.gray500,
    padding: 14,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.white,
    alignItems: "center",
  },
  topBarTitle: {
    fontSize: 16,
    fontFamily: "SpaceMono-Bold",
    color: COLORS.white,
    letterSpacing: 3,
  },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.1)",
  },
  navBtn: { padding: 12 },
  navText: { color: COLORS.white, fontSize: 16, fontFamily: "SpaceMono-Bold" },
  navBtnOff: { opacity: 0.3 },
  navTextOff: { color: COLORS.gray500 },
  navMid: { flex: 1, alignItems: "center" },
  navLabel: { fontSize: 15, fontFamily: "SpaceMono-Bold", color: COLORS.white },
  navRange: { fontSize: 9, color: COLORS.gray400, marginTop: 2 },
  todayBtn: {
    backgroundColor: COLORS.success,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    marginTop: 4,
  },
  todayBtnText: {
    fontSize: 9,
    color: COLORS.black,
    fontFamily: "SpaceMono-Bold",
  },
  list: { padding: 12 },
  card: {
    backgroundColor: COLORS.gray500,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    overflow: "hidden",
  },
  cardToday: { borderColor: COLORS.success, borderWidth: 2 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
  },
  cardLeft: { width: 60, alignItems: "center" },
  badge: {
    backgroundColor: COLORS.black,
    padding: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  badgeToday: { borderWidth: 1, borderColor: COLORS.success },
  badgeDay: {
    fontSize: 10,
    fontFamily: "SpaceMono-Bold",
    color: COLORS.gray300,
  },
  badgeNum: {
    fontSize: 20,
    fontFamily: "DepartureMono-Regular",
    color: COLORS.white,
  },
  badgeMonth: { fontSize: 9, color: COLORS.gray400 },
  todayBadge: {
    fontSize: 7,
    color: COLORS.success,
    fontFamily: "SpaceMono-Bold",
    backgroundColor: "rgba(0,255,0,0.2)",
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
    marginTop: 3,
    overflow: "hidden",
  },
  cardMid: { flex: 1, marginHorizontal: 15, alignItems: "center" },
  bar: {
    height: 6,
    backgroundColor: COLORS.black,
    borderRadius: 3,
    width: "100%",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  barFill: { height: "100%", backgroundColor: COLORS.success, borderRadius: 3 },
  barText: { fontSize: 9, color: COLORS.gray300, marginTop: 4 },
  cardRight: { width: 55, alignItems: "center" },
  countText: { fontSize: 16, fontFamily: "SpaceMono-Bold" },
  expandIcon: { fontSize: 9, color: COLORS.gray400, marginTop: 3 },
  detail: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
    padding: 12,
  },
  dList: { marginBottom: 10 },
  dTitle: {
    fontSize: 12,
    fontFamily: "SpaceMono-Bold",
    color: COLORS.success,
    marginBottom: 6,
  },
  dTitleEmpty: {
    fontSize: 12,
    fontFamily: "SpaceMono-Bold",
    color: COLORS.error,
    marginBottom: 6,
  },
  dNameDone: {
    fontSize: 11,
    color: COLORS.white,
    paddingVertical: 2,
    fontFamily: "SpaceGrotesk-Regular",
  },
  dNameEmpty: {
    fontSize: 11,
    color: COLORS.gray300,
    paddingVertical: 2,
    fontFamily: "SpaceGrotesk-Regular",
  },
  dInfo: {
    fontSize: 10,
    color: COLORS.gray400,
    textAlign: "center",
    marginTop: 5,
  },
});