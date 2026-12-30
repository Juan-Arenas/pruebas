import type { Product } from './types';

export const FALLBACK_IMAGE = '/logo.jpg';

export const normalizeSize = (s: string): string => {
  if (!s) return '';
  let str = s.toLowerCase().trim().replace(/\s+/g, '');
  if (/^\d+$/.test(str)) return `${str}ml`;
  return str;
};

export const isDecantSize = (size: string): boolean => {
  const s = normalizeSize(size);
  const match = s.match(/^(\d+)ml$/);
  if (match) {
    const ml = parseInt(match[1], 10);
    return ml > 0 && ml <= 30;
  }
  return s.includes('decant');
};

export const getProductCategories = (p: Product): string[] => {
  const list = Array.isArray(p.categories) && p.categories.length > 0
    ? p.categories
    : p.category
      ? [p.category]
      : [];
  return Array.from(new Set(list.map(c => c.trim()).filter(Boolean)));
};

export const isProductDecant = (p: Product): boolean => {
  if (p.prices && Object.keys(p.prices).some(isDecantSize)) return true;
  if (p.hasDecants === true) return true;
  const cats = getProductCategories(p);
  if (cats.some(c => c.toLowerCase() === 'decants')) return true;
  return false;
};

export const getSortedSizes = (prices?: Record<string, number>): string[] => {
  if (!prices || typeof prices !== 'object') return [];
  return Object.keys(prices)
    .filter(k => k.trim().length > 0 && Number(prices[k]) > 0)
    .sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
      if (numA !== numB) return numA - numB;
      return a.localeCompare(b);
    });
};

export const getDefaultSelectedSize = (product: Product, isDecantsTab = false): string => {
  const sorted = getSortedSizes(product.prices);
  if (sorted.length === 0) return 'Botella';
  if (isDecantsTab) {
    const decantSize = sorted.find(isDecantSize);
    if (decantSize) return decantSize;
  }
  const bottleSize = sorted.find(s => {
    const num = parseInt(s.replace(/\D/g, ''), 10) || 0;
    return num >= 50 || s.toLowerCase().includes('botella');
  });
  return bottleSize || sorted[0];
};

export const getPriceForSize = (product: Product, size: string): number => {
  if (product.prices && product.prices[size] !== undefined && Number(product.prices[size]) > 0) {
    return Number(product.prices[size]);
  }
  const sorted = getSortedSizes(product.prices);
  if (sorted.length > 0) {
    return Number(product.prices![sorted[0]]);
  }
  return Number(product.priceRaw) || 0;
};

export const getDisplayPriceRange = (product: Product): number => {
  const sorted = getSortedSizes(product.prices);
  if (sorted.length > 0) {
    return Math.min(...sorted.map(s => Number(product.prices![s])));
  }
  return Number(product.priceRaw) || 0;
};

export const formatCOP = (value: number): string => {
  const safe = Number.isFinite(value) ? value : 0;
  return `$${safe.toLocaleString('es-CO')}`;
};

export const getSizeLabel = (sz: string): string => {
  const clean = sz.toLowerCase().trim();
  const num = parseInt(clean.replace(/\D/g, ''), 10);
  if (clean.includes('botella') || (!Number.isNaN(num) && num >= 50)) {
    return `Botella · ${sz}`;
  }
  if (isDecantSize(sz)) {
    return `Decant · ${sz}`;
  }
  return sz;
};

export const computeCatalogSignature = (list: Product[]): string => {
  return list
    .map(p => {
      const pricesKey = p.prices ? Object.entries(p.prices).sort().map(([k, v]) => `${k}=${v}`).join(',') : '';
      const catsKey = getProductCategories(p).sort().join(',');
      return `${p.id}|${p.name}|${p.priceRaw}|${pricesKey}|${p.status || 'activo'}|${p.promotion || ''}|${catsKey}|${p.updatedAt || ''}|${(p.description || '').length}|${(p.image || '').length}`;
    })
    .join(';;');
};

export const compressImageToDataUrl = (file: File, maxDim = 700, quality = 0.78): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('El archivo seleccionado no es una imagen válida.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo procesar la imagen seleccionada.'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxDim) {
              height = Math.round(height * (maxDim / width));
              width = maxDim;
            }
          } else if (height > maxDim) {
            width = Math.round(width * (maxDim / height));
            height = maxDim;
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Error del navegador al comprimir la imagen.'));
            return;
          }

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Error al optimizar la imagen.'));
        }
      };
      img.src = String(event.target?.result || '');
    };
    reader.readAsDataURL(file);
  });
};

export const safeStorageSet = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore quota exceeded errors gracefully (e.g., very large base64 images)
  }
};
