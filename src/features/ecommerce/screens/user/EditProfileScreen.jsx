import React, { useState } from 'react';
import { View, Text, TextInput, Image, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import FormScreen from '../../../../components/ui/FormScreen';
import { ECOM } from '../../palette';
import { showToast } from '../../toast';
import { updateProfile } from '../../../../store/slices/authSlice';
import { pickAndUploadPhoto } from '../../../../utils/profilePhoto';
import { GreenHeader, initialOf } from '../admin/deliveryBoyUi';

// Super Mart's own Edit Profile (2026-10-31): just the person's details -- photo, name, email,
// with the login mobile shown read-only. Replaces the temple-themed ProfileScreen (route
// "Profile"), which also carried KYC / identity links this app doesn't use.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EditProfileScreen({ navigation }) {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user) || {};
  const [name, setName] = useState(user.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const changePhoto = async () => {
    setUploading(true);
    try {
      await pickAndUploadPhoto(dispatch);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (saving) return;
    if (!name.trim()) return showToast('Enter your name');
    if (email.trim() && !EMAIL_RE.test(email.trim())) return showToast('Enter a valid email');
    setSaving(true);
    const fields = { name: name.trim() };
    if (email.trim()) fields.email = email.trim();
    const action = await dispatch(updateProfile(fields));
    setSaving(false);
    if (action.meta.requestStatus === 'rejected') return showToast(action.payload);
    showToast('Profile updated');
    navigation.goBack();
  };

  return (
    <View style={styles.container}>
      <GreenHeader title="Edit Profile" />
      <FormScreen style={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <TouchableOpacity style={styles.avatarWrap} activeOpacity={0.85} onPress={changePhoto} disabled={uploading}>
          <View style={styles.avatar}>
            {user.profile_image ? (
              <Image source={{ uri: user.profile_image }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initialOf(user.name)}</Text>
            )}
            {uploading ? (
              <View style={styles.avatarBusy}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : null}
          </View>
          <View style={styles.cameraBadge}>
            <Icon name="camera" size={15} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
        <Text style={styles.photoHint}>Tap to change photo</Text>

        <View style={styles.card}>
          <Text style={styles.label}>
            Full name <Text style={styles.req}>*</Text>
          </Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor="#A8A39B"
            maxLength={120}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Mobile number</Text>
          <View style={[styles.input, styles.inputLocked]}>
            <Text style={styles.lockedText}>{user.mobile ? `+91 ${user.mobile}` : '—'}</Text>
            <Icon name="lock-closed-outline" size={16} color="#A8A39B" />
          </View>
          <Text style={styles.help}>Your login number can't be changed here.</Text>

          <Text style={styles.label}>Email (optional)</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor="#A8A39B"
            keyboardType="email-address"
            autoCapitalize="none"
            maxLength={150}
          />
        </View>

        <TouchableOpacity style={[styles.save, saving && styles.saveBusy]} activeOpacity={0.85} onPress={save} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save changes</Text>}
        </TouchableOpacity>
      </FormScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F4EF' },
  content: { padding: 16 },
  avatarWrap: { alignSelf: 'center', marginTop: 8 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: ECOM.primarySoft,
    borderWidth: 3,
    borderColor: ECOM.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarText: { fontSize: 38, fontWeight: 'bold', color: ECOM.primary },
  avatarBusy: { ...StyleSheet.absoluteFillObject, backgroundColor: '#00000055', alignItems: 'center', justifyContent: 'center' },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: ECOM.primary,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoHint: { textAlign: 'center', fontSize: 12, color: '#77736D', marginTop: 8, marginBottom: 20 },
  card: { borderWidth: 1, borderColor: '#EAE3D8', borderRadius: 16, padding: 14 },
  label: { fontSize: 13, fontWeight: '600', color: '#262522', marginBottom: 6 },
  req: { color: '#B3402F' },
  input: {
    borderWidth: 1,
    borderColor: '#EAE3D8',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#262522',
    marginBottom: 14,
  },
  inputLocked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F3F3F1', marginBottom: 4 },
  lockedText: { fontSize: 14, color: '#77736D' },
  help: { fontSize: 11.5, color: '#77736D', marginBottom: 14 },
  save: { backgroundColor: ECOM.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  saveBusy: { opacity: 0.8 },
  saveText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
