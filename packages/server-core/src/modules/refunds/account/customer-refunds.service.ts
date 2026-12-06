import { Injectable } from '@nestjs/common';
import { DELETED_ACCOUNT_TEXT_REMOVED } from '@fena-test-task/shared';
import type { CurrencyTotal } from '../domain/net-by-currency';
import { RefundsRepository } from '../refunds.repository';

/** What the account area and a deletion need from the refunds of one customer. */
@Injectable()
export class CustomerRefundsService {
  constructor(private readonly repository: RefundsRepository) {}

  /** Refunds still on their way (requested, approved, processing or failed). */
  countOpenFor(customerId: string): Promise<number> {
    return this.repository.countOpenFor(customerId);
  }

  /** Call it in the transaction of a deletion: the typed reason of a rejection may name the person. */
  removeReasonsOf(customerId: string): Promise<void> {
    return this.repository.replaceReasonsOf(customerId, DELETED_ACCOUNT_TEXT_REMOVED);
  }

  /** Completed refunds per currency. */
  refundedTotalsFor(customerId: string): Promise<CurrencyTotal[]> {
    return this.repository.refundedTotalsFor(customerId);
  }
}
