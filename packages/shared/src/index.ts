// Public entry of shared. Both the backend and the web app import only from here.
/** Placeholder contract kept for the web shell. */
export { appInfoSchema } from './app-info';
/** Type of the placeholder contract. */
export type { AppInfo } from './app-info';
/** Product name shared by the backend and the web app. */
export { APP_NAME } from './app-info';

/** Stable machine readable error codes. */
export { ERROR_CODES } from './problem';
/** One of the stable error codes. */
export type { ErrorCode } from './problem';
/** Schema of one failed field inside a validation problem. */
export { problemFieldErrorSchema } from './problem';
/** RFC 9457 problem details schema, the one shape of every failed response. */
export { problemDetailsSchema } from './problem';
/** Type of a problem details body. */
export type { ProblemDetails } from './problem';
/** Type of one failed field inside a validation problem. */
export type { ProblemFieldError } from './problem';

/** Audit categories. */
export { AUDIT_CATEGORIES } from './audit';
/** One audit category. */
export type { AuditCategory } from './audit';
/** Audit outcomes. */
export { AUDIT_OUTCOMES } from './audit';
/** One audit outcome. */
export type { AuditOutcome } from './audit';
/** Audit actor types. */
export { AUDIT_ACTOR_TYPES } from './audit';
/** One audit actor type. */
export type { AuditActorType } from './audit';
/** Audit target types. */
export { AUDIT_TARGET_TYPES } from './audit';
/** One audit target type. */
export type { AuditTargetType } from './audit';
/** Every audited action mapped to its category. */
export { AUDIT_ACTION_CATEGORY } from './audit';
/** A typed audit action. */
export type { AuditAction } from './audit';
/** Every audit action as a list. */
export { AUDIT_ACTIONS } from './audit';
/** Schema of audit metadata. */
export { auditMetadataSchema } from './audit';
/** Type of audit metadata. */
export type { AuditMetadata } from './audit';

/** Zod schema of every runtime setting, with its bounds. */
export { settingSchemas } from './settings';
/** Every setting key. */
export { SETTING_KEYS } from './settings';
/** Default values the seed inserts. */
export { SETTING_DEFAULTS } from './settings';
/** Type guard for a setting key. */
export { isSettingKey } from './settings';
/** Name of a runtime setting. */
export type { SettingKey } from './settings';
/** Value type of one setting. */
export type { SettingValue } from './settings';
/** Type of all settings together. */
export type { Settings } from './settings';

/** Names of every queue. */
export { QUEUE_NAMES } from './queues';
/** Queues a worker can consume. */
export { CONSUMER_QUEUES } from './queues';
/** Name of a queue a worker can consume. */
export type { ConsumerQueue } from './queues';

/** Delivery countries orders support. */
export { COUNTRIES } from './customer';
/** Order currencies. */
export { CURRENCIES } from './customer';
/** Schema of a customer. */
export { customerSchema } from './customer';
/** Country code of a customer. */
export type { Country } from './customer';
/** Currency code of a customer. */
export type { Currency } from './customer';
/** Type of a customer. */
export type { Customer } from './customer';
/** Trims and lower cases an email the way it is stored. */
export { normalizeEmail } from './customer';

/** Product categories. */
export { PRODUCT_CATEGORIES } from './product';
/** Schema of a price list. */
export { priceListSchema } from './product';
/** Schema of a product. */
export { productSchema } from './product';
/** One product category. */
export type { ProductCategory } from './product';
/** Type of a price list. */
export type { PriceList } from './product';
/** Type of a product. */
export type { Product } from './product';

/** Every email type. */
export { EMAIL_TYPES } from './email';
/** Variable list and default wording of every email type. */
export { EMAIL_TEMPLATE_DEFINITIONS } from './email';
/** Type guard for an email type. */
export { isEmailType } from './email';
/** Names of the variables a template text uses. */
export { extractTemplateVariables } from './email';
/** Replaces the variables of a template text, using the same placeholder rule as validation. */
export { replaceTemplateVariables } from './email';
/** Checks a template against its email type's declared variables. */
export { validateEmailTemplate } from './email';
/** Schema of the editable part of a template. */
export { emailTemplateInputSchema } from './email';
/** Template schema for one email type, rejecting undeclared and missing variables. */
export { emailTemplateSchemaFor } from './email';
/** One email type. */
export type { EmailType } from './email';
/** A variable a template may use. */
export type { EmailVariable } from './email';
/** Fixed facts about one email type. */
export type { EmailTemplateDefinition } from './email';
/** One problem found in a template. */
export type { TemplateIssue } from './email';
/** Type of the editable part of a template. */
export type { EmailTemplateInput } from './email';
/** Minutes a login link stays valid. */
export { LOGIN_LINK_TTL_MINUTES } from './auth';
/** Days a session lasts after its last use. */
export { SESSION_TTL_DAYS } from './auth';
/** The kinds of people who log in. */
export { AUTH_KINDS } from './auth';
/** The web page a login link opens, per kind of login. */
export { LOGIN_VERIFY_PATHS } from './auth';
/** Error codes of a refused login link. */
export { LOGIN_LINK_ERROR_CODES } from './auth';
/** True for a path inside this site that is safe to redirect to after login. */
export { isSafeRedirectPath } from './auth';
/** True for a well formed UUID. */
export { isUuid } from './auth';
/** Schema of a login link request. */
export { loginLinkRequestSchema } from './auth';
/** Schema of the login link answer. */
export { loginLinkResponseSchema } from './auth';
/** Schema that trades a login token for a session. */
export { createSessionRequestSchema } from './auth';
/** Schema of the logged in customer. */
export { customerSessionUserSchema } from './auth';
/** Schema of the logged in admin. */
export { adminSessionUserSchema } from './auth';
/** Schema of whoever owns the current session. */
export { sessionUserSchema } from './auth';
/** Schema of the `GET /api/auth/me` answer. */
export { meResponseSchema } from './auth';
/** One kind of login: customer or admin. */
export type { AuthKind } from './auth';
/** One reason a login link was refused. */
export type { LoginLinkErrorCode } from './auth';
/** Type of a login link request. */
export type { LoginLinkRequest } from './auth';
/** Type of the login link answer. */
export type { LoginLinkResponse } from './auth';
/** Type of the create session request. */
export type { CreateSessionRequest } from './auth';
/** Type of the logged in customer. */
export type { CustomerSessionUser } from './auth';
/** Type of the logged in admin. */
export type { AdminSessionUser } from './auth';
/** Type of whoever owns the current session. */
export type { SessionUser } from './auth';
/** Type of the `me` answer. */
export type { MeResponse } from './auth';

/** The currency each delivery country pays in. */
export { CURRENCY_BY_COUNTRY } from './money';
/** Integer `amount * numerator / denominator` rounded half up, exact for large values. */
export { mulDivHalfUp } from './money';
/** VAT on a net amount in minor units, rounded half up. */
export { vatOf } from './money';
/** A net amount with its VAT added, rounded half up. */
export { addVat } from './money';
/** The price of a price list in one currency, or `null` when not sold there. */
export { priceIn } from './money';
/** Formats minor units for display, such as `£129.00`. */
export { formatMoney } from './money';
/** How a product's stock reads on the shop. */
export { STOCK_STATUSES } from './catalog';
/** Why a product cannot be added to the cart. */
export { UNAVAILABLE_REASONS } from './catalog';
/** Schema of a product in the shop list, with its VAT inclusive unit price. */
export { productListItemSchema } from './catalog';
/** Schema of the product list query: the picked country, GB by default. */
export { productListQuerySchema } from './catalog';
/** Schema of the shop product list answer. */
export { productListResponseSchema } from './catalog';
/** One stock status. */
export type { StockStatus } from './catalog';
/** One reason a product is unavailable. */
export type { UnavailableReason } from './catalog';
/** Type of a product in the shop list. */
export type { ProductListItem } from './catalog';
/** Type of the shop product list answer. */
export type { ProductListResponse } from './catalog';
/** Payment statuses of an order: pending, paid, expired, refunded. */
export { ORDER_PAYMENT_STATUSES } from './order';
/** Most distinct products one order may hold. */
export { MAX_ORDER_LINES } from './order';
/** Header that carries the private order token. */
export { ORDER_TOKEN_HEADER } from './order';
/** Stable error codes of the ordering flow. */
export { ORDER_ERROR_CODES } from './order';
/** Error codes that say why a coupon was refused. */
export { COUPON_ERROR_CODES } from './order';
/** Schema of one cart line sent to the API (no prices). */
export { orderItemInputSchema } from './order';
/** Schema of the checkout email lookup body. */
export { customerLookupRequestSchema } from './order';
/** Schema of the checkout email lookup answer. */
export { customerLookupResponseSchema } from './order';
/** Schema of the quote request. */
export { quoteRequestSchema } from './order';
/** Schema of the place order request, with the confirmed fingerprint. */
export { placeOrderRequestSchema } from './order';
/** Schema of one priced line. */
export { pricedLineSchema } from './order';
/** Schema of subtotal, discount, net, VAT and total. */
export { orderTotalsSchema } from './order';
/** Schema of the coupon an order used. */
export { appliedCouponSchema } from './order';
/** Schema of a priced cart with its fingerprint. */
export { quoteSchema } from './order';
/** Schema of a stored order with its snapshots. */
export { orderSchema } from './order';
/** Schema of the place order answer. */
export { placeOrderResponseSchema } from './order';
/** Schema of one row of My orders. */
export { orderSummarySchema } from './order';
/** Schema of the My orders answer. */
export { orderListResponseSchema } from './order';
/** One payment status of an order. */
export type { OrderPaymentStatus } from './order';
/** One error code of the ordering flow. */
export type { OrderErrorCode } from './order';
/** One reason a coupon was refused. */
export type { CouponErrorCode } from './order';
/** Type of one cart line sent to the API. */
export type { OrderItemInput } from './order';
/** Type of the checkout email lookup body. */
export type { CustomerLookupRequest } from './order';
/** Type of the checkout email lookup answer. */
export type { CustomerLookupResponse } from './order';
/** Type of the quote request. */
export type { QuoteRequest } from './order';
/** Type of the place order request. */
export type { PlaceOrderRequest } from './order';
/** Type of one priced line. */
export type { PricedLine } from './order';
/** Type of the order totals. */
export type { OrderTotals } from './order';
/** Type of the coupon an order used. */
export type { AppliedCoupon } from './order';
/** Type of a quote. */
export type { Quote } from './order';
/** Type of an order. */
export type { Order } from './order';
/** Type of the place order answer. */
export type { PlaceOrderResponse } from './order';
/** Type of one row of My orders. */
export type { OrderSummary } from './order';
/** Type of the My orders answer. */
export type { OrderListResponse } from './order';
/** Redemption statuses of a coupon: reserved, consumed, released. */
export { COUPON_REDEMPTION_STATUSES } from './order';
/** One coupon redemption status. */
export type { CouponRedemptionStatus } from './order';
/** Schema of the cart the browser keeps (product and quantity only). */
export { cartLinesSchema } from './order';

/** How a payment attempt ended. */
export { PAYMENT_OUTCOMES } from './payment';
/** Why the mock provider can decline a payment. */
export { PAYMENT_FAILURE_REASONS } from './payment';
/** On screen names of the payment failure reasons. */
export { PAYMENT_FAILURE_LABELS } from './payment';
/** The results the simulated pay buttons can ask for. */
export { SIMULATED_PAYMENT_RESULTS } from './payment';
/** Name of the header that carries a pay request's idempotency key. */
export { IDEMPOTENCY_KEY_HEADER } from './payment';
/** The shape an idempotency key must have. */
export { IDEMPOTENCY_KEY_PATTERN } from './payment';
/** Stable error codes of the payment flow. */
export { PAYMENT_ERROR_CODES } from './payment';
/** Schema of the pay request body. */
export { payOrderRequestSchema } from './payment';
/** Schema of the pay answer. */
export { payOrderResponseSchema } from './payment';
/** Schema of one payment attempt in My payments. */
export { paymentAttemptSchema } from './payment';
/** Schema of the My payments answer. */
export { paymentListResponseSchema } from './payment';
/** Kinds of order timeline entries. */
export { ORDER_TIMELINE_KINDS } from './payment';
/** Schema of one order timeline entry (strict: time, label, attempt outcome and reason only). */
export { orderTimelineEntrySchema } from './payment';
/** Schema of the order timeline answer. */
export { orderTimelineResponseSchema } from './payment';
/** Reasons a reorder leaves a line out. */
export { REORDER_REMOVED_REASONS } from './payment';
/** Schema of one change a reorder made. */
export { reorderChangeSchema } from './payment';
/** Schema of the reorder answer. */
export { reorderResponseSchema } from './payment';
/** One payment attempt outcome. */
export type { PaymentOutcome } from './payment';
/** One payment failure reason. */
export type { PaymentFailureReason } from './payment';
/** One error code of the payment flow. */
export type { PaymentErrorCode } from './payment';
/** Type of the pay request body. */
export type { PayOrderRequest } from './payment';
/** Type of the pay answer. */
export type { PayOrderResponse } from './payment';
/** Type of one payment attempt. */
export type { PaymentAttempt } from './payment';
/** Type of the My payments answer. */
export type { PaymentListResponse } from './payment';
/** One kind of order timeline entry. */
export type { OrderTimelineKind } from './payment';
/** Type of one order timeline entry. */
export type { OrderTimelineEntry } from './payment';
/** Type of the order timeline answer. */
export type { OrderTimelineResponse } from './payment';
/** One reason a reorder left a line out. */
export type { ReorderRemovedReason } from './payment';
/** Type of one change a reorder made. */
export type { ReorderChange } from './payment';
/** Type of the reorder answer. */
export type { ReorderResponse } from './payment';
/** A short, readable order number (first 8 characters of the ID). */
export { orderReference } from './order';
/** Minor units as plain two place decimal text, such as `129.00`. */
export { formatMinorAmount } from './money';

/** Every refund status: requested, approved, rejected, processing, refunded, refund_failed. */
export { REFUND_STATUSES } from './refund';
/** The refund statuses a customer sees (a failed attempt reads as processing). */
export { CUSTOMER_REFUND_STATUSES } from './refund';
/** The outcomes the admin simulation buttons can ask for. */
export { REFUND_SIMULATED_OUTCOMES } from './refund';
/** Why the mock provider can fail a refund. */
export { REFUND_FAILURE_REASONS } from './refund';
/** On screen names of the refund failure reasons. */
export { REFUND_FAILURE_LABELS } from './refund';
/** Longest rejection reason an admin may write. */
export { REFUND_REASON_MAX_LENGTH } from './refund';
/** Stable error codes of the refund flow. */
export { REFUND_ERROR_CODES } from './refund';
/** Schema of the refund request body (empty: always the full total). */
export { requestRefundBodySchema } from './refund';
/** Schema of the rejection body with its required reason. */
export { rejectRefundRequestSchema } from './refund';
/** Schema of the simulate refund body. */
export { simulateRefundRequestSchema } from './refund';
/** Schema of a refund as its customer sees it. */
export { customerRefundSchema } from './refund';
/** Schema of the refund request answer. */
export { refundResponseSchema } from './refund';
/** Schema of the answer for the refund of one order. */
export { orderRefundResponseSchema } from './refund';
/** Schema of the customer's refund requests answer. */
export { refundListResponseSchema } from './refund';
/** Schema of a refund in the admin queue. */
export { adminRefundSchema } from './refund';
/** The values of the admin queue filter: open, or one status. */
export { ADMIN_REFUND_FILTERS } from './refund';
/** Largest page of the admin refunds queue. */
export { ADMIN_REFUND_MAX_PAGE_SIZE } from './refund';
/** Schema of the admin queue query (filter and page). */
export { adminRefundListQuerySchema } from './refund';
/** Schema of the admin queue answer. */
export { adminRefundListResponseSchema } from './refund';
/** Schema of the answer of an admin action on a refund. */
export { adminRefundResponseSchema } from './refund';
/** One refund status. */
export type { RefundStatus } from './refund';
/** One refund status as a customer sees it. */
export type { CustomerRefundStatus } from './refund';
/** One simulated refund outcome. */
export type { RefundSimulatedOutcome } from './refund';
/** One reason a refund attempt failed. */
export type { RefundFailureReason } from './refund';
/** One error code of the refund flow. */
export type { RefundErrorCode } from './refund';
/** Type of the rejection body. */
export type { RejectRefundRequest } from './refund';
/** Type of the simulate refund body. */
export type { SimulateRefundRequest } from './refund';
/** Type of a refund as its customer sees it. */
export type { CustomerRefund } from './refund';
/** Type of the refund request answer. */
export type { RefundResponse } from './refund';
/** Type of the answer for the refund of one order. */
export type { OrderRefundResponse } from './refund';
/** Type of the customer's refund requests answer. */
export type { RefundListResponse } from './refund';
/** Type of a refund in the admin queue. */
export type { AdminRefund } from './refund';
/** One value of the admin queue filter. */
export type { AdminRefundFilter } from './refund';
/** Type of the admin queue query. */
export type { AdminRefundListQuery } from './refund';
/** Type of the admin queue answer. */
export type { AdminRefundListResponse } from './refund';
/** Type of the answer of an admin action on a refund. */
export type { AdminRefundResponse } from './refund';
