import { Injectable } from '@nestjs/common';
import {
  CURRENCY_BY_COUNTRY,
  type Country,
  type ProductListResponse,
} from '@fena-test-task/shared';
import type { Principal } from '../auth';
import { CustomersService } from '../customers';
import { SettingsService } from '../settings';
import { CatalogService } from './catalog.service';
import { toListItem } from './domain/listing';

/** The shop's product list: every product priced for who is looking. */
@Injectable()
export class ProductListingService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly customers: CustomersService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * The shop list with VAT inclusive unit prices. A logged in customer is priced in their own
   * currency and country; anyone else in the picked country's currency.
   */
  async listForShopper(
    principal: Principal | undefined,
    pickedCountry: Country,
  ): Promise<ProductListResponse> {
    const customer =
      principal?.kind === 'customer' ? await this.customers.findById(principal.id) : null;
    const country = customer?.deliveryCountry ?? pickedCountry;
    const currency = customer?.orderCurrency ?? CURRENCY_BY_COUNTRY[country];
    const settings = await this.settings.getAll();
    const vatRatePercent = settings.vatRates[country];
    return {
      country,
      currency,
      vatRatePercent,
      maxQuantityPerLine: settings.maxQuantityPerLine,
      products: (await this.catalog.list()).map((product) =>
        toListItem(product, currency, vatRatePercent),
      ),
    };
  }
}
