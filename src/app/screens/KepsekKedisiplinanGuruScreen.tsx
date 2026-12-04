// src/screens/KepsekKedisiplinanGuruScreen.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    AppState,
    FlatList,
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

const SKY = { light: '#87CEEB', mid: '#4FACFE', deep: '#00C6FB', navy: '#0F4C81' };
const TOP_PADDING = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 14 : 56;
const API_BASE = 'https://taper-presensi.my.id/api';

type FilterType = 'ALL' | 'H' | 'T' | 'IZIN' | 'BELUM';

export default function KepsekKedisiplinanGuruScreen() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<any>(null);
    const [filter, setFilter] = useState<FilterType>('ALL');
    const [search, setSearch] = useState('');
    const fetchingRef = useRef(false);

    const fetchData = useCallback(
        async (silent = false) => {
            if (fetchingRef.current) return;
            fetchingRef.current = true;
            if (!silent) setLoading(true);
            try {
                const res = await fetch(`${API_BASE}/kepsek_dashboard.php`, {
                    headers: {
                        Accept: 'application/json',
                        Authorization: `Bearer ${user?.token || ''}`,
                    },
                });
                const json = await res.json();
                if (json.success && json.data) setData(json.data);
            } catch (_) {
            } finally {
                fetchingRef.current = false;
                if (!silent) setLoading(false);
            }
        },
        [user?.token]
    );

    useFocusEffect(
        useCallback(() => {
            fetchData(false);
            const id = setInterval(() => {
                if (AppState.currentState === 'active') fetchData(true);
            }, 10000);
            return () => clearInterval(id);
        }, [fetchData])
    );

    const rekap = data?.rekap_guru || {};
    const listGuru = useMemo(() => {
        const raw = Array.isArray(data?.daftar_guru) ? data.daftar_guru : [];
        const q = search.trim().toLowerCase();
        return raw.filter((g: any) => {
            const okKat =
                filter === 'ALL'
                    ? true
                    : filter === 'IZIN'
                        ? ['I', 'S', 'DL'].includes(g.kode)
                        : g.kode === filter;
            if (!okKat) return false;
            if (!q) return true;
            return (
                (g.nama_guru || '').toLowerCase().includes(q) ||
                (g.nip || '').toLowerCase().includes(q)
            );
        });
    }, [data?.daftar_guru, filter, search]);

    return (
        <View style={styles.root}>
            <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
            <LinearGradient colors={[SKY.mid, SKY.deep, SKY.light]} style={styles.header}>
                <Text style={styles.headerTitle}>Kedisiplinan Guru</Text>
                <Text style={styles.headerSub}>
                    {data?.hari ? `${data.hari}, ${data.tanggal}` : 'Monitoring Real-Time'} • Total {rekap.total ?? 0} Guru
                </Text>
            </LinearGradient>

            <View style={styles.body}>
                {/* Pencarian */}
                <View style={styles.searchBox}>
                    <Ionicons name="search" size={16} color="#64748B" />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Cari nama guru atau NIP..."
                        placeholderTextColor="#94A3B8"
                        value={search}
                        onChangeText={setSearch}
                    />
                    {search.length > 0 && (
                        <TouchableOpacity onPress={() => setSearch('')}>
                            <Ionicons name="close-circle" size={16} color="#94A3B8" />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Filter Chips */}
                <View style={styles.chipRow}>
                    {[
                        { k: 'ALL', l: `Semua (${rekap.total ?? 0})` },
                        { k: 'H', l: `Hadir (${rekap.hadir ?? 0})` },
                        { k: 'T', l: `Telat (${rekap.terlambat ?? 0})` },
                        { k: 'IZIN', l: `Izin (${rekap.izin ?? 0})` },
                        { k: 'BELUM', l: `Belum (${rekap.belum ?? 0})` },
                    ].map((c) => {
                        const active = filter === c.k;
                        return (
                            <Pressable
                                key={c.k}
                                onPress={() => setFilter(c.k as FilterType)}
                                style={[styles.chip, active && styles.chipActive]}
                            >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {c.l}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>

                {loading && !data ? (
                    <ActivityIndicator color={SKY.mid} style={{ marginTop: 30 }} />
                ) : (
                    <FlatList
                        data={listGuru}
                        keyExtractor={(item, idx) => String(item.id_guru || idx)}
                        contentContainerStyle={{ paddingBottom: 100 }}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            <Text style={styles.emptyText}>Tidak ada data guru ditemukan.</Text>
                        }
                        renderItem={({ item: g, index }) => {
                            const badge =
                                g.kode === 'H'
                                    ? { bg: '#DCFCE7', color: '#15803D' }
                                    : g.kode === 'T'
                                        ? { bg: '#FFEDD5', color: '#C2410C' }
                                        : g.kode === 'BELUM'
                                            ? { bg: '#FEE2E2', color: '#DC2626' }
                                            : { bg: '#DBEAFE', color: '#1D4ED8' };

                            return (
                                <View style={styles.itemCard}>
                                    <View style={{ flex: 1, marginRight: 8 }}>
                                        <Text style={styles.itemTitle} numberOfLines={1}>
                                            {index + 1}. {g.nama_guru}
                                        </Text>
                                        <Text style={styles.itemSub}>
                                            Masuk: {g.jam_masuk} • Pulang: {g.jam_pulang}
                                            {g.jarak !== null ? ` (${g.jarak}m)` : ''}
                                        </Text>
                                        {g.keterangan ? (
                                            <Text style={styles.itemNote} numberOfLines={1}>
                                                {g.keterangan}
                                            </Text>
                                        ) : null}
                                    </View>
                                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                                        <Text style={[styles.badgeText, { color: badge.color }]}>
                                            {g.status}
                                        </Text>
                                    </View>
                                </View>
                            );
                        }}
                    />
                )}
            </View>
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
    headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 4 },
    body: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 14,
        paddingHorizontal: 12,
        height: 44,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#E2EFFA',
    },
    searchInput: { flex: 1, marginLeft: 8, fontSize: 13, color: SKY.navy },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
    chip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: '#E2E8F0',
    },
    chipActive: { backgroundColor: SKY.mid },
    chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
    chipTextActive: { color: '#fff' },
    itemCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 14,
        padding: 13,
        marginBottom: 8,
        elevation: 2,
        shadowColor: SKY.mid,
        shadowOpacity: 0.08,
        shadowRadius: 6,
    },
    itemTitle: { fontSize: 13, fontWeight: '800', color: SKY.navy },
    itemSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
    itemNote: { fontSize: 10, color: '#475569', fontStyle: 'italic', marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    emptyText: { textAlign: 'center', color: '#64748B', marginTop: 30, fontSize: 13 },
});