import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Alert,
  Platform,
  PermissionsAndroid,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Dropdown } from 'react-native-element-dropdown';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import RentalPricingFields from '../../components/RentalPricingFields';
import ProductStructureFields, { useProductStructure } from '../../components/ProductStructureFields';
import { emptyPlan, planFromServer, plansPayload } from '../../furnitureOptions';
import { showToast } from '../../toast';
import * as packagesApi from '../../../../api/endpoints/packages';
import { PKG_COLORS as COLORS, fmtMoney, scopeFromParams } from './packageUi';
import ProductPickerModal from './ProductPickerModal';

const MAX_QTY = 20; // server: utils/packages MAX_QTY
const PICK_OPTIONS = { mediaType: 'photo', includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.8 };

// Furniture rental packages (2026-12-23) -- Create / Edit Package, for the store admin (Manage
// Products) and the seller (Add / Manage Products). A package is made ONLY from existing products:
// "Add Products" lists the seller's own products and the package keeps their ids -- nothing is
// copied or created, and the products themselves are never changed. Rental Price + Duration are
// the package's rent grid (the same Rental Pricing grid as a product). Every rule is checked
// again on the server (packagesCtrl.savePackage).
export default function PackageFormScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const scope = useMemo(() => scopeFromParams(route.params), [route.params]);
  const packageId = route.params?.packageId || null;
  const isSeller = !!scope.seller;

  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [vendorId, setVendorId] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  // Master data (2026-12-25), same hierarchy as products: Department > Category > Subcategory,
  // then Package Name > Brand > Manufacturer. Optional on the server so older packages still save.
  const structure = useProductStructure(undefined);
  const [brand, setBrand] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [tried, setTried] = useState(false);
  const [image, setImage] = useState(null); // shown + sent: data URI (new) or the saved URL
  const [imageChanged, setImageChanged] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [salePrice, setSalePrice] = useState('');
  const [planRows, setPlanRows] = useState([emptyPlan()]);
  // Package Purchase Options (2026-12-11): Buy (package_price) and / or Rent (rental_plans).
  // A new package starts as Rent, as before; an edited one shows what it already has.
  const [buyOn, setBuyOn] = useState(false);
  const [rentOn, setRentOn] = useState(true);
  // [{ product_id, variant_id, quantity, allow_replace, product_name, variant_name, image_url }]
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState(null); // the seller's existing products (picker)
  const [pickerOpen, setPickerOpen] = useState(false);
  // "+ New Product" (2026-12-11): the product ids known when the Add Product screen was opened.
  // Back here, the list is reloaded and whatever is new comes pre-ticked in Add Products.
  const newProductFrom = useRef(null);
  const [productsReload, setProductsReload] = useState(0);
  const [prePicked, setPrePicked] = useState([]);

  const rentEnabled = isSeller
    ? !!context?.rent_enabled
    : !!(context?.sellers || []).find((s) => s.vendor_id === vendorId)?.rent_enabled;

  // Context + (edit) the package itself.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const ctx = (await packagesApi.manageContext(scope)).data;
        if (!live) return;
        setContext(ctx);
        if (!ctx?.is_furniture) return;
        if (packageId) {
          const p = (await packagesApi.manageGet(scope, packageId)).data;
          if (!live) return;
          setVendorId(p.vendor_id);
          setName(p.name || '');
          setDescription(p.description || '');
          setBrand(p.brand || '');
          setManufacturer(p.manufacturer || '');
          structure.seed(p);
          setImage(p.image_url || null);
          setIsActive(!!p.is_active);
          setSalePrice(p.package_price ? String(p.package_price) : '');
          setPlanRows(p.rental_plans?.length ? p.rental_plans.map(planFromServer) : [emptyPlan()]);
          setBuyOn(!!p.package_price);
          setRentOn(!!p.rental_plans?.length);
          setItems(
            (p.lines?.length ? p.lines : p.items || []).map((l) => ({
              product_id: l.product_id,
              variant_id: l.variant_id || null,
              quantity: l.quantity || 1,
              allow_replace: !!l.allow_replace,
              product_name: l.product_name || null,
              variant_name: l.variant_name || null,
              image_url: l.image_url || null,
            })),
          );
        } else if (isSeller) {
          setVendorId(ctx.vendor_id);
        } else if (ctx.sellers?.length === 1) {
          setVendorId(ctx.sellers[0].vendor_id);
        }
      } catch (e) {
        showToast(e.message);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
    // structure.seed is a fresh closure every render and only runs once, as the package lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, packageId, isSeller]);

  // The chosen seller's existing products, for "Add Products" and each item's option list.
  useEffect(() => {
    if (!vendorId) return setProducts(null);
    let live = true;
    setProducts(null);
    packagesApi
      .manageProducts(scope, { vendorId: isSeller ? undefined : vendorId })
      .then((r) => {
        if (!live) return;
        const list = r.data || [];
        setProducts(list);
        // Back from "+ New Product": reopen Add Products with the new product(s) ticked.
        if (newProductFrom.current) {
          const known = newProductFrom.current;
          newProductFrom.current = null;
          setPrePicked(list.filter((p) => !known.has(p.id) && p.is_available && p.approved !== false).map((p) => p.id));
          setPickerOpen(true);
        }
      })
      .catch((e) => {
        if (live) setProducts([]);
        newProductFrom.current = null;
        showToast(e.message);
      });
    return () => {
      live = false;
    };
  }, [scope, vendorId, isSeller, productsReload]);

  // Returning from the Add Product screen re-reads the seller's products (only then).
  useFocusEffect(
    useCallback(() => {
      if (newProductFrom.current) setProductsReload((n) => n + 1);
    }, []),
  );

  // Opens the EXISTING Add Product screen for this seller; this form keeps everything typed.
  const openNewProduct = () => {
    newProductFrom.current = new Set((products || []).map((p) => p.id));
    setPickerOpen(false);
    setPrePicked([]);
    if (isSeller) navigation.navigate('VendorProductForm');
    else navigation.navigate('ProductFormAdmin', { orgId: scope.orgId, vendorId });
  };

  const productById = useMemo(() => {
    const m = new Map();
    (products || []).forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const changeSeller = (id) => {
    if (id === vendorId) return;
    // Items belong to one seller: a different seller starts the list again.
    setItems([]);
    setVendorId(id);
  };

  // ---- photo ----
  const addAsset = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not get the photo');
    const asset = r?.assets?.[0];
    if (asset?.base64) {
      setImage(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
      setImageChanged(true);
    }
  };
  const takePhoto = async () => {
    if (Platform.OS === 'android') {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed to take a photo');
    }
    addAsset(await launchCamera({ ...PICK_OPTIONS, saveToPhotos: false }));
  };
  const askForImage = () =>
    Alert.alert('Package Image', undefined, [
      { text: 'Take Photo', onPress: takePhoto },
      { text: 'Choose from Gallery', onPress: async () => addAsset(await launchImageLibrary(PICK_OPTIONS)) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  // ---- items ----
  // Picked products (ids) -> package items at their default option, qty 1. A product already in
  // the package isn't added twice (change its quantity instead).
  const addPicked = (ids) => {
    setPickerOpen(false);
    const have = new Set(items.filter((i) => !i.variant_id).map((i) => i.product_id));
    const add = ids
      .filter((id) => !have.has(id))
      .map((id) => {
        const p = productById.get(id);
        return {
          product_id: id,
          variant_id: null,
          quantity: 1,
          allow_replace: !!p?.rentable, // replacement needs the item's own rent price
          product_name: p?.name || null,
          variant_name: p?.options?.[0]?.name || null,
          image_url: p?.image_url || null,
        };
      });
    if (add.length) setItems((prev) => [...prev, ...add]);
  };
  const updateItem = (i, patch) => setItems((prev) => prev.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const removeItem = (i) => setItems((prev) => prev.filter((_, j) => j !== i));

  const individualTotal = useMemo(
    () =>
      items.reduce((sum, it) => {
        const p = productById.get(it.product_id);
        const opt = p?.options?.find((o) => (o.variant_id || null) === (it.variant_id || null));
        return sum + (Number(opt?.price) || 0) * it.quantity;
      }, 0),
    [items, productById],
  );

  // ---- save ----
  const save = async () => {
    if (saving) return;
    if (!vendorId) return showToast('Choose the seller');
    if (products === null) return showToast('Loading products, please wait…');
    // Department > Category > Subcategory: required for a new package; an older package that has
    // none yet can still be edited without filling them in.
    if (!packageId || structure.categoryId || structure.departmentId) {
      const structureError = structure.validationMessage();
      if (structureError) { setTried(true); return showToast(structureError); }
    }
    if (!name.trim()) return showToast('Enter a package name');
    if (!image) return showToast('Add a package photo');
    if (!items.length) return showToast('Add at least one product to the package');
    const rentChosen = rentEnabled && rentOn;
    if (!buyOn && !rentChosen) return showToast('Please select at least one purchase option.');
    if (buyOn && !(Number(salePrice) > 0)) return showToast('Buy Price is required.');
    const plans = rentChosen ? plansPayload(planRows) : { plans: [] };
    if (plans.error) return showToast(plans.error);
    if (rentChosen && !plans.plans.length) return showToast('Add the rental price and duration');
    const body = {
      ...(isSeller || packageId ? {} : { vendor_id: vendorId }),
      name: name.trim(),
      description: description.trim(),
      department_id: structure.departmentId || null,
      category_id: structure.categoryId || null,
      subcategory_id: structure.categoryId ? structure.subcategoryId || null : null,
      brand: brand.trim(),
      manufacturer: manufacturer.trim(),
      package_price: buyOn ? Number(salePrice) : null,
      is_active: isActive ? 1 : 0,
      items: items.map((it) => ({
        product_id: it.product_id,
        variant_id: it.variant_id || null,
        quantity: it.quantity,
        // Only where the switch is live: rent on, a rent price, and the product itself on rent.
        allow_replace: it.allow_replace && plans.plans.length && productById.get(it.product_id)?.rentable ? 1 : 0,
      })),
      rental_plans: plans.plans,
      ...(packageId && !imageChanged ? {} : { image }),
    };
    setSaving(true);
    try {
      if (packageId) await packagesApi.manageUpdate(scope, packageId, body);
      else await packagesApi.manageCreate(scope, body);
      showToast(packageId ? 'Package updated' : 'Package created');
      // Opened straight from Add / Manage Products: land on the package list afterwards.
      if (route.params?.thenList) navigation.replace('PackagesManage', route.params);
      else navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const sellerOptions = (context?.sellers || []).map((s) => ({ label: s.business_name || 'Unnamed seller', value: s.vendor_id }));

  const renderItem = (it, i) => {
    const p = productById.get(it.product_id);
    const options = p?.options || [];
    const opt = options.find((o) => (o.variant_id || null) === (it.variant_id || null));
    const canReplace = !!p?.rentable && rentEnabled && rentOn;
    return (
      <View key={`${it.product_id}-${it.variant_id || 0}-${i}`} style={styles.itemCard}>
        <View style={styles.itemTop}>
          {it.image_url || p?.image_url ? (
            <Image source={{ uri: opt?.image_url || it.image_url || p?.image_url }} style={styles.itemImage} />
          ) : (
            <View style={[styles.itemImage, styles.imageFallback]}>
              <MaterialCommunityIcons name="image-off-outline" size={18} color="#B0B0B0" />
            </View>
          )}
          <View style={styles.itemInfo}>
            <Text style={styles.itemName} numberOfLines={2}>{p?.name || it.product_name}</Text>
            {opt ? <Text style={styles.itemMeta}>{fmtMoney(opt.price)} each</Text> : null}
            {p && !p.is_available ? <Text style={styles.warn}>Inactive product</Text> : null}
          </View>
          <TouchableOpacity onPress={() => removeItem(i)} hitSlop={8}>
            <Icon name="close-circle" size={20} color="#B0B0B0" />
          </TouchableOpacity>
        </View>

        {options.length > 1 ? (
          <Dropdown
            style={styles.optionDropdown}
            selectedTextStyle={styles.optionText}
            placeholderStyle={styles.optionText}
            itemTextStyle={styles.optionItemText}
            data={options.map((o) => ({
              label: `${o.name}${o.color ? ` (${o.color})` : ''} · ${fmtMoney(o.price)}`,
              value: o.variant_id || 0,
            }))}
            labelField="label"
            valueField="value"
            value={it.variant_id || 0}
            onChange={(o) => updateItem(i, { variant_id: o.value || null })}
          />
        ) : null}

        <View style={styles.itemBottom}>
          <View style={styles.stepper}>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => it.quantity > 1 && updateItem(i, { quantity: it.quantity - 1 })}
            >
              <Icon name="remove" size={16} color={COLORS.primaryGreen} />
            </TouchableOpacity>
            <Text style={styles.qty}>{it.quantity}</Text>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => it.quantity < MAX_QTY && updateItem(i, { quantity: it.quantity + 1 })}
            >
              <Icon name="add" size={16} color={COLORS.primaryGreen} />
            </TouchableOpacity>
          </View>
          <View style={styles.replaceRow}>
            <Text style={[styles.replaceText, !canReplace && styles.disabledText]}>Customer can replace</Text>
            <Switch
              value={canReplace && !!it.allow_replace}
              disabled={!canReplace}
              onValueChange={(v) => updateItem(i, { allow_replace: v })}
              trackColor={{ false: '#E0E0E0', true: '#B7EB8F' }}
              thumbColor={canReplace && it.allow_replace ? COLORS.primaryGreen : '#9E9E9E'}
              style={styles.switch}
            />
          </View>
        </View>
        {p && !p.rentable ? <Text style={styles.hint}>Not on rent, so customers can't replace it.</Text> : null}
      </View>
    );
  };

  const header = (
    <View style={styles.header}>
      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} hitSlop={8}>
        <Icon name="arrow-back" size={20} color={COLORS.textDark} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{packageId ? 'Edit Package' : 'Create Package'}</Text>
    </View>
  );

  if (loading || (context && !context.is_furniture)) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {header}
        {loading ? (
          <ActivityIndicator color={COLORS.primaryGreen} style={styles.loader} />
        ) : (
          <Text style={styles.notAvailable}>Packages are available only for Furniture stores.</Text>
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      {header}
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!isSeller && !packageId && sellerOptions.length > 1 ? (
            <>
              <Text style={styles.label}>Seller *</Text>
              <Dropdown
                style={styles.input}
                placeholderStyle={styles.placeholder}
                selectedTextStyle={styles.inputText}
                itemTextStyle={styles.optionItemText}
                data={sellerOptions}
                labelField="label"
                valueField="value"
                value={vendorId}
                placeholder="Choose the Furniture seller"
                onChange={(s) => changeSeller(s.value)}
              />
            </>
          ) : null}

          {/* Master data order: Department > Category > Subcategory > Package Name > Brand > Manufacturer */}
          <ProductStructureFields
            part="hierarchy"
            structure={structure}
            showErrors={tried}
            theme={{
              accent: COLORS.primaryGreen,
              inputStyle: styles.input,
              dropdownStyle: styles.input,
              labelStyle: styles.label,
              fieldStyle: styles.structField,
            }}
          />

          <Text style={styles.label}>Package Name *</Text>
          <TextInput
            style={[styles.input, styles.inputText]}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Living Room Rental Package"
            placeholderTextColor="#9A9A9A"
            maxLength={150}
          />

          <Text style={styles.label}>Brand</Text>
          <TextInput
            style={[styles.input, styles.inputText]}
            value={brand}
            onChangeText={setBrand}
            placeholder="e.g. Godrej, Nilkamal"
            placeholderTextColor="#9A9A9A"
            maxLength={100}
          />

          <Text style={styles.label}>Manufacturer</Text>
          <TextInput
            style={[styles.input, styles.inputText]}
            value={manufacturer}
            onChangeText={setManufacturer}
            placeholder="e.g. Godrej & Boyce Mfg. Co. Ltd."
            placeholderTextColor="#9A9A9A"
            maxLength={150}
          />

          <Text style={styles.label}>Package Description</Text>
          <TextInput
            style={[styles.input, styles.inputText, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="What's included and who it's for"
            placeholderTextColor="#9A9A9A"
            multiline
            maxLength={1000}
          />

          <Text style={styles.label}>Package Image *</Text>
          <TouchableOpacity style={styles.photoBox} activeOpacity={0.8} onPress={askForImage}>
            {image ? (
              <Image source={{ uri: image }} style={styles.photo} />
            ) : (
              <View style={styles.photoEmpty}>
                <Icon name="camera-outline" size={26} color={COLORS.primaryGreen} />
                <Text style={styles.photoText}>Add photo</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Add Products: existing products only */}
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Products ({items.length})</Text>
            <TouchableOpacity
              style={[styles.addBtn, !vendorId && styles.addBtnDisabled]}
              activeOpacity={0.85}
              disabled={!vendorId}
              onPress={() => setPickerOpen(true)}
            >
              <Icon name="add" size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Products</Text>
            </TouchableOpacity>
          </View>
          {!vendorId ? <Text style={styles.hint}>Choose the seller first.</Text> : null}
          {vendorId && !items.length ? (
            <Text style={styles.hint}>Choose from the store's existing products, e.g. Sofa, Coffee Table, TV Unit.</Text>
          ) : null}
          {items.map(renderItem)}
          {items.length ? (
            <Text style={styles.totalText}>Individual total (sale prices): {fmtMoney(individualTotal)}</Text>
          ) : null}

          {/* Package Purchase Options: Buy and / or Rent */}
          <Text style={styles.sectionTitle}>Package Purchase Options</Text>
          <View style={styles.optionRow}>
            <TouchableOpacity style={styles.optionBox} activeOpacity={0.8} onPress={() => setBuyOn((v) => !v)}>
              <Icon name={buyOn ? 'checkbox' : 'square-outline'} size={22} color={buyOn ? COLORS.primaryGreen : '#9A9A9A'} />
              <Text style={styles.purchaseText}>Buy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.optionBox, !rentEnabled && styles.optionOff]}
              activeOpacity={0.8}
              disabled={!rentEnabled}
              onPress={() => setRentOn((v) => !v)}
            >
              <Icon
                name={rentEnabled && rentOn ? 'checkbox' : 'square-outline'}
                size={22}
                color={rentEnabled && rentOn ? COLORS.primaryGreen : '#9A9A9A'}
              />
              <Text style={styles.purchaseText}>Rent</Text>
            </TouchableOpacity>
          </View>
          {!rentEnabled ? (
            <Text style={styles.hint}>Rent is not switched on for this store type, so this package can only be sold.</Text>
          ) : null}

          {buyOn ? (
            <>
              <Text style={styles.label}>Buy Price</Text>
              <View style={[styles.input, styles.moneyBox]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={[styles.inputText, styles.flex]}
                  value={salePrice}
                  onChangeText={(t) => setSalePrice(t.replace(/[^0-9.]/g, ''))}
                  placeholder="Price to buy the whole package"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
            </>
          ) : null}

          {/* Rental Price + Rental Duration */}
          {rentEnabled && rentOn ? (
            <View style={styles.rentalGap}>
              <RentalPricingFields
                rows={planRows}
                onChange={setPlanRows}
                accent={COLORS.primaryGreen}
                hint="Rental price for the whole package: add a row per duration (months) with its monthly rent and refundable security deposit. Customers pick a duration and pay the first month's rent + the deposit on delivery."
              />
            </View>
          ) : null}

          <View style={styles.statusRow}>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Status</Text>
              <Text style={styles.hint}>{isActive ? 'Active: customers can see and rent it' : 'Inactive: hidden from customers'}</Text>
            </View>
            <Switch
              value={isActive}
              onValueChange={setIsActive}
              trackColor={{ false: '#E0E0E0', true: '#B7EB8F' }}
              thumbColor={isActive ? COLORS.primaryGreen : '#9E9E9E'}
            />
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={[styles.saveBtn, saving && styles.addBtnDisabled]} onPress={save} disabled={saving}>
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveText}>{packageId ? 'Save Package' : 'Create Package'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {pickerOpen ? (
        <ProductPickerModal
          products={products}
          alreadyIn={items.map((i) => i.product_id)}
          initialPicked={prePicked}
          onClose={() => {
            setPickerOpen(false);
            setPrePicked([]);
          }}
          onDone={(ids) => {
            setPrePicked([]);
            addPicked(ids);
          }}
          onNewProduct={openNewProduct}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  loader: { marginTop: 40 },
  notAvailable: { textAlign: 'center', marginTop: 40, color: COLORS.textLight, fontSize: 13 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E4E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.textDark, marginTop: 14, marginBottom: 6 },
  structField: { marginBottom: 0 }, // the label above carries the spacing, as the other fields here
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  inputText: { fontSize: 14, color: COLORS.textDark },
  placeholder: { fontSize: 14, color: '#9A9A9A' },
  textArea: { minHeight: 80, textAlignVertical: 'top', paddingTop: 10 },
  moneyBox: { flexDirection: 'row', alignItems: 'center' },
  prefix: { fontSize: 14, color: COLORS.textLight, marginRight: 4 },
  photoBox: {
    height: 150,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primaryGreen,
    backgroundColor: COLORS.badgeGreenBg,
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  photoEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoText: { marginTop: 4, color: COLORS.primaryGreen, fontWeight: '600', fontSize: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
  rentalGap: { marginTop: 24 }, // space between Package Purchase Options and Rental Pricing
  optionRow: { flexDirection: 'row', gap: 12, marginTop: 10 },
  optionBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionOff: { opacity: 0.5 },
  purchaseText: { fontSize: 14, fontWeight: '600', color: COLORS.textDark },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  addBtnDisabled: { opacity: 0.5 },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11, color: COLORS.textLight, marginTop: 4 },
  warn: { fontSize: 11, color: COLORS.badgeRedText, marginTop: 2 },
  itemCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    marginBottom: 10,
  },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start' },
  itemImage: { width: 52, height: 52, borderRadius: 8, backgroundColor: COLORS.chipBg },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1, marginLeft: 10 },
  itemName: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  itemMeta: { fontSize: 12, color: COLORS.textLight, marginTop: 2 },
  optionDropdown: {
    marginTop: 8,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
  },
  optionText: { fontSize: 12, color: COLORS.textDark },
  optionItemText: { fontSize: 13, color: COLORS.textDark },
  itemBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderRadius: 8 },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 5 },
  qty: { minWidth: 22, textAlign: 'center', fontWeight: '700', color: COLORS.textDark },
  replaceRow: { flexDirection: 'row', alignItems: 'center' },
  replaceText: { fontSize: 12, color: COLORS.textDark, marginRight: 4 },
  disabledText: { color: '#B0B0B0' },
  switch: { transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }] },
  totalText: { fontSize: 12, color: COLORS.textLight, marginBottom: 4 },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20 },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: '#FFFFFF' },
  saveBtn: { backgroundColor: COLORS.primaryGreen, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
