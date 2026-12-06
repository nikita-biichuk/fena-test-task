export const accountKeys = {
  all: ['account'] as const,
  profile: () => [...accountKeys.all, 'profile'] as const,
  overview: () => [...accountKeys.all, 'overview'] as const,
};
