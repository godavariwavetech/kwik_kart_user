import React from 'react';
import { View, Text, TextInput, Image, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { emptyOption, MAX_OPTIONS, MAX_COLOR, MAX_DIMENSIONS } from '../furnitureOptions';

// Furniture "Pricing & Options" (2026-12-19) -- the Super Admin dashboard's option rows:
//   Colour | Photo | Size | Dimensions | Price | MRP | Stock
// Row 1 (Default) is the product itself (its photo = the first product image, managed by the form's
// Product Images); rows 2+ are the variants. See ../furnitureOptions.js for the payload rules.
//
// row1: { color, dimensions, name, price, mrp, stock_qty }   onRow1(patch)
// row1Photo: uri | null                                       onRow1Photo()  -> add a product image
// options: rows 2+                                            onChange(options)
// onPickPhoto(index, setUri)                                  -> the form's camera/gallery picker
export default function FurnitureOptionRows({
  row1,
  onRow1,
  row1Photo,
  onRow1Photo,
  options,
  onChange,
  onPickPhoto,
  accent = '#327C15',
  showErrors,
}) {
  const update = (i, patch) => onChange(options.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const remove = (i) => onChange(options.filter((_, j) => j !== i));
  const add = () => {
    if (options.length >= MAX_OPTIONS) return;
    onChange([...options, emptyOption()]);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Pricing & Options</Text>
        {options.length < MAX_OPTIONS ? (
          <TouchableOpacity onPress={add} activeOpacity={0.7}>
            <Text style={[styles.addText, { color: accent }]}>+ Add Option</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <Text style={styles.hint}>
        Each option is a complete item with its own colour, photo, size and dimensions, e.g. Walnut, 3 Seater,
        198 x 84 x 86 cm.
      </Text>

      <OptionCard
        title="Option 1 · Default"
        row={row1}
        photo={row1Photo}
        onPhoto={onRow1Photo}
        photoHint={row1Photo ? 'Product photo' : 'Add photo'}
        onPatch={onRow1}
        accent={accent}
        requirePrice
        showErrors={showErrors}
      />

      {options.map((o, i) => (
        <OptionCard
          key={o.id ?? `new-${i}`}
          title={`Option ${i + 2}`}
          row={o}
          photo={o.image}
          onPhoto={() => onPickPhoto(i, (uri) => update(i, { image: uri }))}
          onClearPhoto={o.image ? () => update(i, { image: null }) : null}
          photoHint={o.image ? 'Change' : 'Add photo'}
          onPatch={(patch) => update(i, patch)}
          onRemove={() => remove(i)}
          accent={accent}
        />
      ))}
    </View>
  );
}

function OptionCard({ title, row, photo, onPhoto, onClearPhoto, photoHint, onPatch, onRemove, accent, requirePrice, showErrors }) {
  const priceBad = requirePrice && showErrors && !(Number(row.price) > 0);
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>{title}</Text>
        {onRemove ? (
          <TouchableOpacity onPress={onRemove} hitSlop={8}>
            <Icon name="trash-outline" size={18} color="#DC2626" />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.topRow}>
        <View>
          <TouchableOpacity style={styles.photo} activeOpacity={0.8} onPress={onPhoto}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.photoImg} />
            ) : (
              <Icon name="camera-outline" size={22} color={accent} />
            )}
          </TouchableOpacity>
          {onClearPhoto ? (
            <TouchableOpacity style={styles.photoRemove} onPress={onClearPhoto} hitSlop={6}>
              <Icon name="close" size={12} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
          <Text style={[styles.photoHint, { color: accent }]}>{photoHint}</Text>
        </View>
        <View style={styles.topFields}>
          <Field label="Colour" value={row.color} onChangeText={(t) => onPatch({ color: t })} placeholder="e.g. Walnut Brown" maxLength={MAX_COLOR} />
          <Field label="Size" value={row.name} onChangeText={(t) => onPatch({ name: t })} placeholder="e.g. 3 Seater" maxLength={40} />
        </View>
      </View>

      <Field
        label="Dimensions (L x W x H)"
        value={row.dimensions}
        onChangeText={(t) => onPatch({ dimensions: t })}
        placeholder="e.g. 198 x 84 x 86 cm"
        maxLength={MAX_DIMENSIONS}
      />

      <View style={styles.row3}>
        <Field
          style={styles.col}
          label={requirePrice ? 'Price *' : 'Price'}
          prefix="₹"
          value={row.price}
          onChangeText={(t) => onPatch({ price: t.replace(/[^0-9.]/g, '') })}
          placeholder="0"
          keyboardType="decimal-pad"
          error={priceBad}
        />
        <Field
          style={styles.col}
          label="MRP"
          prefix="₹"
          value={row.mrp}
          onChangeText={(t) => onPatch({ mrp: t.replace(/[^0-9.]/g, '') })}
          placeholder={row.price || '—'}
          keyboardType="decimal-pad"
        />
        <Field
          style={styles.col}
          label="Stock"
          value={row.stock_qty}
          onChangeText={(t) => onPatch({ stock_qty: t.replace(/[^0-9]/g, '') })}
          placeholder="0"
          keyboardType="number-pad"
        />
      </View>
    </View>
  );
}

function Field({ label, prefix, style, error, ...input }) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputBox, error && styles.inputError]}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput style={styles.input} placeholderTextColor="#9A9A9A" {...input} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  addText: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11, color: '#8A8A8A', marginTop: 4, marginBottom: 6 },
  card: { marginTop: 10, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E3E3E3', backgroundColor: '#FFFFFF' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  cardTitle: { fontSize: 12, fontWeight: '700', color: '#555555' },
  topRow: { flexDirection: 'row', gap: 12 },
  topFields: { flex: 1, minWidth: 0 },
  photo: {
    width: 76,
    height: 76,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#DADADA',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#FAFAFA',
  },
  photoImg: { width: '100%', height: '100%' },
  photoRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoHint: { fontSize: 10, fontWeight: '600', textAlign: 'center', marginTop: 4 },
  row3: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, minWidth: 0 },
  field: { marginBottom: 8 },
  fieldLabel: { fontSize: 11, color: '#666666', marginBottom: 4 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DADADA',
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: '#FAFAFA',
  },
  inputError: { borderColor: '#D32F2F' },
  prefix: { fontSize: 14, color: '#1A1A1A', fontWeight: '600', marginRight: 2 },
  input: { flex: 1, fontSize: 14, color: '#1A1A1A', paddingVertical: 9 },
});
