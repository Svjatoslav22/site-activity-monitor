import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const originalSecret = process.env.JWT_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  it('падає при старті, якщо JWT_SECRET не задано', () => {
    delete process.env.JWT_SECRET;
    const config = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;

    expect(() => new JwtStrategy(config)).toThrow('JWT_SECRET');
  });

  it('ініціалізується, якщо JWT_SECRET задано у ConfigService', () => {
    const config = {
      get: jest.fn().mockReturnValue('super-strong-test-secret'),
    } as unknown as ConfigService;

    expect(() => new JwtStrategy(config)).not.toThrow();
  });
});
