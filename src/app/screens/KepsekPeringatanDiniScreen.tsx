// src/screens/KepsekPeringatanDiniScreen.tsx
import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Pressable,
  Modal,
  ActivityIndicator,
  Platform,
  StatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};
const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 14 : 56;
const API_BASE = 'https://taper-presensi.my.id/api';

export default function KepsekPeringatanDiniScreen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rawanAlpa, setRawanAlpa] = useState<any[]>([]);

  // State Modal Detail Absensi Siswa
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedSiswa, setSelectedSiswa] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<any>(null);
  const [filterRiwayat, setFilterRiwayat] = useState<'ALL' | 'A'>('A');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const uid = user?.id || user?.id_kepsek || '';
      const res = await fetch(
        `${API_BASE}/kepsek_dashboard.php?id=${encodeURIComponent(uid)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setRawanAlpa(
          Array.isArray(json.data.siswa_rawan_alpa)
            ? json.data.siswa_rawan_alpa
            : []
        );
      }
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.id_kepsek, user?.token]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  // Ambil detail absensi saat siswa diklik
  const handleSelectSiswa = async (siswa: any) => {
    setSelectedSiswa(siswa);
    setDetailData(null);
    setFilterRiwayat('A');
    setModalVisible(true);
    setDetailLoading(true);

    try {
      const uid = user?.id || user?.id_kepsek || '';
      const res = await fetch(
        `${API_BASE}/kepsek_dashboard.php?action=detail_siswa&id=${encodeURIComponent(
          uid
        )}&id_siswa=${encodeURIComponent(siswa.id_siswa)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setDetailData(json.data);
      }
    } catch (_) {
    } finally {
      setDetailLoading(false);
    }
  };

  const riwayatList = useMemo(() => {
    const raw = Array.isArray(detailData?.riwayat) ? detailData.riwayat : [];
    if (filterRiwayat === 'A') {
      return raw.filter((r: any) => r.kode === 'A');
    }
    return raw;
  }, [detailData?.riwayat, filterRiwayat]);

  const getBadgeStyle = (kode: string) => {
    switch (kode) {
      case 'H':
        return { bg: '#DCFCE7', col: '#15803D', label: 'Hadir' };
      case 'T':
        return { bg: '#FFEDD5', col: '#C2410C', label: 'Terlambat' };
      case 'I':
        return { bg: '#DBEAFE', col: '#1D4ED8', label: 'Izin' };
      case 'S':
        return { bg: '#FEF3C7', col: '#B45309', label: 'Sakit' };
      case 'A':
      default:
        return { bg: '#FEE2E2', col: '#DC2626', label: 'Alpa' };
    }
  };

  const rekap = detailData?.rekap || {};

  return (
    <View style={styles.root}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />
      <LinearGradient colors={['#F97316', '#EF4444']} style={styles.header}>
        <Text style={styles.headerTitle}>Peringatan Dini Siswa</Text>
        <Text style={styles.headerSub}>
          Ketuk nama siswa untuk melihat riwayat tanggal & jam Alpa bulan ini
        </Text>
      </LinearGradient>

      <View style={styles.body}>
        {loading ? (
          <ActivityIndicator color="#EF4444" style={{ marginTop: 30 }} />
        ) : (
          <FlatList
            data={rawanAlpa}
            keyExtractor={(item, idx) => String(item.id_siswa || idx)}
            contentContainerStyle={{ paddingBottom: 100 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.safeBox}>
                <Ionicons name="shield-checkmark" size={40} color="#15803D" />
                <Text style={styles.safeTitle}>Kondisi Terkendali</Text>
                <Text style={styles.safeSub}>
                  Tidak ada siswa dengan akumulasi Alpa ≥ 3 kali pada bulan ini.
                </Text>
              </View>
            }
            renderItem={({ item: s, index }) => (
              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => handleSelectSiswa(s)}
                style={styles.alertCard}
              >
                <View style={styles.numBox}>
                  <Text style={styles.numText}>{index + 1}</Text>
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.siswaName} numberOfLines={1}>
                    {s.nama_siswa}
                  </Text>
                  <Text style={styles.siswaKelas}>
                    Kelas {s.nama_kelas} • Ketuk untuk detail
                  </Text>
                </View>
                <View style={styles.alpaBadge}>
                  <Text style={styles.alpaText}>{s.jml_alpa}x Alpa</Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color="#94A3B8"
                  style={{ marginLeft: 6 }}
                />
              </TouchableOpacity>
            )}
          />
        )}
      </View>

      {/* ── MODAL DETAIL ABSENSI SISWA ── */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            {/* Header Modal */}
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {selectedSiswa?.nama_siswa || 'Detail Absensi Siswa'}
                </Text>
                <Text style={styles.modalSub}>
                  Kelas {selectedSiswa?.nama_kelas || '-'}
                  {detailData?.profil?.nis
                    ? ` • NIS: ${detailData.profil.nis}`
                    : ''}{' '}
                  • Bulan {detailData?.bulan || ''}
                </Text>
              </View>
              <Pressable
                hitSlop={8}
                onPress={() => setModalVisible(false)}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={SKY.navy} />
              </Pressable>
            </View>

            {detailLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" color={SKY.mid} />
                <Text style={styles.loadingText}>
                  Memuat riwayat presensi siswa...
                </Text>
              </View>
            ) : (
              <>
                {/* 5 Badge Ringkasan Bulan Ini */}
                <View style={styles.summaryRow}>
                  {[
                    { c: 'H', l: 'Hadir', v: rekap.H ?? 0, bg: '#DCFCE7', col: '#15803D' },
                    { c: 'T', l: 'Telat', v: rekap.T ?? 0, bg: '#FFEDD5', col: '#C2410C' },
                    { c: 'I', l: 'Izin', v: rekap.I ?? 0, bg: '#DBEAFE', col: '#1D4ED8' },
                    { c: 'S', l: 'Sakit', v: rekap.S ?? 0, bg: '#FEF3C7', col: '#B45309' },
                    { c: 'A', l: 'Alpa', v: rekap.A ?? 0, bg: '#FEE2E2', col: '#DC2626' },
                  ].map((b) => (
                    <View
                      key={b.c}
                      style={[styles.sumBox, { backgroundColor: b.bg }]}
                    >
                      <Text style={[styles.sumVal, { color: b.col }]}>
                        {b.v}
                      </Text>
                      <Text style={[styles.sumLbl, { color: b.col }]}>
                        {b.l}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Filter Tab Riwayat */}
                <View style={styles.filterRow}>
                  <Pressable
                    onPress={() => setFilterRiwayat('A')}
                    style={[
                      styles.filterBtn,
                      filterRiwayat === 'A' && styles.filterBtnActiveRed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterBtnText,
                        filterRiwayat === 'A' && { color: '#fff' },
                      ]}
                    >
                      Catatan Alpa ({rekap.A ?? 0})
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setFilterRiwayat('ALL')}
                    style={[
                      styles.filterBtn,
                      filterRiwayat === 'ALL' && styles.filterBtnActiveBlue,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterBtnText,
                        filterRiwayat === 'ALL' && { color: '#fff' },
                      ]}
                    >
                      Semua Riwayat ({detailData?.riwayat?.length ?? 0})
                    </Text>
                  </Pressable>
                </View>

                {/* Daftar Log Tanggal & Mata Pelajaran */}
                <FlatList
                  data={riwayatList}
                  keyExtractor={(_, idx) => String(idx)}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 24 }}
                  ListEmptyComponent={
                    <Text style={styles.emptyLog}>
                      Tidak ada catatan presensi pada filter ini.
                    </Text>
                  }
                  renderItem={({ item: log }) => {
                    const st = getBadgeStyle(log.kode);
                    return (
                      <View style={styles.logRow}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text style={styles.logDate}>
                            {log.hari ? `${log.hari}, ` : ''}
                            {log.tanggal}
                          </Text>
                          <Text style={styles.logMapel} numberOfLines={1}>
                            {log.nama_mapel}
                            {log.jamke && log.jamke !== '-'
                              ? ` (Jam ${log.jamke})`
                              : ''}
                          </Text>
                          {log.nama_guru && log.nama_guru !== '-' ? (
                            <Text style={styles.logGuru} numberOfLines={1}>
                              Guru: {log.nama_guru}
                            </Text>
                          ) : null}
                        </View>
                        <View
                          style={[styles.logPill, { backgroundColor: st.bg }]}
                        >
                          <Text style={[styles.logPillText, { color: st.col }]}>
                            {st.label}
                          </Text>
                        </View>
                      </View>
                    );
                  }}
                />
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  header: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 22,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '800' },
  headerSub: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 12,
    marginTop: 4,
  },
  body: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
  safeBox: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    marginTop: 20,
  },
  safeTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#15803D',
    marginTop: 10,
  },
  safeSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#EF4444',
    elevation: 2,
  },
  numBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  numText: { fontSize: 12, fontWeight: '800', color: '#DC2626' },
  siswaName: { fontSize: 14, fontWeight: '800', color: SKY.navy },
  siswaKelas: { fontSize: 11, color: '#64748B', marginTop: 2 },
  alpaBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  alpaText: { fontSize: 11, fontWeight: '800', color: '#DC2626' },

  /* Modal Detail Absensi Siswa */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    height: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: SKY.navy },
  modalSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalLoading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: { fontSize: 12, color: '#64748B', marginTop: 10 },
  summaryRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  sumBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  sumVal: { fontSize: 16, fontWeight: '800' },
  sumLbl: { fontSize: 10, fontWeight: '700', marginTop: 1 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filterBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  filterBtnActiveRed: { backgroundColor: '#EF4444' },
  filterBtnActiveBlue: { backgroundColor: SKY.mid },
  filterBtnText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  logDate: { fontSize: 12, fontWeight: '800', color: SKY.navy },
  logMapel: { fontSize: 12, fontWeight: '600', color: '#334155', marginTop: 2 },
  logGuru: { fontSize: 11, color: '#64748B', marginTop: 1 },
  logPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  logPillText: { fontSize: 10, fontWeight: '800' },
  emptyLog: {
    textAlign: 'center',
    color: '#64748B',
    fontSize: 12,
    marginTop: 24,
  },
});