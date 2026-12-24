/** @jest-environment node */
import { POST } from '@/app/api/region-waitlist/route';
import { NextRequest } from 'next/server';
import { checkRateLimit } from '@/lib/rateLimit';

const mockRedisSet = jest.fn();

jest.mock('@upstash/redis', () => ({
  Redis: jest.fn().mockImplementation(() => ({ set: mockRedisSet })),
}));
jest.mock('@/lib/rateLimit', () => ({
  checkRateLimit: jest.fn().mockResolvedValue({ limited: false }),
  getClientIp: jest.fn().mockReturnValue('127.0.0.1'),
}));

function request(body: unknown) {
  return new NextRequest('http://localhost:3000/api/region-waitlist', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/region-waitlist', () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    mockRedisSet.mockReset();
    (checkRateLimit as jest.Mock).mockResolvedValue({ limited: false });
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
  });

  afterAll(() => {
    if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = originalUrl;
    if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
  });

  it('rejects malformed email before touching Redis', async () => {
    const response = await POST(request({ email: 'bad-email', region: 'West Africa' }));
    expect(response.status).toBe(400);
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it('returns 503 without claiming success when Redis is not configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    const response = await POST(request({ email: 'player@example.com', region: 'West Africa' }));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toMatch(/not configured/i);
  });

  it('stores a normalized email and region with a one-year expiry', async () => {
    mockRedisSet.mockResolvedValue('OK');
    const response = await POST(request({ email: ' Player@Example.com ', region: ' West Africa ' }));
    expect(response.status).toBe(201);
    expect(mockRedisSet).toHaveBeenCalledWith(
      expect.stringMatching(/^scoutoff:region-waitlist:[a-f0-9]{64}$/),
      expect.stringContaining('"email":"player@example.com"'),
      { nx: true, ex: 60 * 60 * 24 * 365 },
    );
  });

  it('does not disclose whether the email was already registered', async () => {
    mockRedisSet.mockResolvedValue(null);
    const response = await POST(request({ email: 'player@example.com', region: 'West Africa' }));
    expect(response.status).toBe(200);
    expect((await response.json()).message).toMatch(/if this email has not already joined/i);
  });

  it('returns 429 with Retry-After when rate limited', async () => {
    (checkRateLimit as jest.Mock).mockResolvedValueOnce({
      limited: true,
      retryAfterSec: 120,
    });
    const response = await POST(request({ email: 'player@example.com', region: 'West Africa' }));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('120');
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it('defaults Retry-After to one hour when omitted', async () => {
    (checkRateLimit as jest.Mock).mockResolvedValueOnce({ limited: true });
    const response = await POST(request({ email: 'player@example.com', region: 'West Africa' }));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('3600');
  });

  it('rejects invalid JSON bodies', async () => {
    const response = await POST(
      new NextRequest('http://localhost:3000/api/region-waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{invalid',
      }),
    );
    expect(response.status).toBe(400);
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it('rejects non-object and non-string field bodies', async () => {
    for (const body of [null, 'not-an-object', 42]) {
      const response = await POST(request(body));
      expect(response.status).toBe(400);
    }
    for (const body of [
      { region: 'West Africa' },
      { email: 'player@example.com', region: 123 },
    ]) {
      const response = await POST(request(body));
      expect(response.status).toBe(400);
    }
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it('rejects overly long emails', async () => {
    const response = await POST(
      request({ email: `${'a'.repeat(250)}@example.com`, region: 'West Africa' }),
    );
    expect(response.status).toBe(400);
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it('rejects empty or overly long regions', async () => {
    for (const region of ['', '   ', 'x'.repeat(101)]) {
      const response = await POST(request({ email: 'player@example.com', region }));
      expect(response.status).toBe(400);
    }
    expect(mockRedisSet).not.toHaveBeenCalled();
  });

  it('returns 503 when the Redis token is not configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const response = await POST(request({ email: 'player@example.com', region: 'West Africa' }));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toMatch(/not configured/i);
  });

  it('returns 503 when Redis fails', async () => {
    mockRedisSet.mockRejectedValue(new Error('redis unavailable'));
    const response = await POST(request({ email: 'player@example.com', region: 'West Africa' }));
    expect(response.status).toBe(503);
    expect(mockRedisSet).toHaveBeenCalledTimes(1);
  });
});
