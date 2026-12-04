// src/screens/KepsekKbmScreen.tsx
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Platform,
    Pressable,
    StatusBar,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

const SKY = { light: '#87CEEB', mid: '#4FACFE', deep: '#00C6FB', navy: '#0F4C81' };
const TOP_PADDING = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 14 : 56;
const API_BASE = 'https://taper-presensi.my.id/api';

export default function KepsekKbmScreen() {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<any>(null);
    const [filterKbm, setFilterKbm] = useState<'ALL' | 'SUDAH' | 'BELUM'>('ALL');

    const fetchData = useCallback(async () => {
        setLoading(true);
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
            setLoading(false);
        }
    }, [user?.token]);

    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [fetchData])
    );

    const kbmStats = data?.kbm_stats || {};
    const listKbm = useMemo(() => {
        const raw = Array.isArray(data?.daftar_kbm) ? data.daftar_kbm : [];
        if (filterKbm === 'SUDAH') return raw.filter((x: any) => x.sudah_diabsen);
        if (filterKbm === 'BELUM') return raw.filter((x: any) => !x.sudah_diabsen);
        return raw;
    }, [data?.daftar_kbm, filterKbm]);

    return (
        <View style={styles.root}>
            <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
            <LinearGradient colors={[SKY.mid, SKY.deep, SKY.light]} style={styles.header}>
                <Text style={styles.headerTitle}>Monitoring KBM</Text>
                <Text style={styles.headerSub}>
                    {data?.hari || 'Hari Ini'} • {kbmStats.sudah_diabsen ?? 0} Terlaksana / {kbmStats.total_jadwal ?? 0} Jadwal
                </Text>
            </LinearGradient>

            <View style={styles.body}>
                <View style={styles.chipRow}>
                    {[
                        { k: 'ALL', l: `Semua (${kbmStats.total_jadwal ?? 0})` },
                        { k: 'SUDAH', l: `Sudah Diabsen (${kbmStats.sudah_diabsen ?? 0})` },
                        { k: 'BELUM', l: `Belum Diabsen (${kbmStats.belum_diabsen ?? 0})` },
                    ].map((c) => {
                        const active = filterKbm === c.k;
                        return (
                            <Pressable
                                key={c.k}
                                onPress={() => setFilterKbm(c.k as any)}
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
                        data={listKbm}
                        keyExtractor={(item, idx) => String(item.id_mengajar || idx)}
                        contentContainerStyle={{ paddingBottom: 100 }}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            <Text style={styles.emptyText}>Tidak ada jadwal KBM hari ini.</Text>
                        }
                        renderItem={({ item }) => (
                            <View style={styles.itemCard}>
                                <View style={styles.kelasBadge}>
                                    <Text style={styles.kelasBadgeText}>{item.nama_kelas}</Text>
                                </View>
                                <View style={{ flex: 1, marginRight: 8 }}>
                                    <Text style={styles.itemTitle} numberOfLines={1}>
                                        {item.nama_mapel} (Jam {item.jamke})
                                    </Text>
                                    <Text style={styles.itemSub} numberOfLines={1}>
                                        {item.nama_guru}
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.pill,
                                        {
                                            backgroundColor: item.sudah_diabsen ? '#DCFCE7' : '#FEE2E2',
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.pillText,
                                            { color: item.sudah_diabsen ? '#15803D' : '#DC2626' },
                                        ]}
                                    >
                                        {item.sudah_diabsen ? 'Terlaksana' : 'Belum Absen'}
                                    </Text>
                                </View>
                            </View>
                        )}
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
    kelasBadge: {
        backgroundColor: '#E0F2FE',
        paddingHorizontal: 8,
        paddingVertical: 6,
        borderRadius: 8,
        marginRight: 10,
        minWidth: 56,
        alignItems: 'center',
    },
    kelasBadgeText: { fontSize: 11, fontWeight: '800', color: SKY.navy },
    itemTitle: { fontSize: 13, fontWeight: '800', color: SKY.navy },
    itemSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
    pill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
    pillText: { fontSize: 10, fontWeight: '800' },
    emptyText: { textAlign: 'center', color: '#64748B', marginTop: 30, fontSize: 13 },
});