// src/utils/notificationBellStore.js
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX_LIST = '@etaper_bell_list_';
const PREFIX_DISMISSED = '@etaper_bell_dismissed_';

function buildStableId(item = {}) {
  if (item.id && !String(item.id).startsWith('undefined')) {
    return String(item.id);
  }
  const d = item.data || {};
  return `${d.screen || 'notif'}_${d.id_siswa || ''}_${d.id_kategori || ''}_${d.tanggal || ''}_${item.title || ''}`;
}

export async function getBellNotifications(userKey) {
  if (!userKey) return [];
  try {
    const raw = await AsyncStorage.getItem(`${PREFIX_LIST}${userKey}`);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

export async function saveBellNotification(userKey, item) {
  if (!userKey || !item) return [];
  try {
    const stableId = buildStableId(item);

    // Cek apakah notifikasi ini sudah pernah dihapus oleh user
    const rawDismissed = await AsyncStorage.getItem(`${PREFIX_DISMISSED}${userKey}`);
    const dismissedIds = rawDismissed ? JSON.parse(rawDismissed) : [];
    if (Array.isArray(dismissedIds) && dismissedIds.includes(stableId)) {
      return await getBellNotifications(userKey);
    }

    const current = await getBellNotifications(userKey);
    const filtered = current.filter((n) => String(n.id) !== stableId);

    const newItem = {
      ...item,
      id: stableId,
      read: false,
      createdAt: item.createdAt || new Date().toISOString(),
    };

    const next = [newItem, ...filtered].slice(0, 30);
    await AsyncStorage.setItem(`${PREFIX_LIST}${userKey}`, JSON.stringify(next));
    return next;
  } catch (_) {
    return [];
  }
}

export async function removeBellNotification(userKey, notifId) {
  if (!userKey || !notifId) return [];
  try {
    const targetId = String(notifId);

    // 1. Hapus dari daftar aktif
    const current = await getBellNotifications(userKey);
    const next = current.filter((n) => String(n.id) !== targetId);
    await AsyncStorage.setItem(`${PREFIX_LIST}${userKey}`, JSON.stringify(next));

    // 2. Catat ke daftar dismissed agar tidak muncul lagi saat login ulang
    const rawDismissed = await AsyncStorage.getItem(`${PREFIX_DISMISSED}${userKey}`);
    const dismissedIds = rawDismissed ? JSON.parse(rawDismissed) : [];
    const nextDismissed = Array.from(new Set([targetId, ...dismissedIds])).slice(0, 100);
    await AsyncStorage.setItem(`${PREFIX_DISMISSED}${userKey}`, JSON.stringify(nextDismissed));

    return next;
  } catch (_) {
    return [];
  }
}

export async function clearAllBellNotifications(userKey) {
  if (!userKey) return [];
  try {
    const current = await getBellNotifications(userKey);
    const currentIds = current.map((n) => String(n.id));

    const rawDismissed = await AsyncStorage.getItem(`${PREFIX_DISMISSED}${userKey}`);
    const dismissedIds = rawDismissed ? JSON.parse(rawDismissed) : [];
    const nextDismissed = Array.from(new Set([...currentIds, ...dismissedIds])).slice(0, 100);

    await AsyncStorage.setItem(`${PREFIX_LIST}${userKey}`, JSON.stringify([]));
    await AsyncStorage.setItem(`${PREFIX_DISMISSED}${userKey}`, JSON.stringify(nextDismissed));
    return [];
  } catch (_) {
    return [];
  }
}