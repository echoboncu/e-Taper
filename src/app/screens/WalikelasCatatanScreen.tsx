// src/screens/WaliKelasCatatanScreen.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useNotificationRefresh } from '../utils/useNotificationRefresh';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 14 : 56;
const API_BASE = 'https://taper-presensi.my.id/api';

type KategoriType = 'APRESIASI' | 'PEMBINAAN' | 'PERINGATAN';

interface SiswaOption {
  id_siswa: number | string;
  nis?: string;
  nama_siswa: string;
}

interface CatatanItem {
  id_catatan: number | string;
  id_siswa: number | string;
  nama_siswa: string;
  sumber?: 'WALIKELAS' | 'KEPSEK';
  kategori: KategoriType;
  judul: string;
  isi_catatan: string;
  tanggal: string;
}

export default function WaliKelasCatatanScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();

  // Ambil parameter kelas & siswa (jika dibuka dari klik notifikasi Kepsek)
  const targetIdKelas = route.params?.id_kelas || '';
  const targetNamaKelas = route.params?.nama_kelas || '';
  const highlightSiswaId = route.params?.id_siswa
    ? String(route.params.id_siswa)
    : '';

  const [loading, setLoading] = useState<boolean>(true);
  const [isWaliKelas, setIsWaliKelas] = useState<boolean>(false);
  const [kelas, setKelas] = useState<{ id_kelas: number; nama_kelas: string } | null>(null);
  const [siswaList, setSiswaList] = useState<SiswaOption[]>([]);
  const [riwayat, setRiwayat] = useState<CatatanItem[]>([]);

  // Modal Form Tambah Catatan
  const [formVisible, setFormVisible] = useState<boolean>(false);
  const [selectedSiswa, setSelectedSiswa] = useState<SiswaOption | null>(null);
  const [searchSiswa, setSearchSiswa] = useState<string>('');
  const [kategori, setKategori] = useState<KategoriType>('PEMBINAAN');
  const [judul, setJudul] = useState<string>('');
  const [isiCatatan, setIsiCatatan] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const fetchInit = useCallback(async () => {
    setLoading(true);
    try {
      // Prioritaskan id_guru sebelum id user umum
      const idGuru = user?.id_guru || user?.id || '';
      const res = await fetch(
        `${API_BASE}/catatan_disiplin.php?action=init&id_guru=${encodeURIComponent(
          idGuru
        )}&id_kelas=${encodeURIComponent(targetIdKelas)}&_t=${Date.now()}`,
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
      const json = await res.json();
      if (json.success && json.data) {
        setIsWaliKelas(Boolean(json.data.is_walikelas));
        setKelas(json.data.kelas || null);
        setSiswaList(Array.isArray(json.data.siswa) ? json.data.siswa : []);
        setRiwayat(Array.isArray(json.data.riwayat) ? json.data.riwayat : []);
      }
    } catch {
      // Abaikan jika gagal koneksi
    } finally {
      setLoading(false);
    }
  }, [user?.id_guru, user?.id, user?.token, targetIdKelas]);

  useFocusEffect(
    useCallback(() => {
      fetchInit();
    }, [fetchInit])
  );

  // Otomatis refresh saat notifikasi dari Kepsek diketuk atau masuk real-time
  useNotificationRefresh(fetchInit);

  const filteredSiswa = useMemo(() => {
    const q = searchSiswa.trim().toLowerCase();
    if (!q) return siswaList;
    return siswaList.filter((s) =>
      (s.nama_siswa || '').toLowerCase().includes(q)
    );
  }, [siswaList, searchSiswa]);

  const handleSimpan = async () => {
    if (!selectedSiswa) {
      Alert.alert('Pilih Siswa', 'Silakan pilih siswa yang akan diberi catatan.');
      return;
    }
    if (!judul.trim() || !isiCatatan.trim()) {
      Alert.alert('Lengkapi Form', 'Judul dan isi catatan wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const idGuru = user?.id_guru || user?.id || 0;
      const res = await fetch(`${API_BASE}/catatan_disiplin.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          action: 'simpan',
          id_guru: idGuru,
          id_siswa: selectedSiswa.id_siswa,
          id_kelas: kelas?.id_kelas,
          kategori,
          judul: judul.trim(),
          isi_catatan: isiCatatan.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        Alert.alert('Terkirim', json.message || 'Catatan berhasil disimpan.');
        setFormVisible(false);
        setSelectedSiswa(null);
        setJudul('');
        setIsiCatatan('');
        fetchInit();
      } else {
        Alert.alert('Gagal', json.message || 'Gagal menyimpan catatan.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Koneksi gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleHapus = (idCatatan: number | string) => {
    Alert.alert('Hapus Catatan', 'Yakin ingin menghapus catatan ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          try {
            const idGuru = user?.id_guru || user?.id || 0;
            await fetch(`${API_BASE}/catatan_disiplin.php`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${user?.token || ''}`,
              },
              body: JSON.stringify({
                action: 'hapus',
                id_catatan: idCatatan,
                id_guru: idGuru,
              }),
            });
            fetchInit();
          } catch {}
        },
      },
    ]);
  };

  const getKatBadge = (kat: KategoriType) => {
    if (kat === 'APRESIASI') {
      return { bg: '#DCFCE7', col: '#15803D', label: 'Apresiasi' };
    }
    if (kat === 'PERINGATAN') {
      return { bg: '#FEE2E2', col: '#DC2626', label: 'Peringatan' };
    }
    return { bg: '#FEF3C7', col: '#B45309', label: 'Pembinaan' };
  };

  return (
    <View style={styles.root}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />
      <LinearGradient
        colors={[SKY.mid, SKY.deep, SKY.light]}
        style={styles.header}
      >
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={20} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Catatan Disiplin Siswa</Text>
            <Text style={styles.headerSub}>
              {kelas?.nama_kelas || targetNamaKelas
                ? `Wali Kelas ${kelas?.nama_kelas || targetNamaKelas}`
                : 'Pembinaan Karakter & Kedisiplinan'}
            </Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        {loading ? (
          <ActivityIndicator color={SKY.mid} style={{ marginTop: 40 }} />
        ) : !isWaliKelas ? (
          <View style={styles.emptyCard}>
            <Ionicons
              name="information-circle-outline"
              size={38}
              color={SKY.mid}
            />
            <Text style={styles.emptyTitle}>Bukan Wali Kelas</Text>
            <Text style={styles.emptySub}>
              Fitur catatan disiplin hanya tersedia untuk guru yang terdaftar
              sebagai Wali Kelas.
            </Text>
          </View>
        ) : (
          <>
            <TouchableOpacity
              style={styles.addBtn}
              activeOpacity={0.85}
              onPress={() => {
                setSelectedSiswa(null);
                setSearchSiswa('');
                setKategori('PEMBINAAN');
                setJudul('');
                setIsiCatatan('');
                setFormVisible(true);
              }}
            >
              <Ionicons name="add-circle" size={20} color="#fff" />
              <Text style={styles.addBtnText}>Beri Catatan Baru ke Siswa</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>
              Riwayat Catatan Kelas {kelas?.nama_kelas}
            </Text>

            <FlatList
              data={riwayat}
              keyExtractor={(item) => String(item.id_catatan)}
              contentContainerStyle={{ paddingBottom: 90 }}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <Text style={styles.emptyListText}>
                  Belum ada catatan disiplin yang dikirim untuk kelas ini.
                </Text>
              }
              renderItem={({ item }) => {
                const st = getKatBadge(item.kategori);
                const isKepsek = item.sumber === 'KEPSEK';
                const isHighlighted =
                  isKepsek &&
                  highlightSiswaId !== '' &&
                  String(item.id_siswa) === highlightSiswaId;

                return (
                  <View
                    style={[
                      styles.card,
                      isKepsek && styles.kepsekCard,
                      isHighlighted && styles.highlightCard,
                    ]}
                  >
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1, marginRight: 6 }}>
                        <View style={styles.nameRow}>
                          <Text style={styles.siswaName}>
                            {item.nama_siswa}
                          </Text>
                          {isKepsek && (
                            <View style={styles.kepsekTag}>
                              <Ionicons
                                name="shield-checkmark"
                                size={10}
                                color="#fff"
                              />
                              <Text style={styles.kepsekTagText}>
                                Kepala Sekolah
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.dateText}>{item.tanggal}</Text>
                      </View>

                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: st.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: st.col },
                          ]}
                        >
                          {st.label}
                        </Text>
                      </View>

                      {!isKepsek && (
                        <TouchableOpacity
                          onPress={() => handleHapus(item.id_catatan)}
                          style={{ marginLeft: 8 }}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={16}
                            color="#94A3B8"
                          />
                        </TouchableOpacity>
                      )}
                    </View>
                    <Text style={styles.judulText}>{item.judul}</Text>
                    <Text style={styles.isiText}>{item.isi_catatan}</Text>
                  </View>
                );
              }}
            />
          </>
        )}
      </View>

      {/* ── MODAL FORM TAMBAH CATATAN ── */}
      <Modal
        visible={formVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Catatan Disiplin Baru</Text>
              <Pressable onPress={() => setFormVisible(false)}>
                <Ionicons name="close" size={22} color={SKY.navy} />
              </Pressable>
            </View>

            <Text style={styles.label}>
              1. Pilih Siswa ({kelas?.nama_kelas})
            </Text>
            {selectedSiswa ? (
              <View style={styles.selectedBox}>
                <Text style={styles.selectedName}>
                  {selectedSiswa.nama_siswa}
                </Text>
                <TouchableOpacity onPress={() => setSelectedSiswa(null)}>
                  <Text style={styles.changeText}>Ganti</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.pickerBox}>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Ketik nama siswa..."
                  placeholderTextColor="#94A3B8"
                  value={searchSiswa}
                  onChangeText={setSearchSiswa}
                />
                <FlatList
                  data={filteredSiswa}
                  keyExtractor={(item) => String(item.id_siswa)}
                  style={{ maxHeight: 130 }}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.siswaOption}
                      onPress={() => setSelectedSiswa(item)}
                    >
                      <Text style={styles.siswaOptionText}>
                        {item.nama_siswa}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              </View>
            )}

            <Text style={styles.label}>2. Kategori Catatan</Text>
            <View style={styles.katRow}>
              {(
                [
                  { k: 'APRESIASI', l: 'Apresiasi', col: '#15803D', bg: '#DCFCE7' },
                  { k: 'PEMBINAAN', l: 'Pembinaan', col: '#B45309', bg: '#FEF3C7' },
                  { k: 'PERINGATAN', l: 'Peringatan', col: '#DC2626', bg: '#FEE2E2' },
                ] as const
              ).map((item) => {
                const active = kategori === item.k;
                return (
                  <TouchableOpacity
                    key={item.k}
                    onPress={() => setKategori(item.k)}
                    style={[
                      styles.katChip,
                      { backgroundColor: active ? item.col : item.bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.katChipText,
                        { color: active ? '#fff' : item.col },
                      ]}
                    >
                      {item.l}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>3. Judul Singkat</Text>
            <TextInput
              style={styles.input}
              placeholder="Contoh: Keterlambatan Masuk Pagi"
              placeholderTextColor="#94A3B8"
              value={judul}
              onChangeText={setJudul}
            />

            <Text style={styles.label}>4. Isi Catatan & Arahan Wali Kelas</Text>
            <TextInput
              style={[
                styles.input,
                { height: 85, textAlignVertical: 'top', paddingTop: 10 },
              ]}
              multiline
              placeholder="Tuliskan pesan pembinaan untuk siswa..."
              placeholderTextColor="#94A3B8"
              value={isiCatatan}
              onChangeText={setIsiCatatan}
            />

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSimpan}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitBtnText}>
                  Kirim ke Dashboard Siswa
                </Text>
              )}
            </TouchableOpacity>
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
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 },
  body: { flex: 1, paddingHorizontal: 18, paddingTop: 16 },
  addBtn: {
    flexDirection: 'row',
    backgroundColor: SKY.mid,
    borderRadius: 14,
    paddingVertical: 13,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  addBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
    shadowColor: SKY.mid,
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  kepsekCard: {
    borderLeftWidth: 4,
    borderLeftColor: SKY.navy,
    backgroundColor: '#F8FAFC',
  },
  highlightCard: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  siswaName: { fontSize: 14, fontWeight: '800', color: SKY.navy },
  kepsekTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SKY.navy,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  kepsekTagText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  dateText: { fontSize: 11, color: '#64748B', marginTop: 2 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  judulText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 4,
  },
  isiText: { fontSize: 12, color: '#475569', marginTop: 3, lineHeight: 18 },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 26,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: SKY.navy, marginTop: 8 },
  emptySub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  emptyListText: {
    textAlign: 'center',
    color: '#64748B',
    fontSize: 12,
    marginTop: 30,
  },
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
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: SKY.navy },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 5,
    marginTop: 6,
  },
  pickerBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 8,
    marginBottom: 6,
  },
  searchInput: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 6,
    marginBottom: 6,
    fontSize: 13,
    color: SKY.navy,
  },
  siswaOption: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  siswaOptionText: { fontSize: 13, fontWeight: '600', color: SKY.navy },
  selectedBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#E0F2FE',
    padding: 12,
    borderRadius: 12,
    marginBottom: 6,
  },
  selectedName: { fontSize: 13, fontWeight: '800', color: SKY.navy },
  changeText: { fontSize: 12, fontWeight: '700', color: SKY.mid },
  katRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  katChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  katChipText: { fontSize: 12, fontWeight: '800' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: SKY.navy,
    marginBottom: 6,
  },
  submitBtn: {
    backgroundColor: SKY.mid,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  submitBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});