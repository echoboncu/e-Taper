import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  StatusBar,
  Platform,
  Alert,
  ActivityIndicator,
  ScrollView,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';

const API_PRESENSI = 'https://taper-presensi.my.id/api/presensi.php';
const API_JADWAL = 'https://taper-presensi.my.id/api/jadwal_hari_ini.php';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 56;

const STATUS = {
  H: { label: 'Hadir', color: '#22C55E' },
  I: { label: 'Izin', color: '#3B82F6' },
  S: { label: 'Sakit', color: '#F59E0B' },
  A: { label: 'Alpa', color: '#EF4444' },
  C: { label: 'Cabut', color: '#8B5CF6' },
  T: { label: 'Terlambat', color: '#F97316' },
};

const STATUS_KEYS = ['H', 'I', 'S', 'A', 'C', 'T'];

// ── Helper Alert & Konfirmasi (Kompatibel Web & Native Android/iOS) ──
function showConfirm(title, message, confirmText, onConfirm) {
  if (Platform.OS === 'web') {
    const ok = window.confirm(`${title}\n\n${message}`);
    if (ok) onConfirm();
  } else {
    Alert.alert(title, message, [
      { text: 'Batal', style: 'cancel' },
      { text: confirmText, onPress: onConfirm },
    ]);
  }
}

function showNotice(title, message, onOk) {
  if (Platform.OS === 'web') {
    window.alert(`${title}\n\n${message}`);
    if (onOk) onOk();
  } else {
    Alert.alert(title, message, [{ text: 'OK', onPress: onOk }]);
  }
}

// ── Komponen Baris Siswa Terisolasi (React.memo) ──
// Hanya render ulang jika prop `currentStatus`, `item`, atau `saving` milik siswa INI berubah!
const SiswaRow = React.memo(
  function SiswaRow({ item, index, currentStatus, saving, onSelectStatus }) {
    return (
      <View style={styles.row}>
        <View style={styles.rowLeft}>
          <View style={styles.numBadge}>
            <Text style={styles.numText}>{index + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.nama} numberOfLines={1}>
              {item.nama_siswa}
            </Text>
            {item.nis ? <Text style={styles.nis}>NIS: {item.nis}</Text> : null}
          </View>
          {item.scan_barcode ? (
            <View style={styles.barcodeBadge}>
              <Ionicons name="qr-code-outline" size={11} color="#15803D" />
              <Text style={styles.barcodeText}>Scan</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.statusRow}>
          {STATUS_KEYS.map((key) => {
            const active = currentStatus === key;
            return (
              <Pressable
                key={key}
                disabled={saving}
                onPress={() => onSelectStatus(item.id_siswa, key)}
                style={[
                  styles.statusBtn,
                  active && {
                    backgroundColor: STATUS[key].color,
                    borderColor: STATUS[key].color,
                  },
                ]}
              >
                <Text style={[styles.statusBtnText, active && { color: '#fff' }]}>
                  {key}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  },
  (prevProps, nextProps) =>
    prevProps.currentStatus === nextProps.currentStatus &&
    prevProps.saving === nextProps.saving &&
    prevProps.item.id_siswa === nextProps.item.id_siswa
);

export default function PresensiScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const { user } = useAuth();

  const [selectedIdMengajar, setSelectedIdMengajar] = useState(
    route.params?.id_mengajar || null
  );

  const [jadwalOptions, setJadwalOptions] = useState([]);
  const [loadingJadwal, setLoadingJadwal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const [infoPresensi, setInfoPresensi] = useState(null);
  const [siswaList, setSiswaList] = useState([]);
  const [status, setStatus] = useState({});

  useEffect(() => {
    if (route.params?.id_mengajar) {
      setSelectedIdMengajar(route.params.id_mengajar);
    }
  }, [route.params?.id_mengajar]);

  const fetchDaftarJadwalHariIni = async () => {
    const idGuru = user?.id;
    if (!idGuru) return;

    try {
      setLoadingJadwal(true);
      const res = await fetch(`${API_JADWAL}?id_guru=${idGuru}`);
      const json = await res.json();
      if (json.success && json.data) {
        setJadwalOptions(json.data.jadwal || []);
      } else {
        setJadwalOptions([]);
      }
    } catch (e) {
      setJadwalOptions([]);
    } finally {
      setLoadingJadwal(false);
    }
  };

  const fetchPresensi = async (idMengajarTarget) => {
    const idGuru = user?.id;
    if (!idGuru || !idMengajarTarget) return;

    try {
      setLoading(true);
      setErrorMsg(null);

      const response = await fetch(
        `${API_PRESENSI}?id_guru=${idGuru}&id_mengajar=${idMengajarTarget}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}),
          },
        }
      );

      const json = await response.json();

      if (json.success && json.data) {
        const siswaData = json.data.siswa || [];
        setInfoPresensi(json.data.info || null);
        setSiswaList(siswaData);

        const initStatus = {};
        siswaData.forEach((s) => {
          initStatus[s.id_siswa] = s.ket || 'H';
        });
        setStatus(initStatus);
      } else {
        setErrorMsg(json.message || 'Gagal memuat data siswa.');
        setSiswaList([]);
      }
    } catch (err) {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi internet.');
      setSiswaList([]);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const targetId = route.params?.id_mengajar || selectedIdMengajar;
      if (targetId) {
        setSelectedIdMengajar(targetId);
        fetchPresensi(targetId);
      } else {
        fetchDaftarJadwalHariIni();
      }
    }, [route.params?.id_mengajar, selectedIdMengajar, user?.id])
  );

  const handleGantiJadwal = () => {
    navigation.setParams({ id_mengajar: undefined });
    setSelectedIdMengajar(null);
    setInfoPresensi(null);
    setSiswaList([]);
    setErrorMsg(null);
    fetchDaftarJadwalHariIni();
  };

  // ✅ Stabilkan referensi fungsi dengan useCallback agar memo tidak pecah
  const setSiswaStatus = useCallback((idSiswa, val) => {
    setStatus((prev) => {
      if (prev[idSiswa] === val) return prev; // Tidak perlu update jika nilainya sama
      return { ...prev, [idSiswa]: val };
    });
  }, []);

  const rekap = useMemo(() => {
    const r = { H: 0, I: 0, S: 0, A: 0, C: 0, T: 0 };
    siswaList.forEach((s) => {
      const v = status[s.id_siswa] || 'H';
      if (r[v] !== undefined) r[v]++;
    });
    return r;
  }, [status, siswaList]);

  const handleSimpan = () => {
    if (siswaList.length === 0 || saving) return;

    const namaKelas = infoPresensi?.nama_kelas || '';
    const namaMapel = infoPresensi?.mapel || '';
    const pertemuanKe = infoPresensi?.pertemuan || 1;
    const isEdit = infoPresensi?.mode === 'edit';

    const title = isEdit ? 'Perbarui Presensi' : 'Simpan Presensi';
    const message =
      `${namaMapel} • ${namaKelas}\nPertemuan ke-${pertemuanKe}\n\n`;

    showConfirm(title, message, isEdit ? 'Update' : 'Simpan', doSimpan);
  };

  const doSimpan = async () => {
    try {
      setSaving(true);

      const payload = {
        id_mengajar: infoPresensi?.id_mengajar || selectedIdMengajar,
        tgl_absen: infoPresensi?.tgl_absen,
        pertemuan: infoPresensi?.pertemuan || 1,
        absensi: siswaList.map((s) => ({
          id_siswa: s.id_siswa,
          ket: status[s.id_siswa] || 'H',
        })),
      };

      const response = await fetch(API_PRESENSI, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const json = await response.json();

      if (json.success) {
        showNotice(
          'Berhasil',
          json.message || 'Presensi berhasil disimpan.',
          () => {
            navigation.setParams({ id_mengajar: undefined });
            setSelectedIdMengajar(null);
            navigation.navigate('Jadwal');
          }
        );
      } else {
        showNotice('Gagal', json.message || 'Gagal menyimpan presensi.');
      }
    } catch (err) {
      showNotice('Error', 'Tidak dapat terhubung ke server saat menyimpan.');
    } finally {
      setSaving(false);
    }
  };

  // ✅ renderItem stabil menggunakan SiswaRow yang sudah di-memo
  const renderItem = useCallback(
    ({ item, index }) => (
      <SiswaRow
        item={item}
        index={index}
        currentStatus={status[item.id_siswa] || 'H'}
        saving={saving}
        onSelectStatus={setSiswaStatus}
      />
    ),
    [status, saving, setSiswaStatus]
  );

  const keyExtractor = useCallback((item) => String(item.id_siswa), []);

  // =========================================================================
  // TAMPILAN JIKA BELUM ADA JADWAL TERPILIH
  // =========================================================================
  if (!selectedIdMengajar) {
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
            <View style={{ flex: 1 }}>
              <Text style={styles.headerMapel}>Presensi Siswa</Text>
              <Text style={styles.headerClass}>Pilih jadwal mengajar terlebih dahulu</Text>
            </View>
            <View style={styles.headerIcon}>
              <Ionicons name="clipboard-outline" size={22} color="#fff" />
            </View>
          </View>
        </LinearGradient>

        <ScrollView
          contentContainerStyle={styles.selectContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.noticeCard}>
            <View style={styles.noticeIconWrap}>
              <Ionicons name="hand-left-outline" size={30} color={SKY.mid} />
            </View>
            <Text style={styles.noticeTitle}>Belum Ada Jadwal Terpilih</Text>
            <Text style={styles.noticeDesc}>
              Silakan pilih salah satu jadwal pelajaran hari ini di bawah ini, atau buka menu{' '}
              <Text style={{ fontWeight: '700', color: SKY.navy }}>Jadwal</Text> terlebih dahulu.
            </Text>

            <TouchableOpacity
              style={styles.goJadwalBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Jadwal')}
            >
              <Ionicons name="calendar-outline" size={18} color="#fff" />
              <Text style={styles.goJadwalText}>Buka Halaman Jadwal</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.quickPickTitle}>Atau Pilih Langsung Jadwal Hari Ini:</Text>

          {loadingJadwal ? (
            <ActivityIndicator size="small" color={SKY.mid} style={{ marginTop: 20 }} />
          ) : jadwalOptions.length === 0 ? (
            <View style={styles.emptyPickBox}>
              <Text style={styles.emptyPickText}>Tidak ada jadwal mengajar hari ini.</Text>
            </View>
          ) : (
            jadwalOptions.map((item) => (
              <TouchableOpacity
                key={item.id_mengajar}
                style={styles.pickCard}
                activeOpacity={0.8}
                onPress={() => setSelectedIdMengajar(item.id_mengajar)}
              >
                <View style={styles.pickLeft}>
                  <Text style={styles.pickMapel}>{item.mapel}</Text>
                  <Text style={styles.pickSub}>
                    {item.nama_kelas} • Jam Ke {item.jam_mulai} - {item.jam_selesai}
                  </Text>
                </View>
                <View
                  style={[
                    styles.pickBadge,
                    item.sudah_absen ? styles.pickBadgeEdit : styles.pickBadgeMasuk,
                  ]}
                >
                  <Text
                    style={[
                      styles.pickBadgeText,
                      { color: item.sudah_absen ? '#D97706' : SKY.navy },
                    ]}
                  >
                    {item.sudah_absen ? 'Edit' : 'Pilih'}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={item.sudah_absen ? '#D97706' : SKY.navy}
                  />
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>
    );
  }

  // =========================================================================
  // TAMPILAN DAFTAR SISWA KETIKA JADWAL SUDAH TERPILIH
  // =========================================================================
  const displayMapel = infoPresensi?.mapel || route.params?.mapel || 'Presensi Siswa';
  const displayKelas = infoPresensi?.nama_kelas || route.params?.kelas || '';
  const displayHari = infoPresensi?.hari || route.params?.hari || '';
  const displayJam = infoPresensi?.jamke || route.params?.jamKe || '';
  const displayPertemuan = infoPresensi?.pertemuan;
  const isEditMode = infoPresensi?.mode === 'edit';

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
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              if (navigation.canGoBack()) {
                navigation.navigate('Jadwal');
              } else {
                handleGantiJadwal();
              }
            }}
            activeOpacity={0.8}
          >
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </TouchableOpacity>

          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.headerMapel} numberOfLines={1}>
              {displayMapel}
            </Text>
            <Text style={styles.headerClass}>
              {displayKelas} • {displayHari}, Jam {displayJam}
              {displayPertemuan ? ` • Pertemuan ${displayPertemuan}` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.summaryRow}>
          {STATUS_KEYS.map((key) => (
            <View key={key} style={styles.summaryItem}>
              <Text style={styles.summaryCount}>{rekap[key]}</Text>
              <Text style={styles.summaryLabel}>{key}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={SKY.mid} />
          <Text style={styles.loadingText}>Memuat daftar siswa...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={48} color="#EF4444" />
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => fetchPresensi(selectedIdMengajar)}
          >
            <Text style={styles.retryBtnText}>Coba Lagi</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <FlatList
            data={siswaList}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            extraData={status}
            initialNumToRender={15}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews={Platform.OS === 'android'}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="people-outline" size={48} color="#B0BEC5" />
                <Text style={styles.emptyText}>Belum ada data siswa di kelas ini.</Text>
              </View>
            }
            ListHeaderComponent={
              siswaList.length > 0 ? (
                <View style={styles.listHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.listHeaderText}>
                      Daftar Siswa ({siswaList.length})
                    </Text>
                    {isEditMode ? (
                      <View style={styles.editBadge}>
                        <Text style={styles.editBadgeText}>Mode Edit</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.listHeaderHint}>
                    {isEditMode
                      ? 'Menampilkan data presensi tersimpan — ubah jika perlu'
                      : 'Default hadir — ketuk untuk mengubah status'}
                  </Text>
                </View>
              ) : null
            }
          />

          {siswaList.length > 0 && (
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.saveBtn}
                activeOpacity={0.85}
                onPress={handleSimpan}
                disabled={saving}
              >
                <LinearGradient
                  colors={saving ? ['#B0BEC5', '#90A4AE'] : [SKY.mid, SKY.deep]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.saveGradient}
                >
                  {saving ? (
                    <>
                      <ActivityIndicator size="small" color="#fff" />
                      <Text style={styles.saveText}>Menyimpan...</Text>
                    </>
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={20} color="#fff" />
                      <Text style={styles.saveText}>
                        {isEditMode ? 'Perbarui Presensi' : 'Simpan Presensi'}
                      </Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },

  // ── Header ──
  header: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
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
  headerMapel: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerClass: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 12,
    marginTop: 3,
  },

  // ── Tampilan Belum Pilih Jadwal ──
  selectContainer: {
    padding: 20,
    paddingBottom: 100,
  },
  noticeCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: 20,
  },
  noticeIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  noticeTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 6,
  },
  noticeDesc: {
    fontSize: 13,
    color: '#6B7A88',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 16,
  },
  goJadwalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SKY.mid,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    gap: 6,
  },
  goJadwalText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  quickPickTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  pickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  pickLeft: {
    flex: 1,
    paddingRight: 8,
  },
  pickMapel: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY.navy,
  },
  pickSub: {
    fontSize: 12,
    color: '#8A98A5',
    marginTop: 3,
  },
  pickBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 2,
  },
  pickBadgeMasuk: {
    backgroundColor: '#E0F2FE',
  },
  pickBadgeEdit: {
    backgroundColor: '#FEF3C7',
  },
  pickBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyPickBox: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
  },
  emptyPickText: {
    fontSize: 13,
    color: '#8A98A5',
  },

  // ── Ringkasan ──
  summaryRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryCount: { color: '#fff', fontSize: 18, fontWeight: '800' },
  summaryLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },

  // ── Loading & Error ──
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
  emptyBox: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 14, color: '#8A98A5', marginTop: 10 },

  // ── List ──
  listContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 100 },
  listHeader: { marginBottom: 12, paddingHorizontal: 4 },
  listHeaderText: { fontSize: 17, fontWeight: '700', color: SKY.navy },
  listHeaderHint: { fontSize: 12, color: '#6B7A88', marginTop: 3 },
  editBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  editBadgeText: {
    color: '#D97706',
    fontSize: 11,
    fontWeight: '800',
  },

  // ── Row siswa ──
  row: {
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
  rowLeft: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  numBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  numText: { fontSize: 13, fontWeight: '700', color: SKY.mid },
  nama: { fontSize: 14, fontWeight: '700', color: SKY.navy,textTransform: 'uppercase', },
  nis: { fontSize: 11, color: '#8A98A5', marginTop: 1 },
  barcodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 3,
  },
  barcodeText: { fontSize: 10, fontWeight: '700', color: '#15803D' },

  // ── Tombol status ──
  statusRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statusBtn: {
    flex: 1,
    marginHorizontal: 3,
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E1E8EE',
    backgroundColor: '#FAFCFE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusBtnText: { fontSize: 14, fontWeight: '800', color: '#7A8896' },

  // ── Footer ──
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: 'rgba(245,251,255,0.98)',
    borderTopWidth: 1,
    borderTopColor: '#E6EFF6',
  },
  saveBtn: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  saveGradient: {
    flexDirection: 'row',
    paddingVertical: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '700', marginLeft: 8 },
});