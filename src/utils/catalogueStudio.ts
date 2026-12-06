import type { Product, ProductSpec, ProductVariant } from '../types';

export interface CatalogueOverride {
  title?: string;
  subtitle?: string;
  modelNumber?: string;
  categoryName?: string;
  sectionLabels?: { specifications?: string; features?: string; variants?: string; cct?: string };
  specifications?: ProductSpec[];
  features?: string[];
  applications?: string[];
  variantColumns?: { key: string; label: string }[];
  variants?: ProductVariant[];
  mainImage?: string;
  additionalImages?: string[];
  visibleSections?: { specifications?: boolean; features?: boolean; variants?: boolean; cct?: boolean };
  cctOptions?: string[];
}

export interface CatalogueProductData {
  id: string;
  title: string;
  subtitle: string;
  modelNumber: string;
  categoryName: string;
  mainImage: string;
  additionalImages: string[];
  specifications: ProductSpec[];
  features: string[];
  applications: string[];
  variantColumns: { key: string; label: string }[];
  variants: ProductVariant[];
  cctOptions: string[];
  visibleSections: Required<NonNullable<CatalogueOverride['visibleSections']>>;
  sectionLabels: Required<NonNullable<CatalogueOverride['sectionLabels']>>;
}

const COMMERCIAL_LABEL = /\b(price|mrp|sale.?rate|discount|margin|purchase.?cost|commercial.?quotation)\b/i;

/** Explicitly maps only catalogue-safe product fields; no source object spread reaches the renderer. */
export function mapProductToCatalogue(product: Product, override: CatalogueOverride = {}): CatalogueProductData {
  const rawImages = [product.mainImage, ...(Array.isArray(product.images) ? product.images : [])]
    .filter((image): image is string => typeof image === 'string' && Boolean(image.trim()));
  const uniqueImages = [...new Set(rawImages)];
  const baseSpecs: ProductSpec[] = Array.isArray(product.specifications)
    ? product.specifications
      .filter(row => row && String(row.name || '').trim() && String(row.value || '').trim() && !COMMERCIAL_LABEL.test(String(row.name)))
      .map(row => ({ name: String(row.name), value: String(row.value), order: row.order }))
    : [];
  const knownSpecs = [
    ['Wattage', product.wattage], ['CCT (Light Colour)', product.cct], ['Beam Angle', product.beamAngle],
    ['CRI', product.cri], ['Body Material', product.bodyMaterial], ['Body Colour', product.bodyColor],
    ['Reflector Colour', product.reflectorColor], ['Applications', Array.isArray(product.applications) ? product.applications.join(', ') : '']
  ] as const;
  for (const [name, value] of knownSpecs) {
    if (value && !baseSpecs.some(row => row.name.toLowerCase() === name.toLowerCase()) && !COMMERCIAL_LABEL.test(name)) {
      baseSpecs.push({ name, value: String(value) });
    }
  }
  const supportedCcts = (Array.isArray(product.availableCcts) ? product.availableCcts : [])
    .map(String).map(value => value.trim()).filter(Boolean);
  if (!supportedCcts.length && product.cct) {
    supportedCcts.push(...String(product.cct).split(/[,/|]/).map(value => value.trim()).filter(value => /\d{3,4}\s*K/i.test(value)));
  }
  const variantColumns = Array.isArray(product.variantColumns)
    ? product.variantColumns
      .filter(column => column?.key && column?.label && !COMMERCIAL_LABEL.test(String(column.key)) && !COMMERCIAL_LABEL.test(String(column.label)))
      .map(column => ({ key: String(column.key), label: String(column.label) }))
    : [];
  const variantKeys = new Set(['watt', 'cct', 'outer', 'cutout', 'height', 'length', 'voltage', 'vdc', 'pf', 'cc', 'surge', 'amp', 'smd', 'ledCount', 'size', 'color']);
  const safeVariants = (override.variants ?? (Array.isArray(product.variants) ? product.variants : [])).map(variant =>
    Object.fromEntries(Object.entries(variant as Record<string, unknown>).filter(([key, value]) => variantKeys.has(key) && value !== undefined && value !== null))
  ) as ProductVariant[];
  const features = Array.isArray(product.features)
    ? product.features.filter(value => Boolean(value) && !COMMERCIAL_LABEL.test(String(value))).map(String)
    : [];
  return {
    id: String(product.id),
    title: override.title ?? String(product.name || ''),
    subtitle: override.subtitle ?? String(product.shortDescription || ''),
    modelNumber: override.modelNumber ?? String(product.modelNumber || ''),
    categoryName: override.categoryName ?? String(product.categoryName || ''),
    mainImage: override.mainImage ?? String(product.mainImage || ''),
    additionalImages: override.additionalImages ?? uniqueImages.filter(image => image !== (override.mainImage ?? product.mainImage)).slice(0, 2),
    specifications: (override.specifications ?? baseSpecs).filter(row => row && !COMMERCIAL_LABEL.test(String(row.name))),
    features: (override.features ?? features).filter(value => !COMMERCIAL_LABEL.test(String(value))),
    applications: (override.applications ?? (Array.isArray(product.applications) ? product.applications.filter(Boolean).map(String) : [])).filter(value => !COMMERCIAL_LABEL.test(String(value))),
    variantColumns: (override.variantColumns ?? variantColumns).filter(column => column && !COMMERCIAL_LABEL.test(String(column.key)) && !COMMERCIAL_LABEL.test(String(column.label))),
    variants: safeVariants,
    cctOptions: override.cctOptions ?? supportedCcts,
    visibleSections: {
      specifications: override.visibleSections?.specifications ?? true,
      features: override.visibleSections?.features ?? true,
      variants: override.visibleSections?.variants ?? true,
      cct: override.visibleSections?.cct ?? supportedCcts.length > 0
    },
    sectionLabels: {
      specifications: override.sectionLabels?.specifications ?? 'Technical Specifications',
      features: override.sectionLabels?.features ?? 'Key Features & Highlights',
      variants: override.sectionLabels?.variants ?? 'Product Variants',
      cct: override.sectionLabels?.cct ?? 'CCT / Light Colour Options'
    }
  };
}
