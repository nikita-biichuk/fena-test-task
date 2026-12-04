/** Base path of the API. The dev server proxies it, so browser and API share one origin. */
export const apiBaseUrl: string = import.meta.env.VITE_API_BASE_URL ?? '/api';
