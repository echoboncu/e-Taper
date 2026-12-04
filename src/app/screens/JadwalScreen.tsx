import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';

const API_URL = 'https://taper-presensi.my.id/api/jadwal_hari_ini.php';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 56;

const MAPEL_COLORS = {
  'Konsentrasi RPL': '#4FACFE',
  'Pemrograman Web': '#8B5CF6',
  'Basis Data': '#22C55E',
  'Pemrograman Mobile': '#F59E0B',
  'PKK': '#F97316',
  'Matematika': '#EF4444',
  'Bahasa Indonesia': '#EC4899',
};

const FALLBACK_COLORS = ['#4FACFE', '#8B5CF6', '#22C55E', '#F59E0B', '#F97316', '#EC4899'];

function getMapelColor(mapelName, index) {
  return MAPEL_COLORS[mapelName] || FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

export default function JadwalScreen() {
  const navigation = useNavigation();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [hariIni, setHariIni] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [listJadwal, setListJadwal] = useState([]);

  const fetchJadwalHariIni = async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true);
      setErrorMsg(null);

      const idGuru = user?.id;
      if (!idGuru) {
        setErrorMsg('Sesi guru tidak ditemukan. Silakan login ulang.');
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const response = await fetch(`${API_URL}?id_guru=${idGuru}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}),
        },
      });

      const json = await response.json();

      if (json.success && json.data) {
        setHariIni(json.data.hari_ini || '');
        setTanggal(json.data.tanggal || '');
        setListJadwal(json.data.jadwal || []);
      } else {
        setErrorMsg(json.message || 'Gagal memuat jadwal.');
        setListJadwal([]);
      }
    } catch (err) {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (user?.id) {
        fetchJadwalHariIni();
      }
    }, [user?.id])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchJadwalHariIni(true);
  };

  // ✅ Klik jadwal -> kirim parameter ke PresensiScreen
  const handlePressJadwal = (item) => {
    navigation.navigate('Presensi', {
      id_mengajar: item.id_mengajar,
      kelas: item.nama_kelas,
      mapel: item.mapel,
      jamKe: item.jamke_raw,
      hari: item.hari,
      action: item.action,
    });
  };

  return (
    <View style={styles.root}>
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      <LinearGradient
        colors={[SKY.mid, SKY.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>Jadwal Mengajar</Text>
            <Text style={styles.headerSub}>
              {user?.nama ? `Halo, ${user.nama}` : 'Presensi Kehadiran Hari Ini'}
            </Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="calendar" size={22} color="#fff" />
          </View>
        </View>

        <View style={styles.todayBanner}>
          <View style={styles.todayLeft}>
            <Ionicons name="today-outline" size={18} color="#fff" />
            <Text style={styles.todayText}>
              {hariIni ? `${hariIni}, ${tanggal}` : 'Memuat tanggal...'}
            </Text>
          </View>
          <View style={styles.todayBadge}>
            <Text style={styles.todayBadgeText}>{listJadwal.length} Jadwal</Text>
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={SKY.mid} />
          <Text style={styles.loadingText}>Memuat jadwal hari ini...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={48} color="#EF4444" />
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => fetchJadwalHariIni()}>
            <Text style={styles.retryBtnText}>Coba Lagi</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[SKY.mid]}
            />
          }
        >
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>Daftar Kelas Hari Ini</Text>
            <Text style={styles.listSub}>Ketuk jadwal untuk presensi</Text>
          </View>

          {listJadwal.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="cafe-outline" size={52} color="#B0BEC5" />
              <Text style={styles.emptyText}>Tidak ada jadwal mengajar hari ini!</Text>
            </View>
          ) : (
            listJadwal.map((item, idx) => {
              const color = getMapelColor(item.mapel, idx);
              const isEdit = item.sudah_absen;

              return (
                <TouchableOpacity
                  key={item.id_mengajar}
                  style={styles.jadwalCard}
                  activeOpacity={0.8}
                  onPress={() => handlePressJadwal(item)}
                >
                  <View style={[styles.jamBadge, { backgroundColor: `${color}15` }]}>
                    <Text style={[styles.jamKe, { color }]}>Jam Ke</Text>
                    <Text style={[styles.jamWaktu, { color }]}>
                      {item.jam_mulai} - {item.jam_selesai}
                    </Text>
                  </View>

                  <View style={[styles.colorBar, { backgroundColor: color }]} />

                  <View style={styles.jadwalDetail}>
                    <Text style={styles.mapelName} numberOfLines={1}>
                      {item.mapel}
                    </Text>
                    <View style={styles.kelasRow}>
                      <Ionicons name="school-outline" size={13} color="#8A98A5" />
                      <Text style={styles.kelasText}>{item.nama_kelas}</Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.actionPill,
                      isEdit ? styles.actionEdit : styles.actionMasuk,
                    ]}
                  >
                    <Ionicons
                      name={isEdit ? 'checkmark-circle' : 'enter-outline'}
                      size={14}
                      color={isEdit ? '#D97706' : SKY.navy}
                    />
                    <Text
                      style={[
                        styles.actionText,
                        { color: isEdit ? '#D97706' : SKY.navy },
                      ]}
                    >
                      {isEdit ? 'Edit' : 'Masuk'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  header: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 2 },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  todayLeft: { flexDirection: 'row', alignItems: 'center' },
  todayText: { color: '#fff', fontSize: 14, fontWeight: '700', marginLeft: 8 },
  todayBadge: {
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  todayBadgeText: { color: SKY.mid, fontSize: 12, fontWeight: '800' },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  loadingText: { marginTop: 12, fontSize: 14, color: '#6B7A88' },
  errorText: { marginTop: 12, fontSize: 14, color: '#EF4444', textAlign: 'center' },
  retryBtn: {
    marginTop: 16,
    backgroundColor: SKY.mid,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  listContent: { padding: 16, paddingBottom: 100 },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  listTitle: { fontSize: 17, fontWeight: '800', color: SKY.navy },
  listSub: { fontSize: 11, color: '#8A98A5' },
  jadwalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  jamBadge: {
    width: 64,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    marginRight: 10,
  },
  jamKe: { fontSize: 11, fontWeight: '700' },
  jamWaktu: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  colorBar: { width: 4, height: 40, borderRadius: 2, marginRight: 12 },
  jadwalDetail: { flex: 1, paddingRight: 8 },
  mapelName: { fontSize: 15, fontWeight: '700', color: SKY.navy, marginBottom: 4 },
  kelasRow: { flexDirection: 'row', alignItems: 'center' },
  kelasText: { fontSize: 12, color: '#8A98A5', marginLeft: 4 },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
  },
  actionMasuk: { backgroundColor: '#E0F2FE' },
  actionEdit: { backgroundColor: '#FEF3C7' },
  actionText: { fontSize: 12, fontWeight: '800' },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 14, color: '#8A98A5', marginTop: 10, fontWeight: '600' },
});