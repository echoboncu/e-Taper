// src/services/profileApi.js
const API_BASE = 'http://taper-presensi.my.id/api';

// Helper: ambil token & id dari AsyncStorage
import AsyncStorage from '@react-native-async-storage/async-storage';

async function getAuth() {
  const saved = await AsyncStorage.getItem('@epresensi_user');
  if (!saved) return null;
  const user = JSON.parse(saved);
  return { token: user.token, id: user.id };
}

// ── GET profil ──
export async function fetchProfile() {
  const auth = await getAuth();
  if (!auth) throw new Error('Sesi tidak ditemukan. Login ulang.');

  const res = await fetch(
    `${API_BASE}/profile.php?id=${auth.id}`,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
    }
  );
  return res.json();
}

// ── Ganti password ──
export async function changePassword(passLama, passBaru, passKonfirmasi) {
  const auth = await getAuth();
  if (!auth) throw new Error('Sesi tidak ditemukan. Login ulang.');

  const res = await fetch(
    `${API_BASE}/change_password.php?id=${auth.id}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        pass_lama: passLama,
        pass_baru: passBaru,
        pass_konfirmasi: passKonfirmasi,
      }),
    }
  );
  return res.json();
}

// ── Ganti foto ──
export async function changePhoto(uri) {
  const auth = await getAuth();
  if (!auth) throw new Error('Sesi tidak ditemukan. Login ulang.');

  const formData = new FormData();

  // Ambil nama & tipe file dari URI
  const uriParts = uri.split('/');
  const fileName = uriParts[uriParts.length - 1];
  const ext = fileName.split('.').pop().toLowerCase();
  const mime = ext === 'png' ? 'image/png' : 'image/jpeg';

  formData.append('foto', {
    uri,
    name: fileName,
    type: mime,
  });

  const res = await fetch(
    `${API_BASE}/change_photo.php?id=${auth.id}`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${auth.token}`,
        // JANGAN set Content-Type — biarkan fetch yang set boundary multipart
      },
      body: formData,
    }
  );
  return res.json();
}