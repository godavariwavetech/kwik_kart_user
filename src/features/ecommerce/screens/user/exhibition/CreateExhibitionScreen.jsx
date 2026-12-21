import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, StatusBar, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import { showToast } from '../../../toast';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { ymd } from './exhibitionUi';
import { openSellerApp } from './openSellerApp';

const ORANGE = '#BD96A1';

function Field({ label, required, children }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={{ color: '#B3402F' }}> *</Text> : null}
      </Text>
      {children}
    </View>
  );
}

// Create Exhibition form (UI only): name, dates, venue, description -> submitted for approval.
export default function CreateExhibitionScreen({ navigation }) {
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('');
  const [description, setDescription] = useState('');
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [picking, setPicking] = useState(null); // 'start' | 'end'
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState({});

  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState(null);

  const submit = async () => {
    const e = {};
    if (!name.trim()) e.name = 'Enter the exhibition name';
    if (!venue.trim()) e.venue = 'Enter the venue';
    if (!start) e.start = 'Pick a start date';
    if (!end) e.end = 'Pick an end date';
    else if (start && end < start) e.end = 'End date must be after the start date';
    setErrors(e);
    if (Object.keys(e).length) return showToast('Please fix the highlighted fields');
    setBusy(true);
    try {
      // Goes to Super Admin as a pending request; the server makes this login its Exhibition Admin.
      const res = await exhibitionsApi.createExhibition({
        title: name.trim(),
        description: description.trim() || undefined,
        venue_address: [venue.trim(), city.trim()].filter(Boolean).join(', '),
        start_date: `${ymd(start)} 00:00:00`,
        end_date: `${ymd(end)} 23:59:59`,
      });
      setCode(res.data.exhibition.code);
      setSubmitted(true);
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const dateBox = (key, value) => (
    <TouchableOpacity
      style={[styles.input, styles.dateBox, errors[key] && styles.inputError]}
      activeOpacity={0.8}
      onPress={() => setPicking(key)}
    >
      <Icon name="calendar-outline" size={18} color="#B3A6A1" />
      <Text style={[styles.dateText, !value && { color: '#B3A6A1' }]}>{value ? format(value, 'dd MMM yyyy') : 'Select'}</Text>
    </TouchableOpacity>
  );

  if (submitted) {
    return (
      <SafeAreaView style={styles.bg} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.done}>
          <View style={styles.doneIcon}>
            <Icon name="checkmark" size={40} color="#FFFFFF" />
          </View>
          <Text style={styles.doneTitle}>Submitted for approval</Text>
          <Text style={styles.doneSub}>
            “{name.trim()}” has been sent to Super Admin. You'll become its Exhibition Admin once it's approved, and we'll notify you.
          </Text>
          <View style={styles.statusPill}>
            <Icon name="time-outline" size={14} color="#8C5A69" />
            <Text style={styles.statusText}>Pending approval</Text>
          </View>
          <TouchableOpacity style={styles.primary} activeOpacity={0.85} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryText}>Done</Text>
          </TouchableOpacity>
          <Text style={styles.doneSub}>
            Once approved, open the KwikKart Seller app with this same mobile number and go to My Organizations, Exhibitions to manage it.
            {code ? ` Its join code will be ${code}.` : ''}
          </Text>
          <TouchableOpacity style={styles.sellerBtn} activeOpacity={0.85} onPress={openSellerApp}>
            <Icon name="open-outline" size={16} color="#FFFFFF" />
            <Text style={styles.sellerBtnText}>Open Seller app</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.replace('MyExhibitions')}>
            <Text style={styles.demoLink}>See my exhibitions</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.bg} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} activeOpacity={0.7} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={20} color="#2B1A1F" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Create Exhibition</Text>
          <Text style={styles.headerSub}>You'll be the Exhibition Admin</Text>
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Field label="Exhibition name" required>
            <TextInput
              style={[styles.input, errors.name && styles.inputError]}
              value={name}
              onChangeText={setName}
              maxLength={120}
              placeholder="e.g. Kwikkart Summer Expo"
              placeholderTextColor="#B3A6A1"
            />
            {errors.name ? <Text style={styles.err}>{errors.name}</Text> : null}
          </Field>
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Field label="Start date" required>
                {dateBox('start', start)}
                {errors.start ? <Text style={styles.err}>{errors.start}</Text> : null}
              </Field>
            </View>
            <View style={{ flex: 1 }}>
              <Field label="End date" required>
                {dateBox('end', end)}
                {errors.end ? <Text style={styles.err}>{errors.end}</Text> : null}
              </Field>
            </View>
          </View>
          <Field label="Venue" required>
            <TextInput
              style={[styles.input, errors.venue && styles.inputError]}
              value={venue}
              onChangeText={setVenue}
              placeholder="Hall / ground / address"
              placeholderTextColor="#B3A6A1"
            />
            {errors.venue ? <Text style={styles.err}>{errors.venue}</Text> : null}
          </Field>
          <Field label="City">
            <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. Hyderabad" placeholderTextColor="#B3A6A1" />
          </Field>
          <Field label="Description">
            <TextInput
              style={[styles.input, styles.multi]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="What is this exhibition about? Who should visit?"
              placeholderTextColor="#B3A6A1"
              textAlignVertical="top"
            />
          </Field>

          <View style={styles.infoBox}>
            <Icon name="information-circle-outline" size={18} color={ORANGE} />
            <Text style={styles.infoText}>
              After Super Admin approves, you can manage stalls, approvals, products and the share link from the Admin dashboard.
            </Text>
          </View>

          <TouchableOpacity style={[styles.primary, busy && { opacity: 0.6 }]} activeOpacity={0.85} onPress={submit} disabled={busy}>
            <Text style={styles.primaryText}>{busy ? 'Submitting...' : 'Submit for approval'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {picking ? (
        <DateTimePicker
          value={(picking === 'start' ? start : end) || start || new Date()}
          mode="date"
          minimumDate={picking === 'end' && start ? start : new Date()}
          onChange={(ev, d) => {
            const which = picking;
            setPicking(null);
            if (ev.type === 'dismissed' || !d) return;
            if (which === 'start') {
              setStart(d);
              if (end && end < d) setEnd(null);
            } else {
              setEnd(d);
            }
            setErrors((p) => ({ ...p, [which]: undefined }));
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#F4ECDF' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  back: { width: 36, height: 36, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 2, shadowColor: '#2B1A1F', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  headerSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  body: { padding: 16, paddingBottom: 32 },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', color: '#2B1A1F', marginBottom: 6 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#EADFD0', borderRadius: 14, paddingHorizontal: 12, height: 48, fontSize: 14, color: '#2B1A1F' },
  inputError: { borderColor: '#B3402F' },
  multi: { height: 110, paddingTop: 12 },
  twoCol: { flexDirection: 'row', gap: 12 },
  dateBox: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateText: { fontSize: 14, color: '#2B1A1F' },
  err: { fontSize: 12, color: '#B3402F', marginTop: 4 },
  infoBox: { flexDirection: 'row', gap: 8, backgroundColor: '#F1E3E7', borderRadius: 14, padding: 12, marginBottom: 16 },
  infoText: { flex: 1, fontSize: 12.5, color: '#8C5A69', lineHeight: 18 },
  primary: { backgroundColor: ORANGE, borderRadius: 14, height: 50, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  doneIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#641E32', alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 22, fontWeight: '700', color: '#2B1A1F', marginTop: 6 },
  doneSub: { fontSize: 14, color: '#7D6F70', textAlign: 'center', lineHeight: 21 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1E3E7', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 12 },
  demoLink: { fontSize: 13, fontWeight: '700', color: ORANGE, marginTop: 6 },
  sellerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: ORANGE, borderRadius: 14, height: 46, paddingHorizontal: 22, marginTop: 12 },
  sellerBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  statusText: { fontSize: 12.5, fontWeight: '700', color: '#8C5A69' },
});
