import { LIST_DEFAULT_LIMIT } from '@fena-test-task/shared';

/** The page sizes the "Rows per page" select offers; the API itself takes 1 to 100. */
export const PAGE_SIZES = [10, LIST_DEFAULT_LIMIT, 50] as const;
