// Public entry of shared. Both the backend and the web app import only from here.
/** Stable machine readable error codes. */
export { ERROR_CODES } from './common/problem';
/** One of the stable error codes. */
export type { ErrorCode } from './common/problem';
/** Schema of one failed field inside a validation problem. */
export { problemFieldErrorSchema } from './common/problem';
/** RFC 9457 problem details schema, the one shape of every failed response. */
export { problemDetailsSchema } from './common/problem';
/** Type of a problem details body. */
export type { ProblemDetails } from './common/problem';
/** Type of one failed field inside a validation problem. */
export type { ProblemFieldError } from './common/problem';

/** Audit categories. */
export { AUDIT_CATEGORIES } from './audit/audit';
/** One audit category. */
export type { AuditCategory } from './audit/audit';
/** Audit outcomes. */
export { AUDIT_OUTCOMES } from './audit/audit';
/** One audit outcome. */
export type { AuditOutcome } from './audit/audit';
/** Audit actor types. */
export { AUDIT_ACTOR_TYPES } from './audit/audit';
/** One audit actor type. */
export type { AuditActorType } from './audit/audit';
/** Audit target types. */
export { AUDIT_TARGET_TYPES } from './audit/audit';
/** One audit target type. */
export type { AuditTargetType } from './audit/audit';
/** Every audited action mapped to its category. */
export { AUDIT_ACTION_CATEGORY } from './audit/audit';
/** A typed audit action. */
export type { AuditAction } from './audit/audit';
/** Every audit action as a list. */
export { AUDIT_ACTIONS } from './audit/audit';
/** Schema of audit metadata. */
export { auditMetadataSchema } from './audit/audit';
/** Type of audit metadata. */
export type { AuditMetadata } from './audit/audit';

/** Zod schema of every runtime setting, with its bounds. */
export { settingSchemas } from './settings/settings';
/** Every setting key. */
export { SETTING_KEYS } from './settings/settings';
/** Default values the seed inserts. */
export { SETTING_DEFAULTS } from './settings/settings';
/** Type guard for a setting key. */
export { isSettingKey } from './settings/settings';
/** Name of a runtime setting. */
export type { SettingKey } from './settings/settings';
/** Value type of one setting. */
export type { SettingValue } from './settings/settings';
/** Type of all settings together. */
export type { Settings } from './settings/settings';

/** Names of every queue. */
export { QUEUE_NAMES } from './common/queues';
/** Queues a worker can consume. */
export { CONSUMER_QUEUES } from './common/queues';
/** Name of a queue a worker can consume. */
export type { ConsumerQueue } from './common/queues';

/** Delivery countries orders support. */
export { COUNTRIES } from './common/market';
/** Order currencies. */
export { CURRENCIES } from './common/market';
/** Schema of a customer. */
export { customerSchema } from './catalog/customer';
/** Country code of a customer. */
export type { Country } from './common/market';
/** Currency code of a customer. */
export type { Currency } from './common/market';
/** Type of a customer. */
export type { Customer } from './catalog/customer';
/** Trims and lower cases an email the way it is stored. */
export { normalizeEmail } from './catalog/customer';

/** Product categories. */
export { PRODUCT_CATEGORIES } from './catalog/product';
/** Schema of a price list. */
export { priceListSchema } from './common/market';
/** Schema of a product. */
export { productSchema } from './catalog/product';
/** One product category. */
export type { ProductCategory } from './catalog/product';
/** Type of a price list. */
export type { PriceList } from './common/market';
/** Type of a product. */
export type { Product } from './catalog/product';

/** Every email type. */
export { EMAIL_TYPES } from './email/email';
/** Variable list and default wording of every email type. */
export { EMAIL_TEMPLATE_DEFINITIONS } from './email/email';
/** Type guard for an email type. */
export { isEmailType } from './email/email';
/** Replaces the variables of a template text, using the same placeholder rule as validation. */
export { replaceTemplateVariables } from './email/email';
/** Checks a template against its email type's declared variables. */
export { validateEmailTemplate } from './email/email';
/** Schema of the editable part of a template. */
export { emailTemplateInputSchema } from './email/email';
/** Template schema for one email type, rejecting undeclared and missing variables. */
export { emailTemplateSchemaFor } from './email/email';
/** One email type. */
export type { EmailType } from './email/email';
/** A variable a template may use. */
export type { EmailVariable } from './email/email';
/** Fixed facts about one email type. */
export type { EmailTemplateDefinition } from './email/email';
/** One problem found in a template. */
export type { TemplateIssue } from './email/email';
/** Type of the editable part of a template. */
export type { EmailTemplateInput } from './email/email';
/** Minutes a login link stays valid. */
export { LOGIN_LINK_TTL_MINUTES } from './auth/auth';
/** Days a session lasts after its last use. */
export { SESSION_TTL_DAYS } from './auth/auth';
/** The kinds of people who log in. */
export { AUTH_KINDS } from './auth/auth';
/** Name of the session cookie (the auth and security modules both read it). */
export { SESSION_COOKIE_NAME } from './auth/auth';
/** The web page a login link opens, per kind of login. */
export { LOGIN_VERIFY_PATHS } from './auth/auth';
/** Error codes of a refused login link. */
export { LOGIN_LINK_ERROR_CODES } from './auth/auth';
/** True for a path inside this site that is safe to redirect to after login. */
export { isSafeRedirectPath } from './auth/auth';
/** True for a well formed UUID. */
export { isUuid } from './common/ids';
/** Schema of a login link request. */
export { loginLinkRequestSchema } from './auth/auth';
/** Schema of the login link answer. */
export { loginLinkResponseSchema } from './auth/auth';
/** Schema that trades a login token for a session. */
export { createSessionRequestSchema } from './auth/auth';
/** Schema of the logged in customer. */
export { customerSessionUserSchema } from './auth/auth';
/** Schema of the logged in admin. */
export { adminSessionUserSchema } from './auth/auth';
/** Schema of whoever owns the current session. */
export { sessionUserSchema } from './auth/auth';
/** Schema of the `GET /api/auth/me` answer. */
export { meResponseSchema } from './auth/auth';
/** One kind of login: customer or admin. */
export type { AuthKind } from './auth/auth';
/** One reason a login link was refused. */
export type { LoginLinkErrorCode } from './auth/auth';
/** Type of a login link request. */
export type { LoginLinkRequest } from './auth/auth';
/** Type of the login link answer. */
export type { LoginLinkResponse } from './auth/auth';
/** Type of the create session request. */
export type { CreateSessionRequest } from './auth/auth';
/** Type of the logged in customer. */
export type { CustomerSessionUser } from './auth/auth';
/** Type of the logged in admin. */
export type { AdminSessionUser } from './auth/auth';
/** Type of whoever owns the current session. */
export type { SessionUser } from './auth/auth';
/** Type of the `me` answer. */
export type { MeResponse } from './auth/auth';

/** The currency each delivery country pays in. */
export { CURRENCY_BY_COUNTRY } from './common/money';
/** Integer `amount * numerator / denominator` rounded half up, exact for large values. */
export { mulDivHalfUp } from './common/money';
/** VAT on a net amount in minor units, rounded half up. */
export { vatOf } from './common/money';
/** A net amount with its VAT added, rounded half up. */
export { addVat } from './common/money';
/** The price of a price list in one currency, or `null` when not sold there. */
export { priceIn } from './common/money';
/** Formats minor units for display, such as `£129.00`. */
export { formatMoney } from './common/money';
/** How a product's stock reads on the shop. */
export { STOCK_STATUSES } from './catalog/catalog';
/** Why a product cannot be added to the cart. */
export { UNAVAILABLE_REASONS } from './catalog/catalog';
/** Schema of a product in the shop list, with its VAT inclusive unit price. */
export { productListItemSchema } from './catalog/catalog';
/** Schema of the product list query: the picked country, GB by default. */
export { productListQuerySchema } from './catalog/catalog';
/** Schema of the shop product list answer. */
export { productListResponseSchema } from './catalog/catalog';
/** One stock status. */
export type { StockStatus } from './catalog/catalog';
/** One reason a product is unavailable. */
export type { UnavailableReason } from './catalog/catalog';
/** Type of a product in the shop list. */
export type { ProductListItem } from './catalog/catalog';
/** Type of the shop product list answer. */
export type { ProductListResponse } from './catalog/catalog';
/** Payment statuses of an order: pending, paid, expired, refunded. */
export { ORDER_PAYMENT_STATUSES } from './orders/order';
/** Most distinct products one order may hold. */
export { MAX_ORDER_LINES } from './orders/order';
/** Header that carries the private order token. */
export { ORDER_TOKEN_HEADER } from './orders/order';
/** Stable error codes of the ordering flow. */
export { ORDER_ERROR_CODES } from './orders/order';
/** Error codes that say why a coupon was refused. */
export { COUPON_ERROR_CODES } from './orders/order';
/** Schema of one cart line sent to the API (no prices). */
export { orderItemInputSchema } from './orders/order';
/** Schema of the checkout email lookup body. */
export { customerLookupRequestSchema } from './orders/order';
/** Schema of the checkout email lookup answer. */
export { customerLookupResponseSchema } from './orders/order';
/** Schema of the quote request. */
export { quoteRequestSchema } from './orders/order';
/** Schema of the place order request, with the confirmed fingerprint. */
export { placeOrderRequestSchema } from './orders/order';
/** Schema of one priced line. */
export { pricedLineSchema } from './orders/order';
/** Schema of subtotal, discount, net, VAT and total. */
export { orderTotalsSchema } from './orders/order';
/** Schema of the coupon an order used. */
export { appliedCouponSchema } from './orders/order';
/** Schema of a priced cart with its fingerprint. */
export { quoteSchema } from './orders/order';
/** Schema of a stored order with its snapshots. */
export { orderSchema } from './orders/order';
/** Schema of the place order answer. */
export { placeOrderResponseSchema } from './orders/order';
/** Schema of one row of My orders. */
export { orderSummarySchema } from './orders/order';
/** Schema of the My orders answer. */
export { orderListResponseSchema } from './orders/order';
/** Schema of the query (cursor and limit) of the customer's own lists: orders, payments and refund requests. */
export { customerListQuerySchema } from './orders/order';
/** Type of the query of the customer's own lists. */
export type { CustomerListQuery } from './orders/order';
/** One payment status of an order. */
export type { OrderPaymentStatus } from './orders/order';
/** One error code of the ordering flow. */
export type { OrderErrorCode } from './orders/order';
/** One reason a coupon was refused. */
export type { CouponErrorCode } from './orders/order';
/** Type of one cart line sent to the API. */
export type { OrderItemInput } from './orders/order';
/** Type of the checkout email lookup body. */
export type { CustomerLookupRequest } from './orders/order';
/** Type of the checkout email lookup answer. */
export type { CustomerLookupResponse } from './orders/order';
/** Type of the quote request. */
export type { QuoteRequest } from './orders/order';
/** Type of the place order request. */
export type { PlaceOrderRequest } from './orders/order';
/** Type of one priced line. */
export type { PricedLine } from './orders/order';
/** Type of the order totals. */
export type { OrderTotals } from './orders/order';
/** Type of the coupon an order used. */
export type { AppliedCoupon } from './orders/order';
/** Type of a quote. */
export type { Quote } from './orders/order';
/** Type of an order. */
export type { Order } from './orders/order';
/** Type of the place order answer. */
export type { PlaceOrderResponse } from './orders/order';
/** Type of one row of My orders. */
export type { OrderSummary } from './orders/order';
/** Type of the My orders answer. */
export type { OrderListResponse } from './orders/order';
/** Redemption statuses of a coupon: reserved, consumed, released. */
export { COUPON_REDEMPTION_STATUSES } from './orders/order';
/** One coupon redemption status. */
export type { CouponRedemptionStatus } from './orders/order';
/** Schema of the cart the browser keeps (product and quantity only). */
export { cartLinesSchema } from './orders/order';

/** How a payment attempt ended. */
export { PAYMENT_OUTCOMES } from './payments/payment';
/** Why the mock provider can decline a payment. */
export { PAYMENT_FAILURE_REASONS } from './payments/payment';
/** On screen names of the payment failure reasons. */
export { PAYMENT_FAILURE_LABELS } from './payments/payment';
/** The results the simulated pay buttons can ask for. */
export { SIMULATED_PAYMENT_RESULTS } from './payments/payment';
/** Name of the header that carries a pay request's idempotency key. */
export { IDEMPOTENCY_KEY_HEADER } from './payments/payment';
/** The shape an idempotency key must have. */
export { IDEMPOTENCY_KEY_PATTERN } from './payments/payment';
/** Stable error codes of the payment flow. */
export { PAYMENT_ERROR_CODES } from './payments/payment';
/** Schema of the pay request body. */
export { payOrderRequestSchema } from './payments/payment';
/** Schema of the pay answer. */
export { payOrderResponseSchema } from './payments/payment';
/** Schema of one payment attempt in My payments. */
export { paymentAttemptSchema } from './payments/payment';
/** Schema of the My payments answer. */
export { paymentListResponseSchema } from './payments/payment';
/** Kinds of order timeline entries. */
export { ORDER_TIMELINE_KINDS } from './payments/payment';
/** Schema of one order timeline entry (strict: time, label, attempt outcome and reason only). */
export { orderTimelineEntrySchema } from './payments/payment';
/** Schema of the order timeline answer. */
export { orderTimelineResponseSchema } from './payments/payment';
/** Reasons a reorder leaves a line out. */
export { REORDER_REMOVED_REASONS } from './payments/payment';
/** Schema of one change a reorder made. */
export { reorderChangeSchema } from './payments/payment';
/** Schema of the reorder answer. */
export { reorderResponseSchema } from './payments/payment';
/** One payment attempt outcome. */
export type { PaymentOutcome } from './payments/payment';
/** One payment failure reason. */
export type { PaymentFailureReason } from './payments/payment';
/** One error code of the payment flow. */
export type { PaymentErrorCode } from './payments/payment';
/** Type of the pay request body. */
export type { PayOrderRequest } from './payments/payment';
/** Type of the pay answer. */
export type { PayOrderResponse } from './payments/payment';
/** Type of one payment attempt. */
export type { PaymentAttempt } from './payments/payment';
/** Type of the My payments answer. */
export type { PaymentListResponse } from './payments/payment';
/** One kind of order timeline entry. */
export type { OrderTimelineKind } from './payments/payment';
/** Type of one order timeline entry. */
export type { OrderTimelineEntry } from './payments/payment';
/** Type of the order timeline answer. */
export type { OrderTimelineResponse } from './payments/payment';
/** One reason a reorder left a line out. */
export type { ReorderRemovedReason } from './payments/payment';
/** Type of one change a reorder made. */
export type { ReorderChange } from './payments/payment';
/** Type of the reorder answer. */
export type { ReorderResponse } from './payments/payment';
/** A short, readable order number (first 8 characters of the ID). */
export { orderReference } from './orders/order';
/** Minor units as plain two place decimal text, such as `129.00`. */
export { formatMinorAmount } from './common/money';

/** Every refund status: requested, approved, rejected, processing, refunded, refund_failed. */
export { REFUND_STATUSES } from './refunds/refund';
/** The refund statuses a customer sees (a failed attempt reads as processing). */
export { CUSTOMER_REFUND_STATUSES } from './refunds/refund';
/** The outcomes the admin simulation buttons can ask for. */
export { REFUND_SIMULATED_OUTCOMES } from './refunds/refund';
/** Why the mock provider can fail a refund. */
export { REFUND_FAILURE_REASONS } from './refunds/refund';
/** On screen names of the refund failure reasons. */
export { REFUND_FAILURE_LABELS } from './refunds/refund';
/** Longest rejection reason an admin may write. */
export { REFUND_REASON_MAX_LENGTH } from './refunds/refund';
/** Stable error codes of the refund flow. */
export { REFUND_ERROR_CODES } from './refunds/refund';
/** Schema of the refund request body (empty: always the full total). */
export { requestRefundBodySchema } from './refunds/refund';
/** Schema of the rejection body with its required reason. */
export { rejectRefundRequestSchema } from './refunds/refund';
/** Schema of the simulate refund body. */
export { simulateRefundRequestSchema } from './refunds/refund';
/** Schema of a refund as its customer sees it. */
export { customerRefundSchema } from './refunds/refund';
/** Schema of the refund request answer. */
export { refundResponseSchema } from './refunds/refund';
/** Schema of the answer for the refund of one order. */
export { orderRefundResponseSchema } from './refunds/refund';
/** Schema of the customer's refund requests answer. */
export { refundListResponseSchema } from './refunds/refund';
/** Schema of a refund in the admin queue. */
export { adminRefundSchema } from './refunds/refund';
/** The values of the admin queue filter: open, or one status. */
export { ADMIN_REFUND_FILTERS } from './refunds/refund';
/** Schema of the admin queue query (filter and page). */
export { adminRefundListQuerySchema } from './refunds/refund';
/** Schema of the admin queue answer. */
export { adminRefundListResponseSchema } from './refunds/refund';
/** Schema of the answer of an admin action on a refund. */
export { adminRefundResponseSchema } from './refunds/refund';
/** One refund status. */
export type { RefundStatus } from './refunds/refund';
/** One refund status as a customer sees it. */
export type { CustomerRefundStatus } from './refunds/refund';
/** One simulated refund outcome. */
export type { RefundSimulatedOutcome } from './refunds/refund';
/** One reason a refund attempt failed. */
export type { RefundFailureReason } from './refunds/refund';
/** One error code of the refund flow. */
export type { RefundErrorCode } from './refunds/refund';
/** Type of the rejection body. */
export type { RejectRefundRequest } from './refunds/refund';
/** Type of the simulate refund body. */
export type { SimulateRefundRequest } from './refunds/refund';
/** Type of a refund as its customer sees it. */
export type { CustomerRefund } from './refunds/refund';
/** Type of the refund request answer. */
export type { RefundResponse } from './refunds/refund';
/** Type of the answer for the refund of one order. */
export type { OrderRefundResponse } from './refunds/refund';
/** Type of the customer's refund requests answer. */
export type { RefundListResponse } from './refunds/refund';
/** Type of a refund in the admin queue. */
export type { AdminRefund } from './refunds/refund';
/** One value of the admin queue filter. */
export type { AdminRefundFilter } from './refunds/refund';
/** Type of the admin queue query. */
export type { AdminRefundListQuery } from './refunds/refund';
/** Type of the admin queue answer. */
export type { AdminRefundListResponse } from './refunds/refund';
/** Type of the answer of an admin action on a refund. */
export type { AdminRefundResponse } from './refunds/refund';

/** When a changed setting takes effect: `frozen` is copied onto each order when it is placed, `live` applies the next time it is checked. */
export { SETTING_APPLIES } from './settings/settings';
/** One timing of a setting change. */
export type { SettingApplies } from './settings/settings';
/** What the admin settings page says about each setting. The bounds themselves come from `settingSchemas`. */
export { SETTING_META } from './settings/settings';
/** The inclusive bounds of a numeric setting field, read from its zod schema so they are written once. */
export type { SettingBounds } from './settings/settings';
/** The bounds of every number the settings page edits, keyed by the field it edits: a plain setting key, or `vatRates.GB` and `vatRates.IE`. Read from `settingSchemas`, never repeated. / */
export { SETTING_BOUNDS } from './settings/settings';
/** Body of the admin settings change: any subset of the settings, each checked by its own schema. */
export { updateSettingsRequestSchema } from './settings/settings';
/** Type of the admin settings change body. */
export type { UpdateSettingsRequest } from './settings/settings';
/** One setting as the admin page shows it, with who last changed it. */
export { adminSettingEntrySchema } from './settings/settings';
/** Type of one admin setting entry. */
export type { AdminSettingEntry } from './settings/settings';
/** Answer of the admin settings read and change: every value, and when each was last changed. */
export { adminSettingsResponseSchema } from './settings/settings';
/** Type of the admin settings answer. */
export type { AdminSettingsResponse } from './settings/settings';
/** Sample values for the template preview, one per declared variable of each email type. Never real customer data. */
export { EMAIL_SAMPLE_VARIABLES } from './email/email';
/** One template as the admin page shows it: the text, the default, and the fixed variables. */
export { adminTemplateSchema } from './email/email';
/** Type of one template on the admin page. */
export type { AdminTemplate } from './email/email';
/** Answer of the template list. */
export { adminTemplateListResponseSchema } from './email/email';
/** Type of the template list answer. */
export type { AdminTemplateListResponse } from './email/email';
/** Answer of a template save or reset. */
export { adminTemplateResponseSchema } from './email/email';
/** Type of the template save or reset answer. */
export type { AdminTemplateResponse } from './email/email';
/** Body of the live preview: the text being edited, which is not saved. Lenient, so a half typed template still previews. */
export { templatePreviewRequestSchema } from './email/email';
/** Type of the preview body. */
export type { TemplatePreviewRequest } from './email/email';
/** Answer of the live preview: the email as it would be sent with the sample data, and what is wrong with the text. */
export { templatePreviewResponseSchema } from './email/email';
/** Type of the preview answer. */
export type { TemplatePreviewResponse } from './email/email';
/** Largest page any list returns. */
export { LIST_MAX_LIMIT } from './common/paging';
/** Page size of a list when the request names none. */
export { LIST_DEFAULT_LIMIT } from './common/paging';
/** Longest cursor a request may carry. */
export { CURSOR_MAX_LENGTH } from './common/paging';
/** Which way a list is sorted. */
export { SORT_DIRECTIONS } from './common/paging';
/** One sort direction. */
export type { SortDirection } from './common/paging';
/** The query members every list shares: the opaque `cursor` and the `limit`. */
export { cursorQueryShape } from './common/paging';
/** The query members of a list with a sort column: the cursor members and the direction. */
export { pagingQueryShape } from './common/paging';
/** The `nextCursor` and `prevCursor` every list answer carries (`null` at either end). */
export { cursorPageShape } from './common/paging';
/** Builds the schema of a list answer, `{ items, nextCursor, prevCursor }`, from the schema of one item. */
export { listPageSchema } from './common/paging';
/** A page of a list: its rows and the cursors to the pages around it. */
export type { ListPage } from './common/paging';
/** The windows the dashboard can look at: the last 7 days, the last 30 days, or all time. */
export { DASHBOARD_RANGES } from './admin/admin';
/** One dashboard window. */
export type { DashboardRange } from './admin/admin';
/** Query of the dashboard. */
export { dashboardQuerySchema } from './admin/admin';
/** Type of the dashboard query, after defaults. */
export type { DashboardQuery } from './admin/admin';
/** The dashboard numbers. `ordersByStatus` counts orders created in the window. `conversion` is orders paid divided by orders paid plus expired, among orders created in the window (a refunded order was paid). `refundRate` is orders refunded divided by orders paid, among orders paid in the window. `failedEmails` is the outbox rows failed now. `revenue` is, per currency, the totals of orders paid in the window minus the totals refunded in the window, VAT included, never summed across currencies. A rate with nothing to divide by is `null`. / */
export { dashboardResponseSchema } from './admin/admin';
/** Type of the dashboard answer. */
export type { DashboardResponse } from './admin/admin';
/** The columns the admin orders list can sort by. */
export { ADMIN_ORDER_SORTS } from './admin/admin';
/** One sort column of the orders list. */
export type { AdminOrderSort } from './admin/admin';
/** Query of the admin orders list: filters by status, currency and created date (both days inclusive), a search by order ID (or its first characters) or by the customer email on the order, a sort and a page. The server does all of it. / */
export { adminOrderListQuerySchema } from './admin/admin';
/** Type of the admin orders query, after defaults. */
export type { AdminOrderListQuery } from './admin/admin';
/** One row of the admin orders list. */
export { adminOrderListItemSchema } from './admin/admin';
/** Type of one row of the admin orders list. */
export type { AdminOrderListItem } from './admin/admin';
/** Answer of the admin orders list. */
export { adminOrderListResponseSchema } from './admin/admin';
/** Who an admin screen shows for a customer: the ID, the name and the email. */
export type { AdminPerson } from './admin/admin';
/** Type of the admin orders list answer. */
export type { AdminOrderListResponse } from './admin/admin';
/** One payment attempt as an admin sees it, with the provider details. */
export { adminPaymentAttemptSchema } from './admin/admin';
/** Type of one payment attempt for admins. */
export type { AdminPaymentAttempt } from './admin/admin';
/** One audit row as an admin sees it. The actor carries a readable label when one is known. */
export { adminAuditEntrySchema } from './admin/admin';
/** Type of one audit row for admins. */
export type { AdminAuditEntry } from './admin/admin';
/** Everything about one order for an admin: lines and totals, payment attempts, refund and the full timeline. */
export { adminOrderDetailSchema } from './admin/admin';
/** Type of the admin order detail. */
export type { AdminOrderDetail } from './admin/admin';
/** The columns the transactions list can sort by. */
export { ADMIN_TRANSACTION_SORTS } from './admin/admin';
/** One sort column of the transactions list. */
export type { AdminTransactionSort } from './admin/admin';
/** Query of the transactions page: filters by outcome, currency and date, a search by order, a sort and a page. */
export { adminTransactionListQuerySchema } from './admin/admin';
/** Type of the transactions query, after defaults. */
export type { AdminTransactionListQuery } from './admin/admin';
/** Answer of the transactions list. */
export { adminTransactionListResponseSchema } from './admin/admin';
/** Type of the transactions list answer. */
export type { AdminTransactionListResponse } from './admin/admin';
/** The columns the failed emails list can sort by. */
export { ADMIN_EMAIL_SORTS } from './admin/admin';
/** One sort column of the failed emails list. */
export type { AdminEmailSort } from './admin/admin';
/** Query of the failed emails page: an optional type filter, a sort and a page. */
export { adminEmailListQuerySchema } from './admin/admin';
/** Type of the failed emails query, after defaults. */
export type { AdminEmailListQuery } from './admin/admin';
/** One failed email: the outbox row without its rendered body. */
export { adminFailedEmailSchema } from './admin/admin';
/** Type of one failed email. */
export type { AdminFailedEmail } from './admin/admin';
/** Answer of the failed emails list. */
export { adminEmailListResponseSchema } from './admin/admin';
/** Type of the failed emails answer. */
export type { AdminEmailListResponse } from './admin/admin';
/** Answer of a retry: the row after it went back to `pending`. */
export { adminEmailRetryResponseSchema } from './admin/admin';
/** Type of the retry answer. */
export type { AdminEmailRetryResponse } from './admin/admin';
/** Query of the audit log page: filters by category, actor, target and date, the sort direction (by time) and a page. */
export { adminAuditListQuerySchema } from './admin/admin';
/** Type of the audit log query, after defaults. */
export type { AdminAuditListQuery } from './admin/admin';
/** Answer of the audit log list. */
export { adminAuditListResponseSchema } from './admin/admin';
/** Type of the audit log answer. */
export type { AdminAuditListResponse } from './admin/admin';
/** Stable error codes of the admin customer edit. */
export { ADMIN_CUSTOMER_ERROR_CODES } from './admin/admin-shop';
/** One error code of the admin customer edit. */
export type { AdminCustomerErrorCode } from './admin/admin-shop';
/** The columns the customers list can sort by. */
export { ADMIN_CUSTOMER_SORTS } from './admin/admin-shop';
/** One sort column of the customers list. */
export type { AdminCustomerSort } from './admin/admin-shop';
/** Query of the customers page: a search by name or email, filters by country and currency, a sort and a page. */
export { adminCustomerListQuerySchema } from './admin/admin-shop';
/** Type of the customers query, after defaults. */
export type { AdminCustomerListQuery } from './admin/admin-shop';
/** A customer as an admin sees it. `hasPendingOrder` is why country and currency may be locked. */
export { adminCustomerSchema } from './admin/admin-shop';
/** Type of a customer for admins. */
export type { AdminCustomer } from './admin/admin-shop';
/** Answer of the customers list. */
export { adminCustomerListResponseSchema } from './admin/admin-shop';
/** Type of the customers list answer. */
export type { AdminCustomerListResponse } from './admin/admin-shop';
/** Body of a customer edit: name, email, delivery country and currency, any of them. */
export { updateCustomerRequestSchema } from './admin/admin-shop';
/** Type of the customer edit body. */
export type { UpdateCustomerRequest } from './admin/admin-shop';
/** Answer of a customer read or edit. */
export { adminCustomerResponseSchema } from './admin/admin-shop';
/** Type of the customer answer. */
export type { AdminCustomerResponse } from './admin/admin-shop';
/** The columns the products list can sort by. */
export { ADMIN_PRODUCT_SORTS } from './admin/admin-shop';
/** One sort column of the products list. */
export type { AdminProductSort } from './admin/admin-shop';
/** The category filter of the products list: a category, or `none` for products with no category. */
export { ADMIN_PRODUCT_CATEGORY_FILTERS } from './admin/admin-shop';
/** Query of the products page: a search by name, a category filter, a stock filter, a sort and a page. */
export { adminProductListQuerySchema } from './admin/admin-shop';
/** Type of the products query, after defaults. */
export type { AdminProductListQuery } from './admin/admin-shop';
/** A product as an admin sees it. `inStock` is what can still be sold: units held by pending orders are already taken out of it. `heldByPendingOrders` only shows how many those are. / */
export { adminProductSchema } from './admin/admin-shop';
/** Type of a product for admins. */
export type { AdminProduct } from './admin/admin-shop';
/** Answer of the products list. */
export { adminProductListResponseSchema } from './admin/admin-shop';
/** Type of the products list answer. */
export type { AdminProductListResponse } from './admin/admin-shop';
/** Largest stock an admin may set. */
export { MAX_PRODUCT_STOCK } from './admin/admin-shop';
/** Body of a product edit, any of: name, description, category, prices (`null` removes a price, so the product is not sold in that currency), the absolute stock, and `allowSellingWhenOutOfStock`. / */
export { updateProductRequestSchema } from './admin/admin-shop';
/** Type of the product edit body. */
export type { UpdateProductRequest } from './admin/admin-shop';
/** Answer of a product read or edit. */
export { adminProductResponseSchema } from './admin/admin-shop';
/** Type of the product answer. */
export type { AdminProductResponse } from './admin/admin-shop';
/** Stable error codes of the admin coupon actions. */
export { ADMIN_COUPON_ERROR_CODES } from './admin/admin-shop';
/** One error code of the admin coupon actions. */
export type { AdminCouponErrorCode } from './admin/admin-shop';
/** The columns the coupons list can sort by. */
export { ADMIN_COUPON_SORTS } from './admin/admin-shop';
/** One sort column of the coupons list. */
export type { AdminCouponSort } from './admin/admin-shop';
/** Query of the coupons page: a search by code, an active or expired filter, a sort and a page. */
export { adminCouponListQuerySchema } from './admin/admin-shop';
/** Type of the coupons query, after defaults. */
export type { AdminCouponListQuery } from './admin/admin-shop';
/** A coupon as an admin sees it, with how many customers hold it and how its redemptions stand. */
export { adminCouponSchema } from './admin/admin-shop';
/** Type of a coupon for admins. */
export type { AdminCoupon } from './admin/admin-shop';
/** Answer of the coupons list. */
export { adminCouponListResponseSchema } from './admin/admin-shop';
/** Type of the coupons list answer. */
export type { AdminCouponListResponse } from './admin/admin-shop';
/** Body of a coupon create: a code (kept upper case), the percentage, and optionally a category, an expiry and a redemption limit. */
export { createCouponRequestSchema } from './admin/admin-shop';
/** Type of the coupon create body, after defaults. */
export type { CreateCouponRequest } from './admin/admin-shop';
/** Most customers one assign request may name. */
export { MAX_COUPON_ASSIGN_BATCH } from './admin/admin-shop';
/** Body of a coupon assignment: the emails of the customers who may use it. */
export { assignCouponRequestSchema } from './admin/admin-shop';
/** Type of the coupon assignment body. */
export type { AssignCouponRequest } from './admin/admin-shop';
/** One use of a coupon, with who and which order. */
export { adminCouponRedemptionSchema } from './admin/admin-shop';
/** Type of one coupon redemption for admins. */
export type { AdminCouponRedemption } from './admin/admin-shop';
/** A coupon with the customers who hold it. */
export { adminCouponDetailSchema } from './admin/admin-shop';
/** Type of a coupon detail. */
export type { AdminCouponDetail } from './admin/admin-shop';
/** Query of the redemptions of one coupon: the cursor members. */
export { adminCouponRedemptionListQuerySchema } from './admin/admin-shop';
/** Type of the coupon redemptions query, after defaults. */
export type { AdminCouponRedemptionListQuery } from './admin/admin-shop';
/** Answer of the redemptions of one coupon, newest first. */
export { adminCouponRedemptionListResponseSchema } from './admin/admin-shop';
/** Type of the coupon redemptions answer. */
export type { AdminCouponRedemptionListResponse } from './admin/admin-shop';
/** How many holders a coupon detail lists at most. */
export { COUPON_DETAIL_CUSTOMER_LIMIT } from './admin/admin-shop';
/** Stable error codes of the admin product edit. */
export { ADMIN_PRODUCT_ERROR_CODES } from './admin/admin-shop';
/** One error code of the admin product edit. */
export type { AdminProductErrorCode } from './admin/admin-shop';
