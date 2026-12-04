/** Base path of the API. The dev server proxies it, so browser and API share one origin. */
export const apiBaseUrl: string = import.meta.env.VITE_API_BASE_URL ?? '/api';

/** Where Bull Board is served by the API, behind the admin guard. It is a page of the API, so it is a plain link. */
export const queuesBoardUrl: string = `${apiBaseUrl}/admin/queues/`;
