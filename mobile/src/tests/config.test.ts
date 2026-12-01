import { devHost, normalizeBaseUrl } from '@/config';

describe('normalizeBaseUrl', () => {
  it('uses EXPO_PUBLIC_API_URL when it is a real address', () => {
    expect(normalizeBaseUrl('https://games.example.com/', 'android')).toBe(
      'https://games.example.com',
    );
    expect(normalizeBaseUrl('http://192.168.1.20:8000', 'android')).toBe(
      'http://192.168.1.20:8000',
    );
    expect(normalizeBaseUrl(' http://192.168.1.20:8000/api// ', 'ios')).toBe(
      'http://192.168.1.20:8000/api',
    );
  });

  it('points loopback addresses at the development computer on each platform', () => {
    expect(normalizeBaseUrl('http://localhost:8000', 'android')).toBe('http://10.0.2.2:8000');
    expect(normalizeBaseUrl('http://127.0.0.1:8000/', 'android')).toBe('http://10.0.2.2:8000');
    expect(normalizeBaseUrl('https://LOCALHOST', 'android')).toBe('https://10.0.2.2');
    expect(normalizeBaseUrl('http://[::1]:9000', 'android')).toBe('http://10.0.2.2:9000');
    expect(normalizeBaseUrl('http://localhost:8000', 'ios')).toBe('http://127.0.0.1:8000');
    expect(normalizeBaseUrl('http://localhost:8000', 'web')).toBe('http://localhost:8000');
  });

  it('does not mistake hosts that only start like localhost', () => {
    expect(normalizeBaseUrl('http://localhost.example.com', 'android')).toBe(
      'http://localhost.example.com',
    );
  });

  it('falls back to the development server when unset', () => {
    expect(normalizeBaseUrl(undefined, 'android')).toBe('http://10.0.2.2:8000');
    expect(normalizeBaseUrl('  ', 'ios')).toBe('http://127.0.0.1:8000');
    expect(normalizeBaseUrl(undefined, 'web')).toBe('http://localhost:8000');
    expect(devHost('windows')).toBe('localhost');
  });
});
