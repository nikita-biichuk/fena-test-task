import { z } from 'zod';

/** The curated Lucide icons a product can have, as kebab case keys the web app maps to icons. */
export const PRODUCT_ICON_KEYS = [
  'armchair',
  'sofa',
  'lamp',
  'lamp-desk',
  'bed-double',
  'refrigerator',
  'lightbulb',
  'cooking-pot',
  'cpu',
  'laptop',
  'monitor',
  'smartphone',
  'tablet',
  'headphones',
  'speaker',
  'camera',
  'watch',
  'keyboard',
  'mouse',
  'gamepad-2',
  'tv',
  'package',
  'shopping-bag',
  'gift',
  'coffee',
  'shirt',
  'book',
  'backpack',
  'bike',
  'glasses',
  'music',
] as const;

/** One curated product icon key. */
export type ProductIconKey = (typeof PRODUCT_ICON_KEYS)[number];

/** A curated icon key, checked on writes only so reads accept a key the list dropped. */
export const productIconKeySchema = z.enum(PRODUCT_ICON_KEYS);

/** The icon a product or order line holds: any text, `null` for none. */
export const storedProductIconSchema = z.string().nullable();
