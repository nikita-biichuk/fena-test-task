import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { useCheckout } from '../model/use-checkout';
import { CouponForm } from './coupon-form';
import { DetailsCard } from './details-card';
import { EmptyCheckout } from './empty-checkout';
import { OrderReviewCard } from './order-review-card';
import { RegionNotice } from './region-notice';
import { ReorderNotice } from './reorder-notice';

/** `/checkout`: a guest gives the email of their account first, a logged in customer skips that. */
export function CheckoutPage() {
  const checkout = useCheckout();
  const { shopper, identity, coupon, quote, place, reorder } = checkout;

  if (checkout.cart.lines.length === 0 && !place.isSuccess) return <EmptyCheckout />;

  return (
    <div className="flex flex-col gap-6">
      <title>Checkout · Fena Test Task</title>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Checkout</h1>

      {reorder ? <ReorderNotice reorder={reorder} /> : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="flex flex-col gap-6">
          <DetailsCard
            status={shopper.status}
            isCustomer={checkout.isCustomer}
            country={shopper.country}
            currency={shopper.currency}
            customerName={checkout.customerName}
            identity={identity}
            initialEmail={reorder?.email}
            onFound={checkout.setIdentity}
            onReset={checkout.resetIdentity}
          />

          {checkout.regionChanged && identity ? (
            <RegionNotice
              country={shopper.country}
              currency={shopper.currency}
              identity={identity}
            />
          ) : null}

          {checkout.ready ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  <h2>Coupon</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CouponForm
                  applied={coupon.code ? (quote.data?.coupon?.code ?? coupon.code) : null}
                  pending={checkout.couponPending}
                  error={coupon.error}
                  onApply={checkout.tryCoupon}
                  onRemove={() => coupon.drop()}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>

        <OrderReviewCard
          ready={checkout.ready}
          emailStep={shopper.status === 'ready' && !checkout.ready}
          quote={quote}
          stuck={checkout.stuck}
          priceChanged={place.changedNotice}
          placeError={place.error}
          placeErrorNeedsSupport={place.errorNeedsSupport}
          placing={place.isPending}
          onPlace={place.placeOrder}
        />
      </div>
    </div>
  );
}
