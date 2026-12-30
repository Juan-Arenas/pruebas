import type { HealthStatus, Product, ProductStatus, SettingsData } from './types';

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data?.error) return String(data.error);
    if (data?.message) return String(data.message);
  } catch {
    // ignore json parse error
  }
  return `Error del servidor (HTTP ${res.status})`;
}

export const neonApi = {
  async checkHealth(): Promise<HealthStatus> {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  },

  async getProducts(): Promise<Product[]> {
    const res = await fetch('/api/products', { cache: 'no-store' });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    const data = await res.json();
    if (!Array.isArray(data)) {
      throw new Error('Formato de productos inválido recibido del servidor.');
    }
    return data;
  },

  async createProduct(product: Partial<Product>): Promise<{ success: boolean; id: string }> {
    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product)
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  },

  async updateProduct(id: string, product: Partial<Product>): Promise<{ success: boolean; id: string }> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product)
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  },

  async updateProductStatus(id: string, status: ProductStatus): Promise<{ success: boolean }> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  },

  async deleteProduct(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  },

  async getSettings(): Promise<SettingsData> {
    const res = await fetch('/api/settings', { cache: 'no-store' });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  },

  async updateSettings(settings: Partial<SettingsData>): Promise<SettingsData> {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings)
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res));
    return res.json();
  }
};
