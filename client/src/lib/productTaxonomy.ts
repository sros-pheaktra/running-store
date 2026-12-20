export const DEPARTMENT_PRODUCT_NATURES = {
  APPAREL: [
    'Short Sleeves T-Shirt',
    'Shorts',
    'Sports Bra',
    'Tank Top',
    'Boxer Shorts',
    'Long-Sleeved T-Shirt',
    'Trousers',
    'Windbreaker',
    'Running Tights',
    'running mid tight',
  ],
  FOOTWEAR: ['Trainers', 'Socks', 'Compression Socks'],
  ACCESSORIES: [
    'Smartphone Armband',
    'Smartphone Belt',
    'Hydration Vest',
    'Cap',
    'Headband',
    'Sunglasses',
    'Visor',
    'Flask',
  ],
  SUPPORT: [
    'Knee Support',
    'Ankle Brace Support',
    'Kinesiology Tape',
    'Support Strip',
  ],
} as const;

export type DepartmentKey = keyof typeof DEPARTMENT_PRODUCT_NATURES;

export const ALL_PRODUCT_NATURES: string[] = (
  Object.keys(DEPARTMENT_PRODUCT_NATURES) as DepartmentKey[]
).flatMap((department) => [...DEPARTMENT_PRODUCT_NATURES[department]]);

/**
 * Product nature options shown under the Catalog "Product nature" filter.
 * Selecting a department narrows the list to that department's product natures;
 * "All Departments" shows every product nature.
 */
export function getProductNaturesForDepartment(department?: string | null): string[] {
  const key = String(department || '')
    .trim()
    .toUpperCase() as DepartmentKey;
  if (key && key in DEPARTMENT_PRODUCT_NATURES) {
    return [...DEPARTMENT_PRODUCT_NATURES[key]];
  }
  return [...ALL_PRODUCT_NATURES];
}
