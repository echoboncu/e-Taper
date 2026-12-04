// src/utils/pushNotifications.js
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerStudentPushToken(user) {
  if (!user || user.role !== 'siswa' || Platform.OS === 'web') return;
  if (!Device.isDevice) return;

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Notifikasi Akademik',
        importance: Notifications.AndroidImportance.MAX,
      });
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const expoToken = tokenRes?.data;
    if (!expoToken) return;

    const userId = user.id_siswa || user.id;
    await fetch(
      `https://taper-presensi.my.id/api/siswa_portal.php?id=${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user.token || ''}`,
        },
        body: JSON.stringify({
          action: 'save_push_token',
          id: userId,
          id_siswa: userId,
          role: 'siswa',
          expo_token: expoToken,
        }),
      }
    );
  } catch (_) {
    // Abaikan jika perangkat simulator atau offline
  }
}

export default function IgnoreRoute() { return null; }