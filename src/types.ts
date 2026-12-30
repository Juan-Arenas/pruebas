export type ProductStatus = 'activo' | 'agotado';

export type Product = {
  id: string;
  name: string;
  price: string;
  priceRaw: number;
  prices?: Record<string, number>;
  image: string;
  category?: string;
  categories?: string[];
  hasDecants?: boolean;
  promotion?: string | null;
  description?: string;
  status?: ProductStatus;
  createdAt?: string;
  updatedAt?: string;
};

export type CartItem = Product & {
  productId: string;
  quantity: number;
  selectedSize: string;
};

export interface SettingsData {
  tiktokUrl?: string;
  announcements?: string[];
  instagramUrl?: string;
  adminPin?: string;
  siteLogo?: string;
  phoneNumber?: string;
  categories?: string[];
}

export interface HealthStatus {
  status: 'ok' | 'error';
  database?: string;
  productsCount?: number;
  timestamp?: string;
  message?: string;
}

export type AdminTab = 'overview' | 'products' | 'add' | 'categories' | 'settings';

export type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'name-asc';

export interface ToastMessage {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void | Promise<void>;
}
