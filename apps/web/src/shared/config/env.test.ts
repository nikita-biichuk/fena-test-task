import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('defaults the API URL to the local api', () => {
    expect(parseEnv({})).toEqual({ apiUrl: 'http://localhost:8888/api' });
  });

  it('accepts a path or an http(s) URL and drops a trailing slash', () => {
    expect(parseEnv({ VITE_API_URL: '/backend/' }).apiUrl).toBe('/backend');
    expect(parseEnv({ VITE_API_URL: 'https://api.example.com/api' }).apiUrl).toBe(
      'https://api.example.com/api',
    );
  });

  it('ignores variables it does not read', () => {
    expect(parseEnv({ MODE: 'test', VITE_OTHER: 'x' })).toEqual({
      apiUrl: 'http://localhost:8888/api',
    });
  });

  it('names an invalid variable', () => {
    expect(() => parseEnv({ VITE_API_URL: 'api' })).toThrow(/VITE_API_URL must be a path/);
  });
});
