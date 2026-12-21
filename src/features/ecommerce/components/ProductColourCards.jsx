import React from 'react';
import { View, Text, Image, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

// Colour cards (2026-11-13) -- the app's copy of the dashboard's clothing product form ("Colours"
// section): one card per colour with its own Colour Name, Product Images and Pricing & Quantity
// Options. Shown by VendorProductFormScreen when the picked department's vertical has the
// `colors` Catalog Details field (Fashion, Footwear -- decided by the server's attribute defs,
// never by department names). Each card is saved as its own product, linked by style_group_id,
// exactly as the dashboard saves it:
//   colour name -> attributes.colors
//   images      -> that product's images
//   options[0]  -> the DEFAULT row: the product's own weight_label / price / mrp / stock_qty
//   options[1+] -> its variants (extra sizes)
//
// colour: { id: product id when already saved | null, name, images: [uri], options: [{ name, price, mrp, stock_qty }] }

export const COLOUR_ATTR_KEY = 'colors';
export const MAX_COLOUR_IMAGES = 8;
export const MAX_EXTRA_OPTIONS = 10; // same cap the server puts on variants

const emptyOption = () => ({ name: '', price: '', mrp: '', stock_qty: '0' });
export const emptyColour = () => ({ id: null, name: '', images: [], options: [emptyOption()] });

const str = (v) => (v === null || v === undefined ? '' : String(v));

// A saved product (vendor detail record) -> its card.
export function colourFromProduct(p) {
  const colour = p.attributes?.[COLOUR_ATTR_KEY];
  return {
    id: p.id,
    name: Array.isArray(colour) ? str(colour[0]) : str(colour),
    images: (p.images || []).map((im) => im.image_url),
    options: [
      { name: str(p.weight_label), price: str(p.price), mrp: str(p.mrp), stock_qty: str(p.stock_qty ?? 0) },
      ...(p.variants || []).map((v) => ({
        name: str(v.name),
        price: str(v.price),
        mrp: str(v.mrp),
        stock_qty: str(v.stock_qty ?? 0),
      })),
    ],
  };
}

// First problem in the cards, or null. Mirrors the server's own product/variant rules.
export function colourCardsError(colours) {
  if (!colours.length) return 'Add at least one colour';
  const seen = new Set();
  for (const [ci, c] of colours.entries()) {
    const label = c.name.trim() || `Colour ${ci + 1}`;
    if (!c.name.trim()) return `Enter the colour name for Colour ${ci + 1}`;
    const key = c.name.trim().toLowerCase();
    if (seen.has(key)) return `${label} is added twice`;
    seen.add(key);
    if (!c.images.length) return `Add at least one image for ${label}`;
    if (c.options.length - 1 > MAX_EXTRA_OPTIONS) return `${label}: up to ${MAX_EXTRA_OPTIONS + 1} sizes`;
    const sizes = new Set();
    for (const [oi, o] of c.options.entries()) {
      const row = `size ${oi + 1}`;
      const sizeKey = o.name.trim().toLowerCase();
      if (sizeKey) {
        if (sizes.has(sizeKey)) return `${label}: size ${o.name.trim()} is added twice`;
        sizes.add(sizeKey);
      }
      const price = Number(o.price);
      // The default row's size may be blank only when it is the colour's only option -- with
      // extra sizes it is a size of its own (and the one Try & Buy offers by that name).
      if ((oi > 0 || c.options.length > 1) && !o.name.trim()) return `${label}: enter the size for ${row}`;
      if (!o.price.trim() || !Number.isFinite(price) || price <= 0) return `${label}: enter a valid price for ${row}`;
      if (o.mrp.trim() && (!Number.isFinite(Number(o.mrp)) || Number(o.mrp) < price)) {
        return `${label}: MRP must be at least the price for ${row}`;
      }
      const stock = o.stock_qty.trim() ? Number(o.stock_qty) : 0;
      if (!Number.isInteger(stock) || stock < 0) return `${label}: stock must be 0 or more for ${row}`;
    }
  }
  return null;
}

// The per-colour part of a create/update body.
export function colourPayload(c) {
  const [def, ...extra] = c.options;
  const price = Number(def.price);
  return {
    weight_label: def.name.trim(),
    price,
    mrp: def.mrp.trim() ? Number(def.mrp) : price,
    stock_qty: def.stock_qty.trim() ? Number(def.stock_qty) : 0,
    images: c.images.map((uri) => ({ image_url: uri })),
    // Try & Buy covers every size of the product or none (dashboard rule, 2026-11-21); the server
    // grants it only when the product's own Try & Buy field is on.
    variants: extra.map((o) => ({
      name: o.name.trim(),
      price: Number(o.price),
      mrp: o.mrp.trim() ? Number(o.mrp) : null,
      stock_qty: o.stock_qty.trim() ? Number(o.stock_qty) : 0,
      try_at_home_enabled: true,
    })),
  };
}

function Field({ label, required, style, ...input }) {
  return (
    <View style={[styles.field, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.star}> *</Text> : null}
        </Text>
      ) : null}
      <TextInput style={styles.input} placeholderTextColor="#77736D" {...input} />
    </View>
  );
}

// onAddImage(index): the screen opens its camera/gallery picker and appends to that card.
// onRemoveColour(index): the screen confirms removing an already-saved colour.
export default function ProductColourCards({ colours, onChange, onAddImage, onRemoveColour, accent = '#4E7D5B' }) {
  const patch = (ci, p) => onChange(colours.map((c, i) => (i === ci ? { ...c, ...p } : c)));
  const patchOption = (ci, oi, p) =>
    patch(ci, { options: colours[ci].options.map((o, i) => (i === oi ? { ...o, ...p } : o)) });
  const digits = (t) => t.replace(/[^0-9]/g, '');
  const decimal = (t) => t.replace(/[^0-9.]/g, '');

  return (
    <View>
      <Text style={styles.sectionLabel}>Colours</Text>
      {colours.map((c, ci) => (
        <View key={c.id ?? `new-${ci}`} style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Colour {ci + 1}</Text>
            {colours.length > 1 ? (
              <TouchableOpacity style={styles.removeColour} onPress={() => onRemoveColour(ci)} activeOpacity={0.8}>
                <Icon name="trash" size={12} color="#FFFFFF" />
                <Text style={styles.removeColourText}>Remove Colour</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <Field
            label="Colour Name"
            required
            value={c.name}
            onChangeText={(t) => patch(ci, { name: t })}
            placeholder="E.g. Navy Blue"
            maxLength={60}
          />

          <Text style={styles.label}>
            Product Images<Text style={styles.star}> *</Text>
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesRow}>
            {c.images.map((uri, ii) => (
              <View key={uri.slice(-40) + ii} style={styles.imageTile}>
                <Image source={{ uri }} style={styles.imageThumb} />
                <TouchableOpacity
                  style={styles.imageRemove}
                  onPress={() => patch(ci, { images: c.images.filter((_, k) => k !== ii) })}
                  hitSlop={6}
                >
                  <Icon name="close" size={12} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ))}
            {c.images.length < MAX_COLOUR_IMAGES ? (
              <TouchableOpacity style={styles.imageAdd} activeOpacity={0.8} onPress={() => onAddImage(ci)}>
                <Icon name="camera-outline" size={22} color={accent} />
                <Text style={[styles.imageAddText, { color: accent }]}>Add</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          <View style={styles.optionsHeader}>
            <Text style={[styles.label, styles.noMargin]}>
              {c.name.trim() ? `${c.name.trim()} — Sizes & Prices` : 'Sizes & Prices'}
              <Text style={styles.star}> *</Text>
            </Text>
          </View>
          <Text style={styles.hint}>
            Add one row per size this colour comes in, each with its own price and stock — e.g. S ₹499, M ₹549,
            L ₹599. The first size is the price customers see first.
          </Text>

          {c.options.map((o, oi) => (
            <View key={oi} style={styles.optionBox}>
              <View style={styles.optionHeader}>
                <Text style={styles.optionTag}>
                  {c.options.length > 1 ? `SIZE ${oi + 1}${oi === 0 ? ' (DEFAULT)' : ''}` : 'SIZE & PRICE'}
                </Text>
                {oi > 0 ? (
                  <TouchableOpacity
                    onPress={() => patch(ci, { options: c.options.filter((_, k) => k !== oi) })}
                    hitSlop={8}
                  >
                    <Icon name="trash-outline" size={16} color="#B3402F" />
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={styles.row}>
                <Field
                  style={styles.col}
                  label="Size"
                  required={c.options.length > 1}
                  value={o.name}
                  onChangeText={(t) => patchOption(ci, oi, { name: t })}
                  placeholder="E.g. M / UK 9"
                  maxLength={40}
                />
                <Field
                  style={styles.col}
                  label="Price (₹)"
                  required
                  value={o.price}
                  onChangeText={(t) => patchOption(ci, oi, { price: decimal(t) })}
                  placeholder="Price"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={styles.row}>
                <Field
                  style={styles.col}
                  label="MRP"
                  value={o.mrp}
                  onChangeText={(t) => patchOption(ci, oi, { mrp: decimal(t) })}
                  placeholder={o.price || 'MRP'}
                  keyboardType="decimal-pad"
                />
                <Field
                  style={styles.col}
                  label="Stock"
                  value={o.stock_qty}
                  onChangeText={(t) => patchOption(ci, oi, { stock_qty: digits(t) })}
                  placeholder="0"
                  keyboardType="number-pad"
                />
              </View>
            </View>
          ))}

          {c.options.length - 1 < MAX_EXTRA_OPTIONS ? (
            <TouchableOpacity
              style={[styles.addSize, { borderColor: accent }]}
              onPress={() => patch(ci, { options: [...c.options, emptyOption()] })}
              activeOpacity={0.8}
            >
              <Icon name="add" size={16} color={accent} />
              <Text style={[styles.addLink, { color: accent }]}>
                Add Size{c.name.trim() ? ` for ${c.name.trim()}` : ''}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ))}

      <TouchableOpacity onPress={() => onChange([...colours, emptyColour()])} hitSlop={8} style={styles.addColour}>
        <Text style={[styles.addLink, { color: accent }]}>+ Add Colour</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#262522', marginBottom: 8, marginTop: 4 },
  card: { borderWidth: 1, borderColor: '#EAE3D8', borderRadius: 10, padding: 12, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: '#262522' },
  removeColour: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#B3402F',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  removeColourText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },

  field: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: '#262522', marginBottom: 6 },
  noMargin: { marginBottom: 0 },
  star: { color: '#B3402F' },
  input: {
    borderWidth: 1,
    borderColor: '#A8A39B',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#262522',
    backgroundColor: '#FFFFFF',
  },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, minWidth: 0 },

  imagesRow: { marginBottom: 14 },
  imageTile: { width: 64, height: 64, borderRadius: 8, marginRight: 10 },
  imageThumb: { width: 64, height: 64, borderRadius: 8, backgroundColor: '#EAF1EA' },
  imageRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#B3402F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageAdd: {
    width: 64,
    height: 64,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  imageAddText: { fontSize: 10, fontWeight: '600' },

  optionsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addLink: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11, color: '#77736D', marginTop: 4, marginBottom: 8 },
  optionBox: {
    borderWidth: 1,
    borderColor: '#EAE3D8',
    backgroundColor: '#F7F4EF',
    borderRadius: 8,
    padding: 10,
    paddingBottom: 0,
    marginBottom: 8,
  },
  optionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  optionTag: { fontSize: 10, fontWeight: '800', color: '#77736D', letterSpacing: 0.5 },
  addColour: { alignSelf: 'flex-start', paddingVertical: 4, marginBottom: 12 },
  addSize: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 10,
    marginBottom: 4,
  },
});
