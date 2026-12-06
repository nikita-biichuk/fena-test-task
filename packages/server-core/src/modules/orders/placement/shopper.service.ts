import { Injectable } from '@nestjs/common';
import {
  CURRENCY_BY_COUNTRY,
  type Country,
  type Currency,
  type Customer,
  type CustomerLookupResponse,
} from '@fena-test-task/shared';
import type { Principal } from '../../auth';
import { AuditService, originMetadata, type RequestOrigin } from '../../audit';
import { assertCanOrder, CustomersService } from '../../customers';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../../../infrastructure/errors';
import { RateLimiter } from '../../../infrastructure/security';
import { CHECKOUT_LIMITS, type CheckoutStep } from '../domain/checkout-limits';
import { CustomerNotFoundError } from '../orders.errors';

export interface QuoteShopper {
  country: Country;
  currency: Currency;
  customer: Customer | null;
  guest: boolean;
}

/** A customer shops in their own country and currency. */
export function customerShopper(customer: Customer, guest: boolean): QuoteShopper {
  return {
    country: customer.deliveryCountry,
    currency: customer.orderCurrency,
    customer,
    guest,
  };
}

const LIMIT_MESSAGE = 'Too many checkout requests. Try again in a minute.';

/** Owns the email lookup rate limits. */
@Injectable()
export class ShopperService {
  constructor(
    private readonly customers: CustomersService,
    private readonly limiter: RateLimiter,
    private readonly audit: AuditService,
  ) {}

  async lookup(email: string, origin: RequestOrigin): Promise<CustomerLookupResponse> {
    const customer = await this.customerByEmail(email, origin, 'lookup');
    return { orderCurrency: customer.orderCurrency, deliveryCountry: customer.deliveryCountry };
  }

  /** The order is only ever visible to that customer or through its private link. */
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
    const customer = await this.customerByEmail(email, origin, step);
    assertCanOrder(customer);
    return customer;
  }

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
      return customerShopper(customer, !customerPrincipal);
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
    assertCanOrder(customer);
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
