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
