import { expect, test } from '@playwright/test';

type Product = {
  id: number;
  title: string;
  price: number;
  category: string;
};

type ProductList = {
  products: Product[];
  total: number;
  skip: number;
  limit: number;
};

test.describe('Товары', () => {
  test('список товаров разбит на страницы', async ({ request }) => {
    const limit = 3;
    const firstResponse = await request.get('/products', { params: { limit, skip: 0 } });
    const secondResponse = await request.get('/products', { params: { limit, skip: limit } });

    expect(firstResponse.status()).toBe(200);
    expect(secondResponse.status()).toBe(200);

    const firstPage: ProductList = await firstResponse.json();
    const secondPage: ProductList = await secondResponse.json();

    expect(firstPage).toMatchObject({ skip: 0, limit });
    expect(secondPage).toMatchObject({ skip: limit, limit, total: firstPage.total });
    expect(firstPage.total).toBeGreaterThanOrEqual(2 * limit);
    expect(firstPage.products).toHaveLength(limit);
    expect(secondPage.products).toHaveLength(limit);

    const ids = [...firstPage.products, ...secondPage.products].map(({ id }) => id);
    expect(new Set(ids).size).toBe(2 * limit);
  });

  test('карточка товара возвращает данные по ID', async ({ request }) => {
    const response = await request.get('/products/1');

    expect(response.status()).toBe(200);

    const product: Product = await response.json();

    expect(product.id).toBe(1);
    expect(product.title).toMatch(/\S/);
    expect(product.category).toMatch(/\S/);
    expect(product.price).toBeGreaterThan(0);
  });

  test('поиск возвращает известный товар по его названию', async ({ request }) => {
    const response = await request.get('/products/search', { params: { q: 'mascara' } });

    expect(response.status()).toBe(200);

    const results: ProductList = await response.json();

    expect(results.products).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: expect.stringMatching(/mascara/i) }),
    ]));
  });

  test('каталог содержит категорию beauty', async ({ request }) => {
    const response = await request.get('/products/categories');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ slug: 'beauty', name: expect.any(String) }),
    ]));
  });

  test('фильтр категории возвращает только товары beauty', async ({ request }) => {
    const response = await request.get('/products/category/beauty');

    expect(response.status()).toBe(200);

    const result: ProductList = await response.json();

    expect(result.products.length).toBeGreaterThan(0);
    for (const product of result.products) {
      expect(product.category).toBe('beauty');
    }
  });

  test('несуществующий товар возвращает 404', async ({ request }) => {
    const response = await request.get('/products/999999');

    expect(response.status()).toBe(404);
  });

  test('симуляция создания возвращает новый ID и переданные поля', async ({ request }) => {
    const data = { title: 'Desk lamp for API testing', price: 19.99 };
    const response = await request.post('/products/add', { data });

    expect(response.status()).toBe(201);

    const product: Product = await response.json();

    expect(product).toMatchObject(data);
    expect(Number.isInteger(product.id)).toBe(true);
    expect(product.id).toBeGreaterThan(0);
  });

  test('симуляция обновления возвращает обновлённые поля', async ({ request }) => {
    const data = { title: 'Updated product for API testing', price: 24.99 };
    const response = await request.patch('/products/1', { data });

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id: 1, ...data });
  });

  test('симуляция удаления возвращает отметку и сохраняет товар в каталоге', async ({ request }) => {
    const response = await request.delete('/products/1');

    expect(response.status()).toBe(200);

    const deleted = await response.json();

    expect(deleted).toMatchObject({ id: 1, isDeleted: true, deletedOn: expect.any(String) });
    expect(Number.isNaN(Date.parse(deleted.deletedOn))).toBe(false);

    const productResponse = await request.get('/products/1');

    expect(productResponse.status()).toBe(200);
    expect(await productResponse.json()).toMatchObject({ id: 1 });
  });
});
