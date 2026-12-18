// Add Product placeholders by store type (2026-12-10). Only the example text in the inputs changes;
// fields, validation and saving are untouched. A store type not listed here keeps the original
// (grocery / food) examples.

export const DEFAULT_PLACEHOLDERS = {
  name: 'e.g. Chicken Mughlai Biryani',
  brand: 'e.g. Aashirvaad, Amul',
  manufacturer: 'e.g. Hindustan Unilever Limited',
  description: 'Tell customers about this product',
  weightLabel: 'e.g. 1 kg, 500 g',
  variantName: 'e.g. 1 kg',
};

const FURNITURE_PLACEHOLDERS = {
  name: 'e.g. 3 Seater Fabric Sofa',
  brand: 'e.g. Godrej Interio, Nilkamal',
  manufacturer: 'e.g. Godrej & Boyce Mfg. Co. Ltd.',
  description: 'Material, finish, dimensions, seating capacity, assembly and care details',
  weightLabel: 'e.g. 3 Seater, Queen Size',
  variantName: 'e.g. 3 Seater',
};

// storeTypeName: the seller's store type (GET /my/vendor -> store_type_name, else its category).
// isFurniture: the form already knows it is a Furniture product when the department's Catalog
// Details carry furniture fields (dimensions / Available on Rent) -- used when the name is missing.
export function productPlaceholders(storeTypeName, isFurniture = false) {
  const type = String(storeTypeName || '').toLowerCase();
  if (isFurniture || type.includes('furniture')) return FURNITURE_PLACEHOLDERS;
  return DEFAULT_PLACEHOLDERS;
}
