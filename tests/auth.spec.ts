import { expect, test, type APIRequestContext } from '@playwright/test';

// Публичная демонстрационная учётная запись из документации DummyJSON.
const demoUser = { username: 'emilys', password: 'emilyspass' };

type Tokens = {
  accessToken: string;
  refreshToken: string;
};

type Login = Tokens & {
  id: number;
  username: string;
};

async function login(request: APIRequestContext): Promise<Login> {
  const response = await request.post('/auth/login', { data: demoUser });
  expect(response.status(), 'POST /auth/login').toBe(200);
  return response.json();
}

test.describe('Авторизация', () => {
  test('вход возвращает пользователя и оба токена', async ({ request }) => {
    const session = await login(request);

    expect(session.username).toBe(demoUser.username);
    expect(session.id).toBeGreaterThan(0);
    expect(session.accessToken).toMatch(/\S/);
    expect(session.refreshToken).toMatch(/\S/);
  });

  test('неверный пароль отклоняется', async ({ request }) => {
    const response = await request.post('/auth/login', {
      data: { ...demoUser, password: 'incorrect-demo-password' },
    });

    expect(response.status()).toBe(400);
  });

  test('профиль доступен по Bearer-токену', async ({ request, playwright, baseURL }) => {
    const session = await login(request);
    const client = await playwright.request.newContext({ baseURL });

    try {
      const response = await client.get('/auth/me', {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });

      expect(response.status()).toBe(200);
      const { id, username } = await response.json();
      expect({ id, username }).toEqual({ id: session.id, username: demoUser.username });
    } finally {
      await client.dispose();
    }
  });

  test('без авторизации профиль возвращает 401', async ({ request }) => {
    const response = await request.get('/auth/me');

    expect(response.status()).toBe(401);
  });

  test('refresh-токен выдаёт токены для той же учётной записи', async ({
    request,
    playwright,
    baseURL,
  }) => {
    const session = await login(request);
    const refreshClient = await playwright.request.newContext({ baseURL });
    const profileClient = await playwright.request.newContext({ baseURL });

    try {
      const refreshResponse = await refreshClient.post('/auth/refresh', {
        data: { refreshToken: session.refreshToken },
      });

      expect(refreshResponse.status()).toBe(200);

      const refreshed: Tokens = await refreshResponse.json();

      expect(refreshed.accessToken).toMatch(/\S/);
      expect(refreshed.refreshToken).toMatch(/\S/);

      const profileResponse = await profileClient.get('/auth/me', {
        headers: { Authorization: `Bearer ${refreshed.accessToken}` },
      });

      expect(profileResponse.status()).toBe(200);
      const { id, username } = await profileResponse.json();
      expect({ id, username }).toEqual({ id: session.id, username: demoUser.username });
    } finally {
      await Promise.all([refreshClient.dispose(), profileClient.dispose()]);
    }
  });
});
