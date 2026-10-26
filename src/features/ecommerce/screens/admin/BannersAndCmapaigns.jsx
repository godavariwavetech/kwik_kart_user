import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  Switch,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { launchImageLibrary } from 'react-native-image-picker';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { showToast } from '../../toast';
import * as bannersApi from '../../../../api/endpoints/ecommerceBanners';

const COLORS = {
  primaryGreen: '#44A114',
  lightGreenBg: '#F0F9EC',
  background: '#FFFFFF',
  cardBg: '#FAFAFA',
  textDark: '#1A1A1A',
  textLight: '#7A7A7A',
  border: '#E2E4E8',
  inputBg: '#FFFFFF',
};

// Add / edit an org's ecommerce banner. Only image, title and active are real columns on
// org_ecommerce_banners_t (2026-09-18-org-ecommerce-categories-banners.sql) — this form only
// asks for what the backend can actually store; there's no placement/target/scheduling
// system behind banners yet, so those aren't offered here.
export default function BannersAndCampaignsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { orgId, banner } = route.params || {};
  const insets = useSafeAreaInsets();

  const [bannerImage, setBannerImage] = useState(banner?.banner_image || null);
  const [title, setTitle] = useState(banner?.title || '');
  const [isActive, setIsActive] = useState(banner?.is_active !== 0);
  const [saving, setSaving] = useState(false);

  const pickImage = async () => {
    const r = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.8,
    });
    const asset = r.assets?.[0];
    if (asset?.base64) setBannerImage(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
  };

  const save = async () => {
    if (!bannerImage) return showToast('Banner image is required');
    setSaving(true);
    try {
      const payload = { banner_image: bannerImage, title: title.trim() || null, is_active: isActive };
      if (banner?.id) await bannersApi.update(banner.id, payload);
      else await bannersApi.create(orgId, payload);
      showToast(banner?.id ? 'Banner updated' : 'Banner published');
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{banner?.id ? 'Edit Banner' : 'Add New Banner'}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Banner Image Upload Area */}
        <Text style={styles.inputLabel}>Banner Image *</Text>
        <TouchableOpacity
          style={styles.uploadCard}
          onPress={pickImage}
          activeOpacity={0.8}
        >
          {bannerImage ? (
            <View style={styles.previewContainer}>
              <Image source={{ uri: bannerImage }} style={styles.previewImage} />
              <TouchableOpacity
                style={styles.removeImageBtn}
                onPress={() => setBannerImage(null)}
              >
                <Icon name="close" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.uploadPlaceholder}>
              <View style={styles.uploadIconCircle}>
                <MaterialCommunityIcons name="cloud-upload-outline" size={28} color={COLORS.primaryGreen} />
              </View>
              <Text style={styles.uploadTextBold}>Upload Banner Image</Text>
              <Text style={styles.uploadSubText}>Recommended size: 1080 x 540 px (PNG, JPG)</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Campaign / Banner Title */}
        <Text style={styles.inputLabel}>Banner Title / Campaign Name</Text>
        <TextInput
          style={styles.textInput}
          placeholder="e.g. Festive Super Saver Week"
          placeholderTextColor={COLORS.textLight}
          value={title}
          onChangeText={setTitle}
          maxLength={255}
        />

        {/* Active Status Switch */}
        <View style={styles.switchRow}>
          <View>
            <Text style={styles.switchTitle}>Enable Banner</Text>
            <Text style={styles.switchSubText}>Visible to customers while on</Text>
          </View>
          <Switch
            value={isActive}
            onValueChange={setIsActive}
            trackColor={{ false: '#E0E0E0', true: '#B7EB8F' }}
            thumbColor={isActive ? COLORS.primaryGreen : '#9E9E9E'}
          />
        </View>
      </ScrollView>

      {/* Sticky Bottom Actions */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={[styles.publishButton, saving && styles.publishButtonDim]}
          activeOpacity={0.85}
          onPress={save}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.publishButtonText}>
              {banner?.id ? 'Save Changes' : 'Save & Publish Banner'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },

  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 8,
    marginTop: 12,
  },
  textInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: COLORS.inputBg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: COLORS.textDark,
  },

  // Upload Area
  uploadCard: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    borderRadius: 12,
    backgroundColor: COLORS.cardBg,
    minHeight: 140,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  uploadPlaceholder: {
    alignItems: 'center',
    padding: 16,
  },
  uploadIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.lightGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  uploadTextBold: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 4,
  },
  uploadSubText: {
    fontSize: 11,
    color: COLORS.textLight,
  },
  previewContainer: {
    width: '100%',
    height: 140,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  removeImageBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Switch
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginTop: 20,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  switchSubText: {
    fontSize: 11,
    color: COLORS.textLight,
    marginTop: 2,
  },

  // Footer
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#F0F0F0',
    backgroundColor: COLORS.background,
  },
  publishButton: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishButtonDim: {
    opacity: 0.6,
  },
  publishButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
