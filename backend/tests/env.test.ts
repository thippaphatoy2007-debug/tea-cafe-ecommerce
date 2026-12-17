import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEnv } from '../src/config/env';

test('loadEnv parses valid environment configuration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    PORT: '4100',
    DB_HOST: '127.0.0.1',
    DB_PORT: '3306',
    DB_USER: 'root',
    DB_PASSWORD: '',
    DB_NAME: 'tea_cafe_db',
    JWT_SECRET: 'test-secret-that-is-at-least-32-characters-long',
    CORS_ORIGIN: 'http://localhost:8081',
  });

  assert.equal(env.NODE_ENV, 'test');
  assert.equal(env.PORT, 4100);
  assert.equal(env.DB_NAME, 'tea_cafe_db');
});

test('loadEnv throws when JWT_SECRET is missing', () => {
  assert.throws(() => {
    loadEnv({
      NODE_ENV: 'development',
      PORT: '4000',
      JWT_SECRET: '',
    });
  }, /Missing JWT_SECRET/);
});
