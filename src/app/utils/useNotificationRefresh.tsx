// src/utils/useNotificationRefresh.js
import Constants from 'expo-constants';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

let Notifications = null;
try {
  // Hindari memuat modul native push di Web atau Expo Go Android SDK 53+
  const isExpoGoAndroid =
    Platform.OS === 'android' && Constants.appOwnership === 'expo';
  if (Platform.OS !== 'web' && !isExpoGoAndroid) {
    Notifications = require('expo-notifications');
  }
} catch (e) {
  Notifications = null;
}

export function useNotificationRefresh(onTrigger) {
  const callbackRef = useRef(onTrigger);
  callbackRef.current = onTrigger;

  useEffect(() => {
    if (!Notifications) return;

    let recvSub = null;
    let respSub = null;

    try {
      if (typeof Notifications.addNotificationReceivedListener === 'function') {
        recvSub = Notifications.addNotificationReceivedListener(() => {
          callbackRef.current?.();
        });
      }

      if (
        typeof Notifications.addNotificationResponseReceivedListener ===
        'function'
      ) {
        respSub = Notifications.addNotificationResponseReceivedListener(() => {
          callbackRef.current?.();
        });
      }
    } catch (e) {
      // Abaikan jika tidak didukung di Expo Go
    }

    return () => {
      try {
        recvSub?.remove?.();
        respSub?.remove?.();
      } catch (e) {}
    };
  }, []);
}