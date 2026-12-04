// src/screens/NilaiSiswaScreen.js
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 52;

const API_URL = 'https://taper-presensi.my.id/api/siswa_portal.php';

export default function NilaiSiswaScreen({ onClose }) {
  const { user } = useAuth();
  const route = useRoute();
  const lastHandledRefreshTsRef = useRef(null);

  const initialTargetTab = String(
    route?.params?.targetTab || ''
  ).toLowerCase();
  const [tab, setTab] = useState(
    initialTargetTab === 'absen' || initialTargetTab === 'absensi'
      ? 'absensi'
      : 'nilai'
  ); // 'nilai' | 'absensi'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedMapel, setExpandedMapel] = useState({});
  const [highlightedKategoriId, setHighlightedKategoriId] = useState(null);
  const [highlightedTanggal, setHighlightedTanggal] = useState('');

  const [data, setData] = useState({
    profil: {},
    presensi_hari_ini: {
      tanggal: '',
      status: 'Belum Absen',
      keterangan: '',
      jam: '-',
      is_hadir: false,
    },
    rekap_absen: { H: 0, I: 0, S: 0, A: 0 },
    riwayat_absen: [],
    nilai_per_mapel: [],
    grafik_perkembangan: [],
  });

  const applyTargetParams = useCallback((params) => {
    if (!params) return;
    const targetTab = String(params.targetTab || '').toLowerCase();
    if (targetTab === 'absen' || targetTab === 'absensi') {
      setTab('absensi');
    } else if (targetTab === 'nilai') {
      setTab('nilai');
    }

    if (params.id_mapel) {
      setExpandedMapel((prev) => ({
        ...prev,
        [Number(params.id_mapel)]: true,
        [String(params.id_mapel)]: true,
      }));
    }

    if (params.id_kategori) {
      setHighlightedKategoriId(Number(params.id_kategori));
    }

    if (params.tanggal) {
      setHighlightedTanggal(String(params.tanggal));
    }
  }, []);

  const fetchDashboard = useCallback(
    async (isRefresh = false) => {
      const siswaId = user?.id_siswa || user?.id;
      if (!siswaId) {
        setErrorMsg('ID Siswa tidak ditemukan. Silakan login ulang.');
        setLoading(false);
        return;
      }

      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');

      try {
        const res = await fetch(
          `${API_URL}?action=get_dashboard&id=${encodeURIComponent(
            siswaId
          )}&id_siswa=${encodeURIComponent(siswaId)}&_t=${Date.now()}`,
          {
            cache: 'no-store',
            headers: {
              Accept: 'application/json',
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              Pragma: 'no-cache',
              Authorization: `Bearer ${user?.token || ''}`,
            },
          }
        );
        const raw = await res.text();
        let json;
        try {
          json = JSON.parse(raw);
        } catch (_) {
          throw new Error(`HTTP ${res.status}: Respon server tidak valid.`);
        }

        if (json.success && json.data) {
          setData(json.data);
          if (json.data.nilai_per_mapel?.length > 0) {
            const notifMapelId = route?.params?.id_mapel;
            const notifKategoriId = Number(route?.params?.id_kategori || 0);
            const firstId = json.data.nilai_per_mapel[0].id_mapel;

            setExpandedMapel((prev) => {
              const next = { ...prev };
              if (notifMapelId) {
                next[Number(notifMapelId)] = true;
                next[String(notifMapelId)] = true;
              } else if (notifKategoriId > 0) {
                // Cari otomatis id_mapel yang memiliki id_kategori dari notifikasi
                const matchedMapel = json.data.nilai_per_mapel.find((m) =>
                  (m.items || []).some(
                    (it) => Number(it.id_kategori) === notifKategoriId
                  )
                );
                if (matchedMapel) {
                  next[matchedMapel.id_mapel] = true;
                  next[String(matchedMapel.id_mapel)] = true;
                }
              } else if (Object.keys(next).length === 0) {
                next[firstId] = true;
              }
              return next;
            });
          }
        } else {
          setErrorMsg(json.message || 'Gagal memuat data siswa.');
        }
      } catch (e) {
        setErrorMsg(e?.message || 'Tidak dapat terhubung ke server.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id_siswa, user?.id, user?.token, route?.params?.id_mapel, route?.params?.id_kategori]
  );

  // Tangani ketukan banner notifikasi secara instan (baik saat layar sudah aktif maupun baru dibuka)
  useEffect(() => {
    const params = route?.params;
    if (!params) return;

    applyTargetParams(params);

    if (
      params.refreshTs &&
      lastHandledRefreshTsRef.current !== params.refreshTs
    ) {
      lastHandledRefreshTsRef.current = params.refreshTs;
      fetchDashboard(false);
    }
  }, [
    route?.params?.targetTab,
    route?.params?.id_mapel,
    route?.params?.id_kategori,
    route?.params?.tanggal,
    route?.params?.refreshTs,
    applyTargetParams,
    fetchDashboard,
  ]);

  // Muat ulang data setiap layar difokuskan
  useFocusEffect(
    useCallback(() => {
      applyTargetParams(route?.params);
      fetchDashboard(false);
    }, [fetchDashboard, applyTargetParams, route?.params?.targetTab, route?.params?.id_mapel, route?.params?.id_kategori, route?.params?.tanggal])
  );

  const toggleMapel = (idMapel) => {
    setExpandedMapel((prev) => ({ ...prev, [idMapel]: !prev[idMapel] }));
  };

  const rekap = data.rekap_absen || { H: 0, I: 0, S: 0, A: 0 };
  const grafik = data.grafik_perkembangan || [];
  const mapelList = data.nilai_per_mapel || [];

  return (
    <View style={styles.root}>
      {/* ── Header ── */}
      <LinearGradient
        colors={[SKY.mid, SKY.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerRow}>
          {typeof onClose === 'function' && (
            <TouchableOpacity style={styles.backBtn} onPress={onClose}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Portal Akademik Siswa</Text>
            <Text style={styles.headerSub}>
              {data.profil?.nama_siswa || user?.nama || 'Siswa'} •{' '}
              {data.profil?.nama_kelas || 'Kelas'}
            </Text>
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={SKY.mid} />
          <Text style={styles.loadingText}>Memuat presensi & nilai...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchDashboard(true)}
              colors={[SKY.mid]}
            />
          }
        >
          {errorMsg ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color="#B91C1C" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* ── Tab Switcher: Nilai & Grafik vs Riwayat Absensi ── */}
          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tabBtn, tab === 'nilai' && styles.tabBtnActive]}
              onPress={() => setTab('nilai')}
            >
              <Ionicons
                name="stats-chart"
                size={16}
                color={tab === 'nilai' ? '#fff' : SKY.navy}
              />
              <Text
                style={[
                  styles.tabText,
                  tab === 'nilai' && styles.tabTextActive,
                ]}
              >
                Nilai & Grafik ({mapelList.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, tab === 'absensi' && styles.tabBtnActive]}
              onPress={() => setTab('absensi')}
            >
              <Ionicons
                name="calendar"
                size={16}
                color={tab === 'absensi' ? '#fff' : SKY.navy}
              />
              <Text
                style={[
                  styles.tabText,
                  tab === 'absensi' && styles.tabTextActive,
                ]}
              >
                Riwayat Absensi
              </Text>
            </TouchableOpacity>
          </View>

          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAB 1: GRAFIK PERKEMBANGAN & TRANSPARANSI NILAI         */}
          {/* ═══════════════════════════════════════════════════════ */}
          {tab === 'nilai' && (
            <View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Grafik Perkembangan Nilai</Text>
                <Text style={styles.cardSub}>
                  10 penilaian terbaru dari seluruh mata pelajaran
                </Text>

                {grafik.length === 0 ? (
                  <Text style={styles.emptyText}>
                    Belum ada nilai yang masuk untuk ditampilkan di grafik.
                  </Text>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chartScroll}
                  >
                    {grafik.map((g, idx) => {
                      const heightPct = Math.max(12, Math.min(100, g.nilai));
                      const barColor =
                        g.nilai >= 85
                          ? '#22C55E'
                          : g.nilai >= 75
                            ? SKY.mid
                            : '#F59E0B';
                      return (
                        <View key={idx} style={styles.barCol}>
                          <Text style={styles.barValue}>{g.nilai}</Text>
                          <View style={styles.barTrack}>
                            <View
                              style={[
                                styles.barFill,
                                {
                                  height: `${heightPct}%`,
                                  backgroundColor: barColor,
                                },
                              ]}
                            />
                          </View>
                          <Text style={styles.barLabel} numberOfLines={1}>
                            {g.label}
                          </Text>
                          <Text style={styles.barMapel} numberOfLines={1}>
                            {g.mapel}
                          </Text>
                        </View>
                      );
                    })}
                  </ScrollView>
                )}
              </View>

              <Text style={styles.sectionTitle}>
                Rincian Nilai per Mata Pelajaran
              </Text>

              {mapelList.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.emptyText}>
                    Belum ada data nilai yang dipublikasikan oleh guru.
                  </Text>
                </View>
              ) : (
                mapelList.map((m) => {
                  const isOpen = !!expandedMapel[m.id_mapel];
                  return (
                    <View key={m.id_mapel} style={styles.mapelCard}>
                      <TouchableOpacity
                        style={styles.mapelHeader}
                        activeOpacity={0.75}
                        onPress={() => toggleMapel(m.id_mapel)}
                      >
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={styles.mapelName}>{m.nama_mapel}</Text>
                          <Text style={styles.guruName}>
                            Guru: {m.nama_guru} • {m.items.length} penilaian
                          </Text>
                        </View>

                        <View style={styles.akhirBox}>
                          <Text style={styles.akhirLabel}>Akhir</Text>
                          <Text style={styles.akhirVal}>
                            {m.nilai_akhir ?? '-'}
                          </Text>
                        </View>

                        <View style={styles.gradeBadge}>
                          <Text style={styles.gradeText}>{m.predikat}</Text>
                        </View>

                        <Ionicons
                          name={isOpen ? 'chevron-up' : 'chevron-down'}
                          size={18}
                          color="#64748B"
                          style={{ marginLeft: 6 }}
                        />
                      </TouchableOpacity>

                      {isOpen && (
                        <View style={styles.katListWrap}>
                          {m.items.map((it, i) => {
                            const isHighlighted =
                              highlightedKategoriId &&
                              Number(it.id_kategori) === highlightedKategoriId;
                            return (
                              <View
                                key={i}
                                style={[
                                  styles.katRow,
                                  isHighlighted && styles.highlightedRow,
                                ]}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.katTitle}>
                                    {it.nama_kategori}
                                  </Text>
                                  <Text style={styles.katDate}>
                                    {it.tanggal || '-'}
                                    {it.bobot > 0
                                      ? ` • Bobot ${it.bobot}%`
                                      : ''}
                                  </Text>
                                </View>
                                <Text
                                  style={[
                                    styles.katScore,
                                    it.nilai < 75 && { color: '#DC2626' },
                                  ]}
                                >
                                  {it.nilai}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAB 2: REKAP & RIWAYAT ABSENSI SISWA                    */}
          {/* ═══════════════════════════════════════════════════════ */}
          {tab === 'absensi' && (
            <View>
              <View style={styles.statsGrid}>
                <View style={[styles.statBox, { backgroundColor: '#DCFCE7' }]}>
                  <Text style={[styles.statNum, { color: '#15803D' }]}>
                    {rekap.H}
                  </Text>
                  <Text style={[styles.statLbl, { color: '#15803D' }]}>
                    Hadir
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#E0F2FE' }]}>
                  <Text style={[styles.statNum, { color: '#0369A1' }]}>
                    {rekap.I}
                  </Text>
                  <Text style={[styles.statLbl, { color: '#0369A1' }]}>
                    Izin
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#FEF3C7' }]}>
                  <Text style={[styles.statNum, { color: '#B45309' }]}>
                    {rekap.S}
                  </Text>
                  <Text style={[styles.statLbl, { color: '#B45309' }]}>
                    Sakit
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#FEE2E2' }]}>
                  <Text style={[styles.statNum, { color: '#B91C1C' }]}>
                    {rekap.A}
                  </Text>
                  <Text style={[styles.statLbl, { color: '#B91C1C' }]}>
                    Alpa
                  </Text>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Riwayat Kehadiran Terbaru</Text>
                {(data.riwayat_absen || []).length === 0 ? (
                  <Text style={styles.emptyText}>
                    Belum ada riwayat presensi tercatat.
                  </Text>
                ) : (
                  data.riwayat_absen.map((r, idx) => {
                    const badgeBg =
                      r.kode === 'H'
                        ? '#DCFCE7'
                        : r.kode === 'I'
                          ? '#E0F2FE'
                          : r.kode === 'S'
                            ? '#FEF3C7'
                            : '#FEE2E2';
                    const badgeTxt =
                      r.kode === 'H'
                        ? '#15803D'
                        : r.kode === 'I'
                          ? '#0369A1'
                          : r.kode === 'S'
                            ? '#B45309'
                            : '#B91C1C';
                    const isHighlightedDate =
                      highlightedTanggal !== '' &&
                      String(r.tanggal) === highlightedTanggal;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.absenRow,
                          isHighlightedDate && styles.highlightedRow,
                        ]}
                      >
                        <View>
                          <Text style={styles.absenDate}>{r.tanggal}</Text>
                          {r.jam && r.jam !== '-' ? (
                            <Text style={styles.absenJam}>Jam: {r.jam}</Text>
                          ) : null}
                        </View>
                        <View
                          style={[
                            styles.absenBadge,
                            { backgroundColor: badgeBg },
                          ]}
                        >
                          <Text
                            style={[styles.absenBadgeText, { color: badgeTxt }]}
                          >
                            {r.status}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  scrollContent: { padding: 16, paddingBottom: 100 },
  header: {
    paddingTop: TOP_PADDING,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#64748B', fontSize: 13 },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  errorText: { flex: 1, marginLeft: 8, color: '#B91C1C', fontSize: 13 },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#E0F2FE',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 11,
    gap: 6,
  },
  tabBtnActive: { backgroundColor: SKY.mid },
  tabText: { fontSize: 13, fontWeight: '700', color: SKY.navy },
  tabTextActive: { color: '#fff' },

  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  cardSub: { fontSize: 11, color: '#64748B', marginTop: 2, marginBottom: 12 },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 16,
  },

  chartScroll: {
    paddingTop: 8,
    paddingBottom: 4,
    alignItems: 'flex-end',
    gap: 14,
  },
  barCol: { width: 54, alignItems: 'center' },
  barValue: { fontSize: 11, fontWeight: '800', color: SKY.navy, marginBottom: 4 },
  barTrack: {
    width: 24,
    height: 110,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', borderRadius: 8 },
  barLabel: { fontSize: 10, fontWeight: '700', color: '#334155', marginTop: 6 },
  barMapel: { fontSize: 9, color: '#94A3B8' },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 10,
    marginLeft: 4,
  },
  mapelCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 10,
    overflow: 'hidden',
    elevation: 2,
  },
  mapelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  mapelName: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  guruName: { fontSize: 11, color: '#64748B', marginTop: 2 },
  akhirBox: { alignItems: 'center', marginRight: 8 },
  akhirLabel: { fontSize: 9, color: '#64748B', fontWeight: '600' },
  akhirVal: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  gradeBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gradeText: { fontSize: 13, fontWeight: '800', color: SKY.mid },

  katListWrap: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  katRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  highlightedRow: {
    backgroundColor: '#E0F2FE',
    borderLeftWidth: 3,
    borderLeftColor: SKY.mid,
  },
  katTitle: { fontSize: 13, fontWeight: '600', color: '#1E293B' },
  katDate: { fontSize: 11, color: '#64748B', marginTop: 1 },
  katScore: { fontSize: 15, fontWeight: '800', color: '#15803D' },

  statsGrid: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  statBox: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  statNum: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  absenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  absenDate: { fontSize: 13, fontWeight: '700', color: SKY.navy },
  absenJam: { fontSize: 11, color: '#64748B', marginTop: 2 },
  absenBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  absenBadgeText: { fontSize: 12, fontWeight: '700' },
});