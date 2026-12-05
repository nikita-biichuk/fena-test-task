import { Injectable } from '@nestjs/common';
import {
  CURRENCY_BY_COUNTRY,
  type Country,
  type Currency,
  type Customer,
  type CustomerLookupResponse,
} from '@fena-test-task/shared';
import type { Principal } from '../auth';
import { AuditService, originMetadata, type RequestOrigin } from '../audit';
import { CustomersService } from '../customers';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../../infrastructure/errors';
import { RateLimiter } from '../../infrastructure/security';
import { CHECKOUT_LIMITS, type CheckoutStep } from './domain/checkout-limits';
import { CustomerNotFoundError } from './orders.errors';

/** Who a quote is for: an existing customer, or an anonymous visitor asking for a price preview. */
export interface QuoteShopper {
  country: Country;
  currency: Currency;
  /** `null` for a price preview with no account behind it. */
  customer: Customer | null;
  /** No customer session: the shopper only named a customer's email (or sent a country). */
  guest: boolean;
}

const LIMIT_MESSAGE = 'Too many checkout requests. Try again in a minute.';

/**
 * Works out who is shopping: the logged in customer, a guest who named an existing customer by
 * email, or an anonymous visitor who only wants prices. Owns the email lookup rate limits.
 */
@Injectable()
export class ShopperService {
  constructor(
    private readonly customers: CustomersService,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
  ) {}

  /** The checkout email lookup: only what prices depend on, never a name, ID or coupon. */
  async lookup(email: string, origin: RequestOrigin): Promise<CustomerLookupResponse> {
    const customer = await this.customerByEmail(email, origin, 'lookup');
    return { orderCurrency: customer.orderCurrency, deliveryCountry: customer.deliveryCountry };
  }

  /**
   * The customer an order is placed for: the logged in one (an admin cannot buy), or the guest's
   * email. The order is only ever visible to that customer or through its private link.
   */
  async customerForOrder(
    principal: Principal | undefined,
    email: string | undefined,
    origin: RequestOrigin,
    step: Exclude<CheckoutStep, 'lookup'>,
  ): Promise<Customer> {
    if (principal) return this.loggedInCustomer(principal);
    if (!email) {
      throw new ValidationError([{ path: 'email', message: 'Enter the email of your account.' }]);
    }
    return this.customerByEmail(email, origin, step);
  }

  /**
   * Who a quote is for: the logged in customer, a guest who named a customer by email, or an
   * anonymous visitor (an admin browsing the shop is one) who sent a country for a price preview.
   */
  async shopperForQuote(
    principal: Principal | undefined,
    input: { email?: string | undefined; country?: Country | undefined },
    origin: RequestOrigin,
  ): Promise<QuoteShopper> {
    if (principal?.kind === 'admin' && input.email) {
      throw new ForbiddenError('Admins cannot quote for a customer.');
    }
    const customerPrincipal = principal?.kind === 'customer' ? principal : undefined;
    if (customerPrincipal || input.email) {
      const customer = await this.customerForOrder(customerPrincipal, input.email, origin, 'quote');
      return {
        country: customer.deliveryCountry,
        currency: customer.orderCurrency,
        customer,
        guest: !customerPrincipal,
      };
    }
    if (!input.country) {
      throw new ValidationError([
        { path: 'country', message: 'Choose a country, or enter the email of your account.' },
      ]);
    }
    return {
      country: input.country,
      currency: CURRENCY_BY_COUNTRY[input.country],
      customer: null,
      guest: true,
    };
  }

  private async loggedInCustomer(principal: Principal): Promise<Customer> {
    if (principal.kind !== 'customer') throw new ForbiddenError('Admins cannot place orders.');
    const customer = await this.customers.findById(principal.id);
    if (!customer) throw new UnauthorizedError();
    return customer;
  }

  private async customerByEmail(
    email: string,
    origin: RequestOrigin,
    step: CheckoutStep,
  ): Promise<Customer> {
    const subject = origin.ip ?? 'unknown';
    await this.limiter.consume(
      [{ name: `checkout-${step}-ip`, subject, ...CHECKOUT_LIMITS[step] }],
      LIMIT_MESSAGE,
    );
    const customer = await this.customers.findByEmail(email);
    if (customer) return customer;

    // An unknown email always costs the strict lookup budget, whichever step asked.
    if (step !== 'lookup') {
      await this.limiter.consume(
        [{ name: 'checkout-lookup-ip', subject, ...CHECKOUT_LIMITS.lookup }],
        LIMIT_MESSAGE,
      );
    }
    // The log shows attempts, never the probed address.
    await this.audit.record({
      action: 'customer.lookup_failed',
      outcome: 'failure',
      actor: { type: 'anonymous' },
      metadata: {
        step,
        ...originMetadata(origin),
      },
    });
    throw new CustomerNotFoundError();
  }
}
