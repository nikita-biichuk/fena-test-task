import type { ProductCategory } from '@fena-test-task/shared';
import type { Database } from '../database';
import { coupons, customerCoupons } from './coupons.schema';

/** A seed coupon and the customer emails that may use it. */
interface SeedCoupon {
  code: string;
  discountPercentage: number;
  category: ProductCategory | null;
  expiresAt: Date | null;
  maxRedemptions: number | null;
  customerEmails: string[];
}

const GB = 'seed-customer-gb@example.com';
const IE = 'seed-customer-ie@example.com';

/** The seed emails the coupon seed needs customer IDs for. */
export const COUPON_SEED_CUSTOMER_EMAILS = [GB, IE] as const;

// The brief's per customer coupons, converted into the coupon tables.
const SEED_COUPONS: SeedCoupon[] = [
  {
    code: 'WELCOME10',
    discountPercentage: 10,
    category: null,
    expiresAt: null,
    maxRedemptions: null,
    customerEmails: [GB, IE],
  },
  {
    code: 'FURNITURE20',
    discountPercentage: 20,
    category: 'furniture',
    expiresAt: null,
    maxRedemptions: null,
    customerEmails: [GB],
  },
  {
    code: 'ELECTRO15',
    discountPercentage: 15,
    category: 'electronics',
    expiresAt: null,
    maxRedemptions: null,
    customerEmails: [IE],
  },
  {
    code: 'ONCE50',
    discountPercentage: 50,
    category: null,
    expiresAt: null,
    maxRedemptions: 1,
    customerEmails: [GB],
  },
  {
    code: 'OLD25',
    discountPercentage: 25,
    category: null,
    expiresAt: new Date('2020-01-01T00:00:00Z'),
    maxRedemptions: null,
    customerEmails: [GB],
  },
];

/**
 * Upserts the seed coupons by code and assigns them to the seed customers. `customerIds` maps a
 * seed customer email to its ID (the customers module owns that table). Re-running changes
 * nothing that already exists.
 */
export async function seedCoupons(
  db: Database,
  customerIds: ReadonlyMap<string, string>,
): Promise<void> {
  for (const coupon of SEED_COUPONS) {
    const [row] = await db
      .insert(coupons)
      .values({
        code: coupon.code,
        discountPercentage: coupon.discountPercentage,
        category: coupon.category,
        expiresAt: coupon.expiresAt,
        maxRedemptions: coupon.maxRedemptions,
      })
      .onConflictDoUpdate({
        target: coupons.code,
        set: {
          discountPercentage: coupon.discountPercentage,
          category: coupon.category,
          expiresAt: coupon.expiresAt,
          maxRedemptions: coupon.maxRedemptions,
        },
      })
      .returning({ id: coupons.id });
    const couponId = (row as { id: string }).id;
    const assignments = coupon.customerEmails.map((email) => {
      const customerId = customerIds.get(email);
      if (!customerId) {
        throw new Error(`Seed customer ${email} is missing. Run the customers seed first.`);
      }
      return { couponId, customerId };
    });
    await db.insert(customerCoupons).values(assignments).onConflictDoNothing();
  }
}
