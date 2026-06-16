export interface Env {
  DB: D1Database;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // ===== PUBLIC ROUTES =====
      
      // GET /api/categories
      if (path === '/api/categories' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all();
        return json(results);
      }

      // GET /api/products
      if (path === '/api/products' && method === 'GET') {
        const category = url.searchParams.get('category');
        const featured = url.searchParams.get('featured');
        let query = 'SELECT p.*, c.name as category_name, c.icon as category_icon FROM products p JOIN categories c ON p.category_id = c.id WHERE p.active = 1';
        const params: any[] = [];
        if (category) {
          query += ' AND c.slug = ?';
          params.push(category);
        }
        if (featured === '1') {
          query += ' AND p.featured = 1';
        }
        query += ' ORDER BY p.created_at DESC';
        const { results } = await env.DB.prepare(query).bind(...params).all();
        return json(results);
      }

      // GET /api/products/:id
      if (path.match(/^\/api\/products\/\d+$/) && method === 'GET') {
        const id = path.split('/')[3];
        const product = await env.DB.prepare('SELECT p.*, c.name as category_name, c.icon as category_icon FROM products p JOIN categories c ON p.category_id = c.id WHERE p.id = ?').bind(id).first();
        if (!product) return json({ error: 'Not found' }, 404);
        const { results: features } = await env.DB.prepare('SELECT * FROM product_features WHERE product_id = ? ORDER BY sort_order').bind(id).all();
        return json({ ...product, features });
      }

      // GET /api/promotions
      if (path === '/api/promotions' && method === 'GET') {
        const { results } = await env.DB.prepare("SELECT * FROM promotions WHERE active = 1 AND starts_at <= datetime('now') AND ends_at >= datetime('now') ORDER BY ends_at ASC").all();
        return json(results);
      }

      // GET /api/ads
      if (path === '/api/ads' && method === 'GET') {
        const placement = url.searchParams.get('placement');
        let query = "SELECT * FROM ads WHERE active = 1 AND (starts_at IS NULL OR starts_at <= datetime('now')) AND (ends_at IS NULL OR ends_at >= datetime('now'))";
        const params: any[] = [];
        if (placement) {
          query += ' AND placement = ?';
          params.push(placement);
        }
        query += ' ORDER BY created_at DESC';
        const { results } = await env.DB.prepare(query).bind(...params).all();
        return json(results);
      }

      // ===== ADMIN ROUTES =====
      
      // POST /api/admin/login
      if (path === '/api/admin/login' && method === 'POST') {
        const { username, password } = await request.json() as any;
        const admin = await env.DB.prepare('SELECT * FROM admins WHERE username = ?').bind(username).first() as any;
        if (!admin || admin.password_hash !== password) {
          return json({ error: 'Invalid credentials' }, 401);
        }
        return json({ success: true, token: 'admin-session-' + Date.now() });
      }

      // GET /api/admin/products
      if (path === '/api/admin/products' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT p.*, c.name as category_name FROM products p JOIN categories c ON p.category_id = c.id ORDER BY p.created_at DESC').all();
        return json(results);
      }

      // POST /api/admin/products
      if (path === '/api/admin/products' && method === 'POST') {
        const body = await request.json() as any;
        const { name, category_id, price, original_price, description, image_url, stock, featured, features } = body;
        const result = await env.DB.prepare(
          'INSERT INTO products (name, category_id, price, original_price, description, image_url, stock, featured) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(name, category_id, price, original_price || null, description || null, image_url || null, stock || 1, featured || 0).run();
        
        const productId = result.meta.last_row_id;
        
        if (features && Array.isArray(features)) {
          for (let i = 0; i < features.length; i++) {
            await env.DB.prepare('INSERT INTO product_features (product_id, feature_text, sort_order) VALUES (?, ?, ?)').bind(productId, features[i], i).run();
          }
        }
        
        return json({ success: true, id: productId }, 201);
      }

      // PUT /api/admin/products/:id
      if (path.match(/^\/api\/admin\/products\/\d+$/) && method === 'PUT') {
        const id = path.split('/')[4];
        const body = await request.json() as any;
        const { name, category_id, price, original_price, description, image_url, stock, featured, active } = body;
        await env.DB.prepare(
          'UPDATE products SET name=?, category_id=?, price=?, original_price=?, description=?, image_url=?, stock=?, featured=?, active=? WHERE id=?'
        ).bind(name, category_id, price, original_price, description, image_url, stock, featured, active, id).run();
        return json({ success: true });
      }

      // DELETE /api/admin/products/:id
      if (path.match(/^\/api\/admin\/products\/\d+$/) && method === 'DELETE') {
        const id = path.split('/')[4];
        await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // POST /api/admin/categories
      if (path === '/api/admin/categories' && method === 'POST') {
        const body = await request.json() as any;
        const { name, slug, icon, sort_order } = body;
        const result = await env.DB.prepare('INSERT INTO categories (name, slug, icon, sort_order) VALUES (?, ?, ?, ?)').bind(name, slug, icon || '⚡', sort_order || 0).run();
        return json({ success: true, id: result.meta.last_row_id }, 201);
      }

      // PUT /api/admin/categories/:id
      if (path.match(/^\/api\/admin\/categories\/\d+$/) && method === 'PUT') {
        const id = path.split('/')[4];
        const body = await request.json() as any;
        const { name, slug, icon, sort_order } = body;
        await env.DB.prepare('UPDATE categories SET name=?, slug=?, icon=?, sort_order=? WHERE id=?').bind(name, slug, icon, sort_order, id).run();
        return json({ success: true });
      }

      // DELETE /api/admin/categories/:id
      if (path.match(/^\/api\/admin\/categories\/\d+$/) && method === 'DELETE') {
        const id = path.split('/')[4];
        await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // POST /api/admin/promotions
      if (path === '/api/admin/promotions' && method === 'POST') {
        const body = await request.json() as any;
        const { title, description, discount_percent, product_id, category_id, starts_at, ends_at } = body;
        const result = await env.DB.prepare(
          'INSERT INTO promotions (title, description, discount_percent, product_id, category_id, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        ).bind(title, description, discount_percent, product_id || null, category_id || null, starts_at, ends_at).run();
        return json({ success: true, id: result.meta.last_row_id }, 201);
      }

      // DELETE /api/admin/promotions/:id
      if (path.match(/^\/api\/admin\/promotions\/\d+$/) && method === 'DELETE') {
        const id = path.split('/')[4];
        await env.DB.prepare('DELETE FROM promotions WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // POST /api/admin/ads
      if (path === '/api/admin/ads' && method === 'POST') {
        const body = await request.json() as any;
        const { title, image_url, link_url, placement, starts_at, ends_at } = body;
        const result = await env.DB.prepare(
          'INSERT INTO ads (title, image_url, link_url, placement, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(title, image_url, link_url, placement, starts_at || null, ends_at || null).run();
        return json({ success: true, id: result.meta.last_row_id }, 201);
      }

      // DELETE /api/admin/ads/:id
      if (path.match(/^\/api\/admin\/ads\/\d+$/) && method === 'DELETE') {
        const id = path.split('/')[4];
        await env.DB.prepare('DELETE FROM ads WHERE id = ?').bind(id).run();
        return json({ success: true });
      }

      // GET /api/admin/promotions
      if (path === '/api/admin/promotions' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM promotions ORDER BY created_at DESC').all();
        return json(results);
      }

      // GET /api/admin/ads
      if (path === '/api/admin/ads' && method === 'GET') {
        const { results } = await env.DB.prepare('SELECT * FROM ads ORDER BY created_at DESC').all();
        return json(results);
      }

      return json({ error: 'Not found' }, 404);
    } catch (e: any) {
      return json({ error: e.message }, 500);
    }
  },
};
