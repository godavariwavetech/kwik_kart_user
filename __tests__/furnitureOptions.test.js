import {
  isOptionRowsMode,
  emptyOption,
  optionFromVariant,
  optionsPayload,
  withRow1Attributes,
  row1FromAttributes,
  plansPayload,
} from '../src/features/ecommerce/furnitureOptions';

describe('furniture option rows', () => {
  test('option rows are on only when Catalog Details include dimensions', () => {
    expect(isOptionRowsMode([{ attr_key: 'material' }, { attr_key: 'dimensions' }])).toBe(true);
    expect(isOptionRowsMode([{ attr_key: 'material' }])).toBe(false);
    expect(isOptionRowsMode(undefined)).toBe(false);
  });

  test('rows 2+ become variants with colour, dimensions and photo; empty rows are skipped', () => {
    const rows = [
      { ...emptyOption(), name: '2 Seater', color: ' Grey ', dimensions: '150 x 84 x 86 cm', price: '15000', mrp: '18000', stock_qty: '3', image: 'data:image/jpeg;base64,AAA' },
      emptyOption(),
    ];
    expect(optionsPayload(rows)).toEqual({
      variants: [
        { name: '2 Seater', price: 15000, mrp: 18000, stock_qty: 3, color: 'Grey', dimensions: '150 x 84 x 86 cm', image_url: 'data:image/jpeg;base64,AAA' },
      ],
    });
  });

  test('a row without size or price is refused, numbered from option 2', () => {
    expect(optionsPayload([{ ...emptyOption(), color: 'Walnut', price: '100' }]).error).toBe('Enter the size for option 2');
    expect(optionsPayload([{ ...emptyOption(), name: '3 Seater' }]).error).toBe('Enter a valid price for option 2');
    expect(optionsPayload([{ ...emptyOption(), name: 'x', price: '100', mrp: '90' }]).error).toMatch(/MRP/);
  });

  test('row 1 colour / dimensions round-trip through the Catalog Details', () => {
    const attrs = withRow1Attributes({ material: 'Teak' }, { color: 'Walnut', dimensions: '198 x 84 x 86 cm' });
    expect(attrs).toEqual({ material: 'Teak', colors: 'Walnut', dimensions: '198 x 84 x 86 cm' });
    expect(row1FromAttributes(attrs)).toEqual({ color: 'Walnut', dimensions: '198 x 84 x 86 cm' });
    expect(withRow1Attributes({ colors: 'old' }, { color: '', dimensions: '' })).toEqual({});
  });

  test('a saved variant loads back as an option row', () => {
    expect(optionFromVariant({ id: 7, name: '3 Seater', color: null, image_url: 'https://x/y.jpg', dimensions: null, price: 20000, mrp: null, stock_qty: 2 }))
      .toEqual({ id: 7, color: '', image: 'https://x/y.jpg', name: '3 Seater', dimensions: '', price: '20000', mrp: '', stock_qty: '2' });
  });
});

describe('rental pricing grid', () => {
  const row = (t, rent, dep, active = true) => ({ tenure_months: t, monthly_rent: rent, deposit: dep, is_active: active });

  test('valid rows become rental_plans; blank rows are skipped; deposit defaults to 0', () => {
    expect(plansPayload([row('3', '1399', '2799'), row('', '', ''), row('12', '999', '', false)])).toEqual({
      plans: [
        { tenure_months: 3, monthly_rent: 1399, deposit: 2799, is_active: 1 },
        { tenure_months: 12, monthly_rent: 999, deposit: 0, is_active: 0 },
      ],
    });
  });

  test('server rules: tenure 1-36, unique, rent above 0', () => {
    expect(plansPayload([row('0', '100', '0')]).error).toMatch(/1 to 36/);
    expect(plansPayload([row('37', '100', '0')]).error).toMatch(/1 to 36/);
    expect(plansPayload([row('3', '100', '0'), row('3', '90', '0')]).error).toMatch(/already listed/);
    expect(plansPayload([row('3', '0', '0')]).error).toMatch(/monthly rent/);
  });

  test('at most 8 plans', () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(String(i + 1), '100', '0'));
    expect(plansPayload(rows).error).toMatch(/up to 8/);
  });
});
