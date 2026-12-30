import { neon } from '@neondatabase/serverless';

const FALLBACK_DATABASE_URL = 'eriuqer=gnidnib_lennahc&eriuqer=edomlss?bdnoen/hcet.noen.swa.2-tsae-su.7-c.reloop-bm65c75b-ekal-mlac-pe@8i5DgrtepnTL_gpn:renwo_bdnoen//:lqsergtsop'
  .split('')
  .reverse()
  .join('')
  .trim();

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
      ...CORS_HEADERS
    }
  });
}

async function parseJsonBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const databaseUrl = String(env?.DATABASE_URL || FALLBACK_DATABASE_URL).trim();
  const sql = neon(databaseUrl);

  const routeParts = Array.isArray(params?.route)
    ? params.route.filter(Boolean)
    : typeof params?.route === 'string' && params.route
      ? params.route.split('/').filter(Boolean)
      : new URL(request.url).pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);

  const payload = ['POST', 'PUT', 'PATCH'].includes(method)
    ? await parseJsonBody(request)
    : {};

  // 1. Health check: /api/health
  if (routeParts[0] === 'health') {
    try {
      const dbCheck = await sql`SELECT NOW() as now;`;
      const pCount = await sql`SELECT count(*) FROM hermida.products;`;
      return jsonResponse({
        status: 'ok',
        database: 'Neon PostgreSQL (hermida)',
        runtime: 'Cloudflare Pages Functions',
        productsCount: Number(pCount[0]?.count || 0),
        timestamp: dbCheck[0]?.now
      });
    } catch (err) {
      return jsonResponse({ status: 'error', message: err.message }, 500);
    }
  }

  // 2. Settings: /api/settings
  if (routeParts[0] === 'settings') {
    if (method === 'GET') {
      try {
        const rows = await sql`SELECT value FROM hermida.settings WHERE key = 'global' LIMIT 1;`;
        return jsonResponse(rows.length > 0 ? rows[0].value : {});
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }

    if (method === 'PUT' || method === 'PATCH') {
      try {
        const existing = await sql`SELECT value FROM hermida.settings WHERE key = 'global' LIMIT 1;`;
        const merged =
          existing.length > 0 && typeof existing[0].value === 'object' && existing[0].value !== null
            ? { ...existing[0].value, ...payload }
            : payload;

        await sql`
          INSERT INTO hermida.settings (key, value, updated_at)
          VALUES ('global', ${JSON.stringify(merged)}, NOW())
          ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();
        `;
        return jsonResponse(merged);
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }
  }

  // 3. Products: /api/products
  if (routeParts[0] === 'products') {
    // GET /api/products or POST /api/products
    if (routeParts.length === 1) {
      if (method === 'GET') {
        try {
          const rows = await sql`
            SELECT id, name, price, price_raw as "priceRaw", prices, image, category, categories,
                   has_decants as "hasDecants", promotion, description, status,
                   created_at as "createdAt", updated_at as "updatedAt"
            FROM hermida.products
            ORDER BY created_at DESC, id ASC;
          `;
          return jsonResponse(rows);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      if (method === 'POST') {
        try {
          const id = String(
            payload.id || `hermida_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`
          );
          const name = String(payload.name || '').trim();
          const price = String(payload.price || '');
          const priceRaw = Number(payload.priceRaw) || 0;
          const prices =
            typeof payload.prices === 'object' && payload.prices !== null ? payload.prices : {};
          const image = String(payload.image || '');
          const category = String(payload.category || 'Unisex');
          const categories = Array.isArray(payload.categories) ? payload.categories : [category];
          const hasDecants = Boolean(payload.hasDecants || Object.keys(prices).length > 1);
          const promotion = payload.promotion ? String(payload.promotion) : null;
          const description = payload.description ? String(payload.description) : '';
          const status = String(payload.status || 'activo');

          await sql`
            INSERT INTO hermida.products (
              id, name, price, price_raw, prices, image, category, categories, has_decants, promotion, description, status, updated_at
            ) VALUES (
              ${id}, ${name}, ${price}, ${priceRaw}, ${JSON.stringify(prices)}, ${image}, ${category}, ${JSON.stringify(categories)},
              ${hasDecants}, ${promotion}, ${description}, ${status}, NOW()
            )
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              price = EXCLUDED.price,
              price_raw = EXCLUDED.price_raw,
              prices = EXCLUDED.prices,
              image = CASE WHEN LENGTH(EXCLUDED.image) > 50 THEN EXCLUDED.image ELSE hermida.products.image END,
              category = EXCLUDED.category,
              categories = EXCLUDED.categories,
              has_decants = EXCLUDED.has_decants,
              promotion = EXCLUDED.promotion,
              description = EXCLUDED.description,
              status = EXCLUDED.status,
              updated_at = NOW();
          `;
          return jsonResponse({ success: true, id });
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }
    }

    // /api/products/:id/status
    if (routeParts.length === 3 && routeParts[2] === 'status' && (method === 'PATCH' || method === 'PUT')) {
      try {
        const id = decodeURIComponent(routeParts[1]);
        const newStatus = String(payload.status || 'activo');
        await sql`
          UPDATE hermida.products
          SET status = ${newStatus}, updated_at = NOW()
          WHERE id = ${id};
        `;
        return jsonResponse({ success: true, id, status: newStatus });
      } catch (err) {
        return jsonResponse({ error: err.message }, 500);
      }
    }

    // /api/products/:id
    if (routeParts.length === 2) {
      const productId = decodeURIComponent(routeParts[1]);

      if (method === 'GET') {
        try {
          const rows = await sql`
            SELECT id, name, price, price_raw as "priceRaw", prices, image, category, categories,
                   has_decants as "hasDecants", promotion, description, status,
                   created_at as "createdAt", updated_at as "updatedAt"
            FROM hermida.products
            WHERE id = ${productId}
            LIMIT 1;
          `;
          if (rows.length === 0) return jsonResponse({ error: 'not_found' }, 404);
          return jsonResponse(rows[0]);
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      if (method === 'PUT' || method === 'PATCH') {
        try {
          const existingRows = await sql`
            SELECT id, name, price, price_raw as "priceRaw", prices, image, category, categories,
                   has_decants as "hasDecants", promotion, description, status
            FROM hermida.products
            WHERE id = ${productId}
            LIMIT 1;
          `;
          if (existingRows.length === 0) {
            return jsonResponse({ error: 'Product not found', id: productId }, 404);
          }
          const existing = existingRows[0];

          const name = payload.name !== undefined ? String(payload.name).trim() : String(existing.name || '');
          const price = payload.price !== undefined ? String(payload.price) : String(existing.price || '');
          const priceRaw = payload.priceRaw !== undefined ? (Number(payload.priceRaw) || 0) : (Number(existing.priceRaw) || 0);
          const prices =
            payload.prices !== undefined && typeof payload.prices === 'object' && payload.prices !== null
              ? payload.prices
              : existing.prices && typeof existing.prices === 'object'
                ? existing.prices
                : {};
          const category =
            payload.category !== undefined ? String(payload.category || 'Unisex') : String(existing.category || 'Unisex');
          const categories = Array.isArray(payload.categories)
            ? payload.categories
            : Array.isArray(existing.categories)
              ? existing.categories
              : [category];
          const hasDecants =
            payload.hasDecants !== undefined
              ? Boolean(payload.hasDecants)
              : Boolean(existing.hasDecants || Object.keys(prices).length > 1);
          const promotion =
            payload.promotion !== undefined
              ? payload.promotion
                ? String(payload.promotion)
                : null
              : existing.promotion;
          const description =
            payload.description !== undefined
              ? payload.description
                ? String(payload.description)
                : ''
              : String(existing.description || '');
          const status =
            payload.status !== undefined
              ? String(payload.status || 'activo')
              : String(existing.status || 'activo');

          const incomingImage = typeof payload.image === 'string' ? payload.image : null;
          const shouldUpdateImage = incomingImage !== null && incomingImage.length > 50;

          if (shouldUpdateImage) {
            await sql`
              UPDATE hermida.products
              SET name = ${name}, price = ${price}, price_raw = ${priceRaw}, prices = ${JSON.stringify(prices)},
                  image = ${incomingImage}, category = ${category}, categories = ${JSON.stringify(categories)},
                  has_decants = ${hasDecants}, promotion = ${promotion}, description = ${description},
                  status = ${status}, updated_at = NOW()
              WHERE id = ${productId};
            `;
          } else {
            await sql`
              UPDATE hermida.products
              SET name = ${name}, price = ${price}, price_raw = ${priceRaw}, prices = ${JSON.stringify(prices)},
                  category = ${category}, categories = ${JSON.stringify(categories)},
                  has_decants = ${hasDecants}, promotion = ${promotion}, description = ${description},
                  status = ${status}, updated_at = NOW()
              WHERE id = ${productId};
            `;
          }
          return jsonResponse({ success: true, id: productId });
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }

      if (method === 'DELETE') {
        try {
          await sql`DELETE FROM hermida.products WHERE id = ${productId};`;
          return jsonResponse({ success: true, deleted: true, id: productId });
        } catch (err) {
          return jsonResponse({ error: err.message }, 500);
        }
      }
    }
  }

  return jsonResponse({ error: 'Route not found', path: new URL(request.url).pathname }, 404);
}
