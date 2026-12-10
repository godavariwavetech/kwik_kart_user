import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import { MY_STALL, aiToolsFor } from './exhibitionData';
import { Btn, Field, Page, X, inputStyle } from './exhibitionUi';

// Add product (static): photo, name, price, category, and "Fill with AI" when the stall's store type has it.
export default function ExhibitionAddProductScreen({ navigation }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [errors, setErrors] = useState({});
  const hasAi = aiToolsFor(MY_STALL.type).includes('AI product details');

  const save = () => {
    const e = {};
    if (!name.trim()) e.name = 'Enter the product name';
    if (!String(price).trim() || Number.isNaN(Number(price))) e.price = 'Enter a valid price';
    setErrors(e);
    if (Object.keys(e).length) return;
    showToast('Product saved (demo)');
    navigation.goBack();
  };

  return (
    <Page navigation={navigation} title="Add product" subtitle={`Stall ${MY_STALL.stallNo} · ${MY_STALL.shop}`}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <TouchableOpacity style={styles.photo} activeOpacity={0.85} onPress={() => showToast('Photo picker opens here')}>
            <Icon name="camera-outline" size={32} color="#9AA4B2" />
            <Text style={styles.photoText}>Add photo</Text>
          </TouchableOpacity>

          <Field label="Name" required error={errors.name}>
            <TextInput style={[inputStyle, errors.name && styles.err]} value={name} onChangeText={setName} placeholder="e.g. Silk saree" placeholderTextColor="#9AA4B2" />
          </Field>
          <Field label="Price (₹)" required error={errors.price}>
            <TextInput style={[inputStyle, errors.price && styles.err]} value={price} onChangeText={setPrice} keyboardType="numeric" placeholder="e.g. 2499" placeholderTextColor="#9AA4B2" />
          </Field>
          <Field label="Category">
            <TextInput style={inputStyle} value={category} onChangeText={setCategory} placeholder="e.g. Sarees" placeholderTextColor="#9AA4B2" />
          </Field>

          {hasAi ? <Btn label="Fill with AI" icon="sparkles" color={X.purple} outline style={{ marginBottom: 12 }} onPress={() => showToast('AI fills the details from the photo')} /> : null}
          <Btn label="Save product" color={X.purple} onPress={save} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 32 },
  photo: { height: 150, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CBD5C0', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  photoText: { fontSize: 13, color: X.gray, marginTop: 4 },
  err: { borderColor: '#D93025' },
});
