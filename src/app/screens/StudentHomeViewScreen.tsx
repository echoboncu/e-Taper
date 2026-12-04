import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
  StatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';

const SKY = {
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 14 : 52;

const API_URL = 'https://taper-presensi.my.id/api/siswa_portal.php';

export default function StudentHomeView() {
  const { user, logout } = useAuth();
  const navigation = useNavigation();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState({
    profil: {},
    presensi_hari_ini: {
      tanggal: '',
      status: 'Belum Absen',
      keterangan: 'Belum ada catatan presensi hari ini',
      jam: '-',
      is_hadir: false,
    },
    rekap_absen: { H: 0, I: 0, S: 0, A: 0 },
    riwayat_absen: [],
    nilai_per_mapel: [],
    grafik_perkembangan: [],
  });

  const loadStudentHome = useCallback(
    async (isRefresh = false) => {
      const siswaId = user?.id_siswa || user?.id;
      if (!siswaId) {
        logout();
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const res = await fetch(
          `${API_URL}?action=get_dashboard&id=${encodeURIComponent(
            siswaId
          )}&id_siswa=${encodeURIComponent(siswaId)}`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${user?.token || ''}`,
            },
          }
        );
        const json = await res.json();
        if (json.success && json.data) {
          setDashboard(json.data);
        }
      } catch (_) {
        // Tetap tampilkan state default jika offline
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, logout]
  );

  useEffect(() => {
    loadStudentHome(false);
  }, [loadStudentHome]);

  const today = dashboard.presensi_hari_ini || {};
  const rekap = dashboard.rekap_absen || { H: 0, I: 0, S: 0, A: 0 };
  const mapelList = dashboard.nilai_per_mapel || [];
  const grafik = dashboard.grafik_perkembangan || [];
  const latestNilai = grafik.length > 0 ? grafik[grafik.length - 1] : null;

  // Hitung rata-rata keseluruhan dari semua mapel yang sudah punya nilai akhir
  const validMapel = mapelList.filter((m) => m.nilai_akhir !== null);
  const rataKeseluruhan =
    validMapel.length > 0
      ? (
          validMapel.reduce((acc, cur) => acc + Number(cur.nilai_akhir), 0) /
          validMapel.length
        ).toFixed(1)
      : '-';

  return (
    <View style={styles.root}>
      {/* 1. Header Sapaan Siswa */}
      <LinearGradient
        colors={[SKY.mid, SKY.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <Text style={styles.greeting}>Selamat Datang,</Text>
        <Text style={styles.studentName} numberOfLines={1}>
          {dashboard.profil?.nama_siswa || user?.nama || 'Siswa'}
        </Text>
        <Text style={styles.studentMeta}>
          NIS: {dashboard.profil?.nis || user?.nis || '-'} •{' '}
          {dashboard.profil?.nama_kelas || 'Kelas'}
        </Text>
      </LinearGradient>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={SKY.mid} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadStudentHome(true)}
              colors={[SKY.mid]}
            />
          }
        >
          {/* 2. Kartu Status Presensi Hari Ini */}
          <View
            style={[
              styles.todayCard,
              { borderLeftColor: today.is_hadir ? '#22C55E' : '#F59E0B' },
            ]}
          >
            <View
              style={[
                styles.todayIcon,
                { backgroundColor: today.is_hadir ? '#DCFCE7' : '#FEF3C7' },
              ]}
            >
              <Ionicons
                name={today.is_hadir ? 'checkmark-circle' : 'time'}
                size={28}
                color={today.is_hadir ? '#15803D' : '#D97706'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayLabel}>
                Status Kehadiran Hari Ini ({today.tanggal || '-'})
              </Text>
              <Text
                style={[
                  styles.todayStatus,
                  { color: today.is_hadir ? '#15803D' : '#B45309' },
                ]}
              >
                {today.status || 'Belum Absen'}
              </Text>
              <Text style={styles.todayDesc}>
                {today.keterangan}
                {today.jam && today.jam !== '-' ? ` • Pukul ${today.jam}` : ''}
              </Text>
            </View>
          </View>

          {/* 3. Ringkasan 4 Statistik Kehadiran */}
          <Text style={styles.sectionTitle}>Ringkasan Kehadiran</Text>
          <View style={styles.statsRow}>
            <View style={[styles.statBox, { backgroundColor: '#DCFCE7' }]}>
              <Text style={[styles.statNum, { color: '#15803D' }]}>{rekap.H}</Text>
              <Text style={[styles.statLbl, { color: '#15803D' }]}>Hadir</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: '#E0F2FE' }]}>
              <Text style={[styles.statNum, { color: '#0369A1' }]}>{rekap.I}</Text>
              <Text style={[styles.statLbl, { color: '#0369A1' }]}>Izin</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: '#FEF3C7' }]}>
              <Text style={[styles.statNum, { color: '#B45309' }]}>{rekap.S}</Text>
              <Text style={[styles.statLbl, { color: '#B45309' }]}>Sakit</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: '#FEE2E2' }]}>
              <Text style={[styles.statNum, { color: '#B91C1C' }]}>{rekap.A}</Text>
              <Text style={[styles.statLbl, { color: '#B91C1C' }]}>Alpa</Text>
            </View>
          </View>

          {/* 4. Ringkasan Performa Nilai & Pintasan ke Tab Nilai */}
          <Text style={styles.sectionTitle}>Performa Akademik</Text>
          <TouchableOpacity
            style={styles.academicCard}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Nilai & Absen')}
          >
            <View style={styles.academicTop}>
              <View style={styles.avgCircle}>
                <Text style={styles.avgLabel}>Rata-Rata</Text>
                <Text style={styles.avgVal}>{rataKeseluruhan}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.academicTitle}>
                  {mapelList.length} Mata Pelajaran Dinilai
                </Text>
                <Text style={styles.academicSub} numberOfLines={2}>
                  {latestNilai
                    ? `Nilai terbaru: ${latestNilai.label} (${latestNilai.mapel}) = ${latestNilai.nilai}`
                    : 'Belum ada nilai terbaru yang masuk'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
            </View>
          </TouchableOpacity>

          {/* 5. Riwayat Absensi 5 Hari Terakhir */}
          <Text style={styles.sectionTitle}>5 Catatan Presensi Terakhir</Text>
          <View style={styles.historyCard}>
            {(dashboard.riwayat_absen || []).slice(0, 5).length === 0 ? (
              <Text style={styles.emptyText}>Belum ada riwayat presensi.</Text>
            ) : (
              dashboard.riwayat_absen.slice(0, 5).map((item, idx) => (
                <View key={idx} style={styles.historyRow}>
                  <View>
                    <Text style={styles.historyDate}>{item.tanggal}</Text>
                    {item.jam && item.jam !== '-' ? (
                      <Text style={styles.historyJam}>Masuk: {item.jam}</Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor:
                          item.kode === 'H' ? '#DCFCE7' : '#FEF3C7',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: item.kode === 'H' ? '#15803D' : '#B45309' },
                      ]}
                    >
                      {item.status}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  header: {
    paddingTop: TOP_PADDING,
    paddingBottom: 24,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  greeting: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '600' },
  studentName: { color: '#fff', fontSize: 21, fontWeight: '800', marginTop: 2 },
  studentMeta: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 4 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 100 },

  todayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    elevation: 2,
  },
  todayIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  todayLabel: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  todayStatus: { fontSize: 18, fontWeight: '800', marginTop: 2 },
  todayDesc: { fontSize: 12, color: '#475569', marginTop: 2 },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
    marginLeft: 4,
  },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  statBox: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statNum: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 11, fontWeight: '700', marginTop: 2 },

  academicCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },
  academicTop: { flexDirection: 'row', alignItems: 'center' },
  avgCircle: {
    width: 62,
    height: 62,
    borderRadius: 16,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avgLabel: { fontSize: 10, fontWeight: '600', color: '#64748B' },
  avgVal: { fontSize: 18, fontWeight: '800', color: SKY.navy },
  academicTitle: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  academicSub: { fontSize: 12, color: '#64748B', marginTop: 3, lineHeight: 17 },

  historyCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    elevation: 2,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    fontSize: 13,
    paddingVertical: 12,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  historyDate: { fontSize: 13, fontWeight: '700', color: SKY.navy },
  historyJam: { fontSize: 11, color: '#64748B', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 12, fontWeight: '700' },
});