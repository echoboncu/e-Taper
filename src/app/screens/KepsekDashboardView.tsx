// src/components/KepsekDashboardView.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    AppState,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

const SKY = {
    mid: '#4FACFE',
    deep: '#00C6FB',
    navy: '#0F4C81',
};

const API_BASE = 'https://taper-presensi.my.id/api';
const POLLING_INTERVAL_MS = 10000;

export default function KepsekDashboardView({ user }: { user: any }) {
    const navigation = useNavigation<any>();
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<any>(null);
    const [errorMsg, setErrorMsg] = useState<string>('');
    const [lastSync, setLastSync] = useState<string>('');
    const isFetchingRef = useRef(false);

    const fetchKepsekData = useCallback(
        async (silent = false) => {
            if (isFetchingRef.current) return;
            isFetchingRef.current = true;
            if (!silent) {
                setLoading(true);
                setErrorMsg('');
            }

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

                const rawText = await res.text();
                let json: any = null;
                try {
                    json = JSON.parse(rawText);
                } catch (_) {
                    if (!silent) {
                        setErrorMsg(`HTTP ${res.status}: ${rawText.slice(0, 120)}`);
                    }
                    return;
                }

                if (json.success && json.data) {
                    setData(json.data);
                    setErrorMsg('');
                    const now = new Date();
                    setLastSync(
                        `${String(now.getHours()).padStart(2, '0')}:${String(
                            now.getMinutes()
                        ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
                    );
                } else if (!silent) {
                    setErrorMsg(json.message || 'Respon server tidak valid.');
                }
            } catch (err: any) {
                if (!silent) {
                    setErrorMsg(err?.message || 'Koneksi ke server gagal.');
                }
            } finally {
                isFetchingRef.current = false;
                if (!silent) setLoading(false);
            }
        },
        [user?.id, user?.id_kepsek, user?.token]
    );

    useFocusEffect(
        useCallback(() => {
            fetchKepsekData(false);
            const id = setInterval(() => {
                if (AppState.currentState === 'active') fetchKepsekData(true);
            }, POLLING_INTERVAL_MS);
            return () => clearInterval(id);
        }, [fetchKepsekData])
    );

    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') fetchKepsekData(true);
        });
        return () => sub.remove();
    }, [fetchKepsekData]);

    if (loading && !data) {
        return (
            <View style={styles.card}>
                <View style={styles.loadingRow}>
                    <ActivityIndicator color={SKY.mid} />
                    <Text style={styles.loadingText}>Memuat ringkasan sekolah...</Text>
                </View>
            </View>
        );
    }

    if (!data) {
        return (
            <View style={styles.card}>
                <Text style={styles.emptyText}>Gagal memuat ringkasan sekolah.</Text>
                {errorMsg ? (
                    <Text
                        style={[
                            styles.emptyText,
                            { color: '#DC2626', marginTop: 6, fontSize: 11 },
                        ]}
                    >
                        {errorMsg}
                    </Text>
                ) : null}
                <TouchableOpacity
                    style={styles.retryBtn}
                    onPress={() => fetchKepsekData(false)}
                >
                    <Text style={styles.retryText}>Muat Ulang</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const rekapGuru = data.rekap_guru || {};
    const rekapSiswa = data.rekap_siswa || {};

    return (
        <View>
            {/* ── 1. BADGE INFO KEDISIPLINAN GURU ── */}
            <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Kedisiplinan Guru</Text>
                <View style={styles.liveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveText}>
                        LIVE {lastSync ? `• ${lastSync}` : ''}
                    </Text>
                </View>
            </View>

            <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => navigation.navigate('Kedisiplinan Guru')}
                style={styles.card}
            >
                <View style={styles.cardHeaderRow}>
                    <Text style={styles.dateSub}>
                        {data.hari}, {data.tanggal} • Total {rekapGuru.total ?? 0} Guru
                    </Text>
                    <View style={styles.detailLink}>
                        <Text style={styles.detailLinkText}>Detail</Text>
                        <Ionicons name="chevron-forward" size={14} color={SKY.mid} />
                    </View>
                </View>

                <View style={styles.kpiRow}>
                    <View style={[styles.kpiBox, { backgroundColor: '#DCFCE7' }]}>
                        <Text style={[styles.kpiNum, { color: '#15803D' }]}>
                            {rekapGuru.hadir ?? 0}
                        </Text>
                        <Text style={[styles.kpiLbl, { color: '#15803D' }]}>Hadir</Text>
                    </View>

                    <View style={[styles.kpiBox, { backgroundColor: '#FFEDD5' }]}>
                        <Text style={[styles.kpiNum, { color: '#C2410C' }]}>
                            {rekapGuru.terlambat ?? 0}
                        </Text>
                        <Text style={[styles.kpiLbl, { color: '#C2410C' }]}>Terlambat</Text>
                    </View>

                    <View style={[styles.kpiBox, { backgroundColor: '#DBEAFE' }]}>
                        <Text style={[styles.kpiNum, { color: '#1D4ED8' }]}>
                            {rekapGuru.izin ?? 0}
                        </Text>
                        <Text style={[styles.kpiLbl, { color: '#1D4ED8' }]}>Izin/Sakit</Text>
                    </View>

                    <View style={[styles.kpiBox, { backgroundColor: '#FEE2E2' }]}>
                        <Text style={[styles.kpiNum, { color: '#B91C1C' }]}>
                            {rekapGuru.belum ?? 0}
                        </Text>
                        <Text style={[styles.kpiLbl, { color: '#B91C1C' }]}>Belum</Text>
                    </View>
                </View>
            </TouchableOpacity>

            {/* ── 2. BADGE INFO KEHADIRAN SISWA (H I S A T) ── */}
            <Text style={styles.sectionTitle}>Kehadiran Siswa</Text>
            <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => navigation.navigate('Kehadiran Siswa')}
                style={styles.card}
            >
                <View style={styles.siswaTopRow}>
                    <View style={styles.percentCircle}>
                        <Text style={styles.percentNum}>
                            {rekapSiswa.persen_hadir ?? 0}%
                        </Text>
                        <Text style={styles.percentLbl}>Hadir</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                        <Text style={styles.totalSiswaTitle}>
                            Total {rekapSiswa.total_siswa ?? 0} Siswa Terdaftar
                        </Text>
                        <Text style={styles.totalSiswaSub}>
                            Ketuk untuk melihat rekap kehadiran per kelas
                        </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={SKY.mid} />
                </View>

                <View style={styles.siswaBadgeGrid}>
                    {[
                        {
                            code: 'H',
                            label: 'Hadir',
                            val: rekapSiswa.H ?? 0,
                            bg: '#DCFCE7',
                            border: '#86EFAC',
                            color: '#15803D',
                        },
                        {
                            code: 'T',
                            label: 'Terlambat',
                            val: rekapSiswa.T ?? 0,
                            bg: '#FFEDD5',
                            border: '#FDBA74',
                            color: '#C2410C',
                        },
                        {
                            code: 'I',
                            label: 'Izin',
                            val: rekapSiswa.I ?? 0,
                            bg: '#DBEAFE',
                            border: '#93C5FD',
                            color: '#1D4ED8',
                        },
                        {
                            code: 'S',
                            label: 'Sakit',
                            val: rekapSiswa.S ?? 0,
                            bg: '#FEF3C7',
                            border: '#FCD34D',
                            color: '#B45309',
                        },
                        {
                            code: 'A',
                            label: 'Alpa',
                            val: rekapSiswa.A ?? 0,
                            bg: '#FEE2E2',
                            border: '#FCA5A5',
                            color: '#DC2626',
                        },
                    ].map((item) => (
                        <View
                            key={item.code}
                            style={[
                                styles.siswaBadgeCard,
                                { backgroundColor: item.bg, borderColor: item.border },
                            ]}
                        >
                            <View
                                style={[
                                    styles.siswaBadgeCodeDot,
                                    { backgroundColor: item.color },
                                ]}
                            >
                                <Text style={styles.siswaBadgeCodeText}>{item.code}</Text>
                            </View>
                            <Text style={[styles.siswaBadgeVal, { color: item.color }]}>
                                {item.val}
                            </Text>
                            <Text
                                style={[styles.siswaBadgeLbl, { color: item.color }]}
                                numberOfLines={1}
                            >
                                {item.label}
                            </Text>
                        </View>
                    ))}
                </View>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: SKY.navy,
        marginBottom: 10,
    },
    liveBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#86EFAC',
    },
    liveDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: '#16A34A',
        marginRight: 5,
    },
    liveText: { fontSize: 10, fontWeight: '800', color: '#15803D' },
    card: {
        backgroundColor: '#fff',
        borderRadius: 20,
        padding: 16,
        marginBottom: 20,
        shadowColor: SKY.mid,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 3,
        borderLeftWidth: 4,
        borderLeftColor: SKY.mid,
    },
    cardHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    dateSub: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    detailLink: { flexDirection: 'row', alignItems: 'center' },
    detailLinkText: {
        fontSize: 12,
        fontWeight: '700',
        color: SKY.mid,
        marginRight: 2,
    },
    kpiRow: { flexDirection: 'row', gap: 8 },
    kpiBox: {
        flex: 1,
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    kpiNum: { fontSize: 20, fontWeight: '800' },
    kpiLbl: { fontSize: 10, fontWeight: '700', marginTop: 2 },
    siswaTopRow: { flexDirection: 'row', alignItems: 'center' },
    percentCircle: {
        width: 66,
        height: 66,
        borderRadius: 33,
        backgroundColor: '#EAF7FF',
        borderWidth: 3,
        borderColor: SKY.mid,
        justifyContent: 'center',
        alignItems: 'center',
    },
    percentNum: { fontSize: 15, fontWeight: '800', color: SKY.navy },
    percentLbl: { fontSize: 10, fontWeight: '700', color: SKY.mid },
    totalSiswaTitle: { fontSize: 15, fontWeight: '800', color: SKY.navy },
    totalSiswaSub: { fontSize: 11, color: '#64748B', marginTop: 3 },
    siswaBadgeGrid: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
    },
    siswaBadgeCard: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 4,
        borderRadius: 14,
        borderWidth: 1,
    },
    siswaBadgeCodeDot: {
        width: 22,
        height: 22,
        borderRadius: 11,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 5,
    },
    siswaBadgeCodeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
    siswaBadgeVal: { fontSize: 16, fontWeight: '800' },
    siswaBadgeLbl: { fontSize: 9, fontWeight: '700', marginTop: 2 },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 20,
    },
    loadingText: { fontSize: 12, color: '#64748B', marginLeft: 8 },
    emptyText: { textAlign: 'center', fontSize: 12, color: '#64748B' },
    retryBtn: {
        alignSelf: 'center',
        marginTop: 10,
        backgroundColor: SKY.mid,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 10,
    },
    retryText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});