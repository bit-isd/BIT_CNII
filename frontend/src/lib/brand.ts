/**
 * Official logo locations (see public/brand/README.md). Files that are not yet present fall back to
 * the institution name as text — logos are never invented or approximated.
 */
export const BRAND = {
  ogun: { src: '/brand/ogun-crest.png', name: 'Ogun State Government', short: 'Ogun State' },
  bit: { src: '/brand/bit-logo.jpeg', name: 'Ogun State Bureau of Information Technology', short: 'BIT', circular: true },
  ncc: { src: '/brand/ncc-logo.png', name: 'Nigerian Communications Commission', short: 'NCC' },
} as const;

export type BrandKey = keyof typeof BRAND;
