import React, { useState } from 'react';
import { View, Text, TextInput, Switch, Image, TouchableOpacity, ActivityIndicator, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { launchImageLibrary } from 'react-native-image-picker';
import { format, subYears } from 'date-fns';
import FormScreen from '../../../../components/ui/FormScreen';
import { showToast, confirm } from '../../toast';
import * as deliveryBoysApi from '../../../../api/endpoints/deliveryBoys';
import { ECOM } from '../../palette';
import { GreenHeader, VEHICLE_TYPES, initialOf } from './deliveryBoyUi';

// Add a delivery boy (Option A / B), or -- with route.params.boy -- finish an invited boy's
// registration on his behalf. "Complete registration now" ON = active straight away (Option A)
// and asks for everything the Delivery app's own sign-up asks (kwikkart_delivery CreateProfile +
// Vehicle & Documents): photo, name, email, city, date of birth (18+), vehicle, and the ID proofs.
// OFF = saved as an invitation, the boy registers in the Delivery app with this same mobile and
// is then active without any approval (Option B). Duplicates and conflicts are refused by the
// backend (one account per mobile), which also re-checks every rule below.
//
// FormScreen keeps the focused field above the keyboard -- RN 0.83 forces edge-to-edge on
// Android, where the manifest's adjustResize does nothing, so a plain ScrollView let the keyboard
// cover the lower fields.
const MOBILE_RE = /^[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_AGE = 18;
// Same list as the Delivery app's Create Profile.
const CITIES = ['Rajahmundry', 'Kakinada', 'Visakhapatnam', 'Vijayawada', 'Guntur', 'Eluru', 'Bhimavaram'];
const DOCS = [
  { key: 'drivingLicence', title: 'Driving licence', required: true },
  { key: 'aadhaar', title: 'Aadhaar card', required: true },
  { key: 'vehicleRc', title: 'Vehicle RC', required: true, vehicleOnly: true },
  { key: 'pan', title: 'PAN card', required: false },
];
const dataUri = (asset) => (asset?.base64 ? `data:${asset.type || 'image/jpeg'};base64,${asset.base64}` : null);

export default function DeliveryBoyFormScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { orgId, boy } = route.params || {};
  const completing = !!boy;
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState(null);
  const [name, setName] = useState(boy?.name || '');
  const [mobile, setMobile] = useState(boy?.mobile || '');
  const [email, setEmail] = useState(boy?.email || '');
  const [complete, setComplete] = useState(completing);
  const [city, setCity] = useState(null);
  const [dob, setDob] = useState(null);
  const [dobOpen, setDobOpen] = useState(false);
  const [vehicleType, setVehicleType] = useState(null);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [documents, setDocuments] = useState({});
  const [saving, setSaving] = useState(null);

  const maxDob = subYears(new Date(), MIN_AGE);
  const needsNumber = !!vehicleType && vehicleType !== 'Bicycle';
  const docs = DOCS.filter((d) => !d.vehicleOnly || needsNumber || !vehicleType);

  const pickImage = async (opts) => {
    const res = await launchImageLibrary({ mediaType: 'photo', quality: 0.8, includeBase64: true, ...opts });
    if (res.errorMessage) {
      showToast(res.errorMessage);
      return null;
    }
    return res.assets?.[0] || null;
  };
  const onPickPhoto = async () => {
    const a = await pickImage({ maxWidth: 800, maxHeight: 800 });
    if (a) setPhoto(a);
  };
  // ID proofs go to private storage as JPEG/PNG (kycCtrl.uploadDocument).
  const onPickDoc = async (key) => {
    const a = await pickImage({ maxWidth: 1600, maxHeight: 1600 });
    if (a) setDocuments((d) => ({ ...d, [key]: a }));
  };

  const onDobChange = (event, date) => {
    if (Platform.OS === 'android') setDobOpen(false);
    if (event.type === 'set' && date) setDob(date);
  };

  const submit = async () => {
    const digits = mobile.replace(/\D/g, '');
    if (!completing) {
      if (!name.trim()) return showToast('Enter the full name');
      if (!MOBILE_RE.test(digits)) return showToast('Enter a valid 10-digit mobile number');
      if (email.trim() && !EMAIL_RE.test(email.trim())) return showToast('Enter a valid email address');
    }
    if (complete) {
      if (!city) return showToast('Select the city');
      if (!dob) return showToast('Select the date of birth');
      if (!vehicleType) return showToast('Select the vehicle type');
      if (needsNumber && !vehicleNumber.trim()) return showToast('Enter the vehicle number');
      const missing = docs.find((d) => d.required && !documents[d.key]);
      if (missing) return showToast(`Upload the ${missing.title}`);
    }

    try {
      let registration = { complete_registration: false };
      if (complete) {
        setSaving('Uploading documents…');
        const refs = {};
        for (const d of docs) {
          if (!documents[d.key]) continue;
          const image = dataUri(documents[d.key]);
          if (!image) throw new Error(`Couldn't read the ${d.title} photo. Pick it again.`);
          refs[d.key] = (await deliveryBoysApi.uploadDocument(image)).data.file_ref;
        }
        registration = {
          complete_registration: true,
          city,
          dob: format(dob, 'yyyy-MM-dd'),
          vehicle_type: vehicleType,
          vehicle_number: needsNumber ? vehicleNumber.trim().toUpperCase() : undefined,
          documents: refs,
        };
      }
      setSaving('Saving…');
      const photoUri = dataUri(photo) || undefined;
      if (completing) {
        await deliveryBoysApi.update(orgId, boy.id, { ...registration, photo: photoUri });
        showToast('Registration completed. The account is active.');
        navigation.goBack();
        return;
      }
      const res = await deliveryBoysApi.create(orgId, {
        name: name.trim(),
        mobile: digits,
        email: email.trim() || undefined,
        photo: photoUri,
        ...registration,
      });
      const saved = res.data.delivery_boy;
      await confirm({
        title: saved.status_key === 'active' ? 'Delivery boy added' : 'Invitation saved',
        message:
          saved.status_key === 'active'
            ? `${saved.name} is active. They can sign in to the Kwik Kart Delivery app with +91 ${saved.mobile} and start receiving orders.`
            : `Ask ${saved.name} to install the Kwik Kart Delivery app and register with +91 ${saved.mobile}. Their account is activated as soon as they finish. No approval needed.`,
        confirmText: 'OK',
        blocking: true,
      });
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(null);
    }
  };

  const field = (label, props) => (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, props.editable === false && styles.inputLocked]}
        placeholderTextColor="#9A9A9A"
        {...props}
      />
    </>
  );

  const chips = (options, value, onPick) => (
    <View style={styles.chips}>
      {options.map((o) => (
        <TouchableOpacity
          key={o}
          style={[styles.chip, value === o && styles.chipOn]}
          activeOpacity={0.8}
          onPress={() => onPick(o)}
        >
          <Text style={[styles.chipText, value === o && styles.chipTextOn]}>{o}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={styles.container}>
      <GreenHeader
        title={completing ? 'Complete registration' : 'Add delivery boy'}
        subtitle={completing ? boy.name : 'Same details as the Delivery app sign-up'}
      />
      <FormScreen style={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
        <TouchableOpacity style={styles.avatarWrap} activeOpacity={0.8} onPress={onPickPhoto}>
          <View style={styles.avatar}>
            {photo ? (
              <Image source={{ uri: photo.uri }} style={styles.avatarImage} />
            ) : boy?.photo_url ? (
              <Image source={{ uri: boy.photo_url }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{name.trim() ? initialOf(name) : '?'}</Text>
            )}
          </View>
          <View style={styles.uploadRow}>
            <Icon name="camera-outline" size={15} color={ECOM.primary} />
            <Text style={styles.uploadText}>{photo ? 'Change profile photo' : 'Upload profile photo (optional)'}</Text>
          </View>
        </TouchableOpacity>

        {field('Full name', { value: name, onChangeText: setName, placeholder: 'Full name', autoCapitalize: 'words', editable: !completing })}
        {field('Mobile number', {
          value: mobile,
          onChangeText: (t) => setMobile(t.replace(/\D/g, '').slice(0, 10)),
          placeholder: '10-digit mobile number',
          keyboardType: 'number-pad',
          maxLength: 10,
          editable: !completing,
        })}
        {field('Email address (optional)', {
          value: email,
          onChangeText: setEmail,
          placeholder: 'name@example.com',
          keyboardType: 'email-address',
          autoCapitalize: 'none',
          autoCorrect: false,
          editable: !completing,
        })}

        {!completing ? (
          <View style={styles.toggleRow}>
            <View style={styles.toggleText}>
              <Text style={styles.toggleTitle}>Complete registration now</Text>
              <Text style={styles.toggleSub}>
                {complete
                  ? 'Fill in their details and documents below. The account is active right away.'
                  : 'They finish registering in the Delivery app with this number, then they are active. No approval needed.'}
              </Text>
            </View>
            <Switch
              value={complete}
              onValueChange={setComplete}
              trackColor={{ false: '#D6D6D6', true: ECOM.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        ) : null}

        {complete ? (
          <>
            <Text style={styles.section}>Personal details</Text>
            <Text style={styles.label}>City</Text>
            {chips(CITIES, city, setCity)}

            <Text style={styles.label}>Date of birth</Text>
            <TouchableOpacity style={styles.input} activeOpacity={0.8} onPress={() => setDobOpen(true)}>
              <View style={styles.dobRow}>
                <Text style={dob ? styles.dobValue : styles.dobPlaceholder}>
                  {dob ? format(dob, 'dd MMM yyyy') : `Select date (${MIN_AGE}+ only)`}
                </Text>
                <Icon name="calendar-outline" size={18} color="#8A8A8A" />
              </View>
            </TouchableOpacity>
            {dobOpen ? (
              <DateTimePicker
                value={dob || maxDob}
                mode="date"
                maximumDate={maxDob}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onDobChange}
              />
            ) : null}

            <Text style={styles.section}>Vehicle</Text>
            <Text style={styles.label}>Vehicle type</Text>
            {chips(VEHICLE_TYPES, vehicleType, setVehicleType)}
            {needsNumber
              ? field('Vehicle number', {
                  value: vehicleNumber,
                  onChangeText: setVehicleNumber,
                  placeholder: 'e.g. AP05AB1234',
                  autoCapitalize: 'characters',
                  autoCorrect: false,
                })
              : null}

            <Text style={styles.section}>Documents</Text>
            {docs.map((d) => {
              const picked = documents[d.key];
              return (
                <TouchableOpacity key={d.key} style={styles.doc} activeOpacity={0.8} onPress={() => onPickDoc(d.key)}>
                  {picked ? (
                    <Image source={{ uri: picked.uri }} style={styles.docThumb} />
                  ) : (
                    <View style={[styles.docThumb, styles.docEmpty]}>
                      <Icon name="document-attach-outline" size={20} color="#8A8A8A" />
                    </View>
                  )}
                  <View style={styles.docText}>
                    <Text style={styles.docTitle}>{d.title}</Text>
                    <Text style={[styles.docSub, picked && styles.docDone]}>
                      {picked ? 'Uploaded · tap to replace' : d.required ? 'Required' : 'Optional'}
                    </Text>
                  </View>
                  <Icon
                    name={picked ? 'checkmark-circle' : 'cloud-upload-outline'}
                    size={22}
                    color={picked ? ECOM.primary : '#8A8A8A'}
                  />
                </TouchableOpacity>
              );
            })}
          </>
        ) : null}

        <TouchableOpacity
          style={[styles.button, saving && styles.buttonBusy]}
          activeOpacity={0.85}
          onPress={submit}
          disabled={!!saving}
        >
          {saving ? (
            <View style={styles.busyRow}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.busyText}>{saving}</Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>
              {completing ? 'Complete registration' : complete ? 'Add & activate' : 'Save invitation'}
            </Text>
          )}
        </TouchableOpacity>
      </FormScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16 },
  avatarWrap: { alignItems: 'center', marginBottom: 4 },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 84, height: 84 },
  avatarText: { fontSize: 30, fontWeight: 'bold', color: ECOM.primary },
  uploadRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  uploadText: { fontSize: 13, color: ECOM.primary, fontWeight: '500', marginLeft: 4 },
  section: { fontSize: 15, fontWeight: 'bold', color: '#1A1A1A', marginTop: 22 },
  label: { fontSize: 13, color: '#555555', marginTop: 14, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#D6D6D6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    minHeight: 46,
    justifyContent: 'center',
    fontSize: 15,
    color: '#1A1A1A',
  },
  inputLocked: { backgroundColor: '#F5F6F8', color: '#6B6B6B' },
  dobRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dobValue: { fontSize: 15, color: '#1A1A1A' },
  dobPlaceholder: { fontSize: 15, color: '#9A9A9A' },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    padding: 14,
    borderRadius: 12,
    backgroundColor: ECOM.primarySoft,
  },
  toggleText: { flex: 1, marginRight: 12 },
  toggleTitle: { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  toggleSub: { fontSize: 12, color: '#555555', marginTop: 4, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    borderWidth: 1,
    borderColor: '#D6D6D6',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  chipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  chipText: { fontSize: 13, color: '#1A1A1A' },
  chipTextOn: { color: '#FFFFFF', fontWeight: '600' },
  doc: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  docThumb: { width: 48, height: 48, borderRadius: 8, marginRight: 12 },
  docEmpty: { backgroundColor: '#F5F6F8', alignItems: 'center', justifyContent: 'center' },
  docText: { flex: 1 },
  docTitle: { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  docSub: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  docDone: { color: ECOM.primary },
  button: { backgroundColor: ECOM.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 28 },
  buttonBusy: { opacity: 0.8 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  busyRow: { flexDirection: 'row', alignItems: 'center' },
  busyText: { color: '#FFFFFF', fontSize: 14, marginLeft: 8 },
});
