import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  PlusCircle,
  Tags,
  Settings,
  LogOut,
  X,
  Search,
  Edit3,
  Trash2,
  Plus,
  Check,
  Save,
  UploadCloud,
  RefreshCw,
  Droplets,
  AlertTriangle,
  CheckCircle2,
  Database,
  ShieldCheck,
  Sparkles,
  Image as ImageIcon,
  ExternalLink,
  Megaphone,
  Phone
} from 'lucide-react';
import type {
  AdminTab,
  ConfirmDialogState,
  HealthStatus,
  Product,
  ProductStatus,
  SettingsData
} from '../types';
import {
  FALLBACK_IMAGE,
  compressImageToDataUrl,
  formatCOP,
  getDefaultSelectedSize,
  getProductCategories,
  getSizeLabel,
  getSortedSizes,
  isDecantSize,
  isProductDecant,
  normalizeSize
} from '../utils';
import { neonApi } from '../neonApi';
import './AdminDashboard.css';

interface AdminDashboardProps {
  isOpen: boolean;
  products: Product[];
  categories: string[];
  settings: {
    siteLogo: string;
    phoneNumber: string;
    instagramUrl: string;
    tiktokUrl: string;
    announcements: string[];
    adminPin: string;
  };
  initialProductsSeed: Product[];
  onClose: () => void;
  onSyncRefresh: () => Promise<boolean>;
  onProductsChange: (next: Product[]) => void;
  onCategoriesChange: (next: string[]) => void;
  onSettingsChange: (patch: Partial<SettingsData>) => void;
}

interface CustomPriceRow {
  uid: string;
  size: string;
  price: string;
}

interface InternalToast {
  message: string;
  type: 'success' | 'error' | 'info';
}

const SUGGESTED_CATEGORIES = [
  'Hombres',
  'Mujeres',
  'Unisex',
  'Árabes',
  'Diseñador',
  'Decants',
  'Amaderados',
  'Dulces',
  'Cítricos',
  'Gourmand',
  'Frescos',
  'Nicho'
];

const CLASSIC_CATEGORIES = ['Hombres', 'Mujeres', 'Unisex', 'Árabes', 'Diseñador', 'Decants'];
const FULL_CATEGORIES = [
  'Hombres',
  'Mujeres',
  'Unisex',
  'Árabes',
  'Diseñador',
  'Decants',
  'Amaderados',
  'Dulces',
  'Cítricos',
  'Frescos'
];

const makeRow = (size = '', price = ''): CustomPriceRow => ({
  uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  size,
  price
});

const createProductId = (): string =>
  `hermida_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

export const AdminDashboard: React.FC<AdminDashboardProps> = (props) => {
  if (!props.isOpen) return null;
  return <AdminDashboardContent {...props} />;
};

const AdminDashboardContent: React.FC<AdminDashboardProps> = ({
  products,
  categories,
  settings,
  initialProductsSeed,
  onClose,
  onSyncRefresh,
  onProductsChange,
  onCategoriesChange,
  onSettingsChange
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [toast, setToast] = useState<InternalToast | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  // Sync / DB health state
  const [isSyncing, setIsSyncing] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  // Products filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState<'todos' | 'decants' | 'botellas' | 'agotados'>('todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategories, setFormCategories] = useState<string[]>([]);
  const [inlineCategory, setInlineCategory] = useState('');
  const [formStatus, setFormStatus] = useState<ProductStatus>('activo');
  const [formDescription, setFormDescription] = useState('');
  const [formPromotion, setFormPromotion] = useState('');
  const [priceRows, setPriceRows] = useState<CustomPriceRow[]>([makeRow('100ml', '')]);
  const [formImage, setFormImage] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Categories manager state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatOldName, setEditingCatOldName] = useState<string | null>(null);
  const [editingCatNewName, setEditingCatNewName] = useState('');
  const [isCategoryBusy, setIsCategoryBusy] = useState(false);

  // Settings state
  const [phoneInput, setPhoneInput] = useState(settings.phoneNumber);
  const [instagramInput, setInstagramInput] = useState(settings.instagramUrl);
  const [tiktokInput, setTiktokInput] = useState(settings.tiktokUrl);
  const [announcementsList, setAnnouncementsList] = useState<string[]>(settings.announcements);
  const [newAnnouncement, setNewAnnouncement] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number } | null>(null);

  const showToast = (message: string, type: InternalToast['type'] = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  };

  useEffect(() => {
    let active = true;
    neonApi
      .checkHealth()
      .then(res => { if (active) setHealth(res); })
      .catch(() => { if (active) setHealth({ status: 'error', message: 'Sin conexión a la API' }); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Stats
  const stats = useMemo(() => {
    const total = products.length;
    const agotados = products.filter(p => p.status === 'agotado').length;
    const activos = total - agotados;
    const decants = products.filter(isProductDecant).length;
    const botellas = total - decants;
    const withPromo = products.filter(p => Boolean(p.promotion && p.promotion.trim())).length;

    const categoryBreakdown = categories.map(cat => ({
      name: cat,
      count: products.filter(p => {
        if (cat.toLowerCase() === 'decants') {
          return isProductDecant(p) || getProductCategories(p).some(c => c.toLowerCase() === 'decants');
        }
        return getProductCategories(p).some(c => c.toLowerCase() === cat.toLowerCase());
      }).length
    }));

    return { total, activos, agotados, decants, botellas, withPromo, categoryBreakdown };
  }, [products, categories]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return products.filter(p => {
      if (stockFilter === 'decants' && !isProductDecant(p)) return false;
      if (stockFilter === 'botellas' && isProductDecant(p)) return false;
      if (stockFilter === 'agotados' && p.status !== 'agotado') return false;

      if (categoryFilter !== 'Todas') {
        if (categoryFilter.toLowerCase() === 'decants') {
          if (!isProductDecant(p) && !getProductCategories(p).some(c => c.toLowerCase() === 'decants')) {
            return false;
          }
        } else if (!getProductCategories(p).some(c => c.toLowerCase() === categoryFilter.toLowerCase())) {
          return false;
        }
      }

      if (!q) return true;
      const matchName = p.name.toLowerCase().includes(q);
      const matchCat = getProductCategories(p).some(c => c.toLowerCase().includes(q));
      const matchDesc = (p.description || '').toLowerCase().includes(q);
      return matchName || matchCat || matchDesc;
    });
  }, [products, searchTerm, stockFilter, categoryFilter]);

  const resetEditorForNew = () => {
    setEditingProduct(null);
    setFormName('');
    setFormCategories(categories.length > 0 ? [categories[0]] : []);
    setInlineCategory('');
    setFormStatus('activo');
    setFormDescription('');
    setFormPromotion('');
    setPriceRows([makeRow('100ml', '')]);
    setFormImage('');
    setImageUrlInput('');
  };

  const openEditorForProduct = (product: Product) => {
    setEditingProduct(product);
    setFormName(product.name);
    setFormCategories(getProductCategories(product));
    setInlineCategory('');
    setFormStatus(product.status || 'activo');
    setFormDescription(product.description || '');
    setFormPromotion(product.promotion || '');
    const sorted = getSortedSizes(product.prices);
    if (sorted.length > 0 && product.prices) {
      setPriceRows(sorted.map(sz => makeRow(sz, String(product.prices![sz]))));
    } else {
      setPriceRows([makeRow('100ml', product.priceRaw > 0 ? String(product.priceRaw) : '')]);
    }
    const img = product.image || '';
    setFormImage(img);
    setImageUrlInput(img.startsWith('http') ? img : '');
    setActiveTab('add');
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      const ok = await onSyncRefresh();
      const h = await neonApi.checkHealth().catch(() => null);
      if (h) setHealth(h);
      if (ok) {
        showToast('Catálogo sincronizado con la base de datos.');
      } else {
        showToast('No se pudo conectar con la nube; usando caché local.', 'error');
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleStatus = async (product: Product) => {
    const newStatus: ProductStatus = product.status === 'agotado' ? 'activo' : 'agotado';
    const prevList = products;
    const nextList = products.map(p => (p.id === product.id ? { ...p, status: newStatus } : p));
    onProductsChange(nextList);

    try {
      await neonApi.updateProductStatus(product.id, newStatus);
      showToast(`"${product.name}" marcado como ${newStatus.toUpperCase()}.`);
    } catch (err) {
      onProductsChange(prevList);
      showToast(err instanceof Error ? `Error al actualizar: ${err.message}` : 'Error al actualizar estado.', 'error');
    }
  };

  const requestDeleteProduct = (product: Product) => {
    setConfirmDialog({
      title: '¿Eliminar perfume?',
      description: `Se eliminará "${product.name}" de forma permanente del catálogo y de la base de datos. Esta acción no se puede deshacer.`,
      confirmLabel: 'Sí, eliminar',
      tone: 'danger',
      onConfirm: async () => {
        const prevList = products;
        onProductsChange(products.filter(p => p.id !== product.id));
        try {
          await neonApi.deleteProduct(product.id);
          showToast(`"${product.name}" eliminado correctamente.`);
          if (editingProduct?.id === product.id) {
            resetEditorForNew();
          }
        } catch (err) {
          onProductsChange(prevList);
          showToast(err instanceof Error ? `Error al eliminar: ${err.message}` : 'Error al eliminar producto.', 'error');
        }
      }
    });
  };

  const handleImageFileChange = async (file: File | undefined, isLogo = false) => {
    if (!file) return;
    setIsUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, isLogo ? 400 : 700, 0.78);
      if (isLogo) {
        onSettingsChange({ siteLogo: dataUrl });
        await neonApi.updateSettings({ siteLogo: dataUrl });
        showToast('Logo actualizado y sincronizado en la nube.');
      } else {
        setFormImage(dataUrl);
        setImageUrlInput('');
        showToast('Imagen optimizada y cargada.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al cargar la imagen.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddInlineCategory = async () => {
    const clean = inlineCategory.trim();
    if (!clean) return;

    const existing = categories.find(c => c.toLowerCase() === clean.toLowerCase());
    if (existing) {
      if (!formCategories.includes(existing)) {
        setFormCategories(prev => [...prev, existing]);
      }
      setInlineCategory('');
      showToast(`Categoría "${existing}" asignada.`, 'info');
      return;
    }

    const updatedCats = [...categories, clean];
    onCategoriesChange(updatedCats);
    setFormCategories(prev => [...prev, clean]);
    setInlineCategory('');

    try {
      await neonApi.updateSettings({ categories: updatedCats });
      showToast(`Categoría "${clean}" creada y asignada.`);
    } catch (err) {
      showToast(`Categoría creada localmente (${err instanceof Error ? err.message : 'sin red'}).`, 'error');
    }
  };

  const handleAddSizeRow = (presetSize: string) => {
    if (presetSize) {
      const normalized = normalizeSize(presetSize);
      const exists = priceRows.some(r => normalizeSize(r.size) === normalized);
      if (exists) {
        showToast(`La presentación ${normalized} ya está agregada.`, 'info');
        return;
      }
    }
    setPriceRows(prev => [...prev, makeRow(presetSize, '')]);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      showToast('Ingresa el nombre del perfume.', 'error');
      return;
    }

    const finalImage = (formImage || imageUrlInput).trim();
    if (!finalImage) {
      showToast('Sube una imagen o pega una URL válida para el perfume.', 'error');
      return;
    }

    const pricesObj: Record<string, number> = {};
    for (const row of priceRows) {
      const cleanSize = normalizeSize(row.size);
      const numericPrice = Math.round(Number(row.price));
      if (cleanSize && numericPrice > 0) {
        pricesObj[cleanSize] = numericPrice;
      }
    }

    const sizeKeys = Object.keys(pricesObj);
    if (sizeKeys.length === 0) {
      showToast('Agrega al menos una presentación con precio mayor a 0.', 'error');
      return;
    }

    const hasDecantSizes = sizeKeys.some(isDecantSize);
    let selectedCats = Array.from(new Set(formCategories.map(c => c.trim()).filter(Boolean)));
    if (hasDecantSizes) {
      const decantCat = categories.find(c => c.toLowerCase() === 'decants');
      if (decantCat && !selectedCats.some(c => c.toLowerCase() === 'decants')) {
        selectedCats.push(decantCat);
      }
    }
    if (selectedCats.length === 0) {
      selectedCats = [categories[0] || 'Unisex'];
    }

    const bottleKey = sizeKeys.find(s => {
      const num = parseInt(s.replace(/\D/g, ''), 10) || 0;
      return num >= 50 || s.toLowerCase().includes('botella');
    });
    const basePrice = bottleKey ? pricesObj[bottleKey] : pricesObj[sizeKeys[0]];
    const primaryCategory = selectedCats.find(c => c.toLowerCase() !== 'decants') || selectedCats[0] || 'Unisex';

    const payload: Product = {
      id: editingProduct?.id || createProductId(),
      name: cleanName,
      price: formatCOP(basePrice),
      priceRaw: basePrice,
      prices: pricesObj,
      category: primaryCategory,
      categories: selectedCats,
      hasDecants: hasDecantSizes,
      promotion: formPromotion.trim() || null,
      description: formDescription.trim(),
      status: formStatus,
      image: finalImage,
      updatedAt: new Date().toISOString()
    };

    setIsSavingProduct(true);
    try {
      if (editingProduct) {
        await neonApi.updateProduct(editingProduct.id, payload);
        onProductsChange(products.map(p => (p.id === editingProduct.id ? payload : p)));
        showToast(`"${cleanName}" actualizado en la base de datos.`);
      } else {
        await neonApi.createProduct(payload);
        onProductsChange([payload, ...products]);
        showToast(`"${cleanName}" publicado correctamente.`);
      }
      resetEditorForNew();
      setActiveTab('products');
    } catch (err) {
      showToast(err instanceof Error ? `Error al guardar: ${err.message}` : 'No se pudo guardar en la nube.', 'error');
    } finally {
      setIsSavingProduct(false);
    }
  };

  // Categories handlers
  const handleCreateCategory = async (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) {
      showToast('Escribe un nombre para la categoría.', 'error');
      return;
    }
    if (categories.some(c => c.toLowerCase() === clean.toLowerCase())) {
      showToast(`La categoría "${clean}" ya existe.`, 'info');
      return;
    }
    const updated = [...categories, clean];
    setIsCategoryBusy(true);
    try {
      await neonApi.updateSettings({ categories: updated });
      onCategoriesChange(updated);
      setNewCategoryName('');
      showToast(`Categoría "${clean}" creada.`);
    } catch (err) {
      showToast(err instanceof Error ? `Error al crear categoría: ${err.message}` : 'Error de red.', 'error');
    } finally {
      setIsCategoryBusy(false);
    }
  };

  const handleRenameCategory = async (oldName: string, rawNewName: string) => {
    const clean = rawNewName.trim();
    if (!clean) {
      showToast('El nombre no puede estar vacío.', 'error');
      return;
    }
    if (clean.toLowerCase() === oldName.toLowerCase()) {
      setEditingCatOldName(null);
      return;
    }
    if (categories.some(c => c.toLowerCase() === clean.toLowerCase())) {
      showToast(`Ya existe la categoría "${clean}".`, 'error');
      return;
    }

    const updatedCats = categories.map(c => (c.toLowerCase() === oldName.toLowerCase() ? clean : c));
    const affectedProducts: Product[] = [];
    const updatedProducts = products.map(p => {
      const cats = getProductCategories(p);
      const hasMatch =
        (p.category && p.category.toLowerCase() === oldName.toLowerCase()) ||
        cats.some(c => c.toLowerCase() === oldName.toLowerCase());
      if (!hasMatch) return p;

      const nextCat = p.category && p.category.toLowerCase() === oldName.toLowerCase() ? clean : p.category;
      const nextCats = cats.map(c => (c.toLowerCase() === oldName.toLowerCase() ? clean : c));
      const nextProd: Product = { ...p, category: nextCat, categories: nextCats, updatedAt: new Date().toISOString() };
      affectedProducts.push(nextProd);
      return nextProd;
    });

    setIsCategoryBusy(true);
    try {
      await neonApi.updateSettings({ categories: updatedCats });
      await Promise.all(
        affectedProducts.map(p =>
          neonApi.updateProduct(p.id, {
            category: p.category,
            categories: p.categories
          })
        )
      );
      onCategoriesChange(updatedCats);
      onProductsChange(updatedProducts);
      setEditingCatOldName(null);
      setEditingCatNewName('');
      showToast(`Renombrada a "${clean}" (${affectedProducts.length} perfumes actualizados).`);
    } catch (err) {
      showToast(err instanceof Error ? `Error al renombrar: ${err.message}` : 'Error de sincronización.', 'error');
    } finally {
      setIsCategoryBusy(false);
    }
  };

  const requestDeleteCategory = (catName: string) => {
    if (categories.length <= 1) {
      showToast('Debes mantener al menos una categoría activa.', 'error');
      return;
    }
    const perfCount = products.filter(p =>
      getProductCategories(p).some(c => c.toLowerCase() === catName.toLowerCase())
    ).length;

    setConfirmDialog({
      title: `¿Eliminar "${catName}"?`,
      description: perfCount > 0
        ? `Hay ${perfCount} perfume(s) con esta categoría. Serán reasignados automáticamente a la primera categoría disponible.`
        : 'Esta categoría no tiene perfumes asignados y será eliminada del menú de filtros.',
      confirmLabel: 'Sí, eliminar',
      tone: 'danger',
      onConfirm: async () => {
        const updatedCats = categories.filter(c => c.toLowerCase() !== catName.toLowerCase());
        const fallbackCat = updatedCats[0] || 'Unisex';
        const affectedProducts: Product[] = [];
        const updatedProducts = products.map(p => {
          const cats = getProductCategories(p);
          const hasMatch =
            (p.category && p.category.toLowerCase() === catName.toLowerCase()) ||
            cats.some(c => c.toLowerCase() === catName.toLowerCase());
          if (!hasMatch) return p;

          let nextCats = cats.filter(c => c.toLowerCase() !== catName.toLowerCase());
          if (nextCats.length === 0) nextCats = [fallbackCat];
          const nextCat =
            p.category && p.category.toLowerCase() === catName.toLowerCase()
              ? nextCats[0]
              : p.category || nextCats[0];
          const nextProd: Product = { ...p, category: nextCat, categories: nextCats, updatedAt: new Date().toISOString() };
          affectedProducts.push(nextProd);
          return nextProd;
        });

        try {
          await neonApi.updateSettings({ categories: updatedCats });
          await Promise.all(
            affectedProducts.map(p =>
              neonApi.updateProduct(p.id, {
                category: p.category,
                categories: p.categories
              })
            )
          );
          onCategoriesChange(updatedCats);
          onProductsChange(updatedProducts);
          if (categoryFilter === catName) setCategoryFilter('Todas');
          showToast(`Categoría "${catName}" eliminada.`);
        } catch (err) {
          showToast(err instanceof Error ? `Error al eliminar: ${err.message}` : 'Error de sincronización.', 'error');
        }
      }
    });
  };

  const requestApplyCategoryPreset = (preset: string[], label: string) => {
    setConfirmDialog({
      title: '¿Aplicar pack de categorías?',
      description: `Se reemplazará la lista actual por ${label}. Podrás editar o agregar más categorías después.`,
      confirmLabel: 'Aplicar pack',
      tone: 'primary',
      onConfirm: async () => {
        try {
          await neonApi.updateSettings({ categories: preset });
          onCategoriesChange(preset);
          showToast('Categorías actualizadas correctamente.');
        } catch (err) {
          showToast(err instanceof Error ? `Error al guardar: ${err.message}` : 'Error de red.', 'error');
        }
      }
    });
  };

  // Settings handlers
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phoneInput.replace(/[^\d]/g, '');
    if (!cleanPhone || cleanPhone.length < 8) {
      showToast('Ingresa un número de WhatsApp válido (con código de país, ej: 573144679154).', 'error');
      return;
    }
    const cleanAnns = announcementsList.map(a => a.trim()).filter(Boolean);
    if (cleanAnns.length === 0) {
      showToast('Debes tener al menos un anuncio en la barra superior.', 'error');
      return;
    }

    const patch: Partial<SettingsData> = {
      phoneNumber: cleanPhone,
      instagramUrl: instagramInput.trim(),
      tiktokUrl: tiktokInput.trim(),
      announcements: cleanAnns
    };

    setIsSavingSettings(true);
    try {
      await neonApi.updateSettings(patch);
      onSettingsChange(patch);
      setPhoneInput(cleanPhone);
      showToast('Configuración guardada y sincronizada en la nube.');
    } catch (err) {
      showToast(err instanceof Error ? `Error al guardar: ${err.message}` : 'Error de red.', 'error');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleAddAnnouncement = () => {
    const clean = newAnnouncement.trim();
    if (!clean) return;
    setAnnouncementsList(prev => [...prev, clean]);
    setNewAnnouncement('');
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = newPin.replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      showToast('El nuevo PIN debe tener exactamente 4 dígitos numéricos.', 'error');
      return;
    }
    if (cleanPin !== confirmPin.replace(/\D/g, '')) {
      showToast('Los dos PIN ingresados no coinciden.', 'error');
      return;
    }

    setIsSavingPin(true);
    try {
      await neonApi.updateSettings({ adminPin: cleanPin });
      onSettingsChange({ adminPin: cleanPin });
      setNewPin('');
      setConfirmPin('');
      showToast('PIN administrativo actualizado con éxito.');
    } catch (err) {
      showToast(err instanceof Error ? `Error al actualizar PIN: ${err.message}` : 'Error de red.', 'error');
    } finally {
      setIsSavingPin(false);
    }
  };

  const requestRestoreCatalog = () => {
    setConfirmDialog({
      title: '¿Restaurar catálogo base?',
      description: `Se sincronizarán los ${initialProductsSeed.length} perfumes verificados en la base de datos (sin borrar los productos nuevos que hayas agregado).`,
      confirmLabel: 'Sí, restaurar',
      tone: 'primary',
      onConfirm: async () => {
        setIsRestoring(true);
        setRestoreProgress({ done: 0, total: initialProductsSeed.length });
        try {
          let done = 0;
          for (const item of initialProductsSeed) {
            await neonApi.createProduct(item);
            done++;
            setRestoreProgress({ done, total: initialProductsSeed.length });
          }
          await onSyncRefresh();
          const h = await neonApi.checkHealth().catch(() => null);
          if (h) setHealth(h);
          showToast(`Catálogo base restaurado (${done} perfumes sincronizados).`);
        } catch (err) {
          showToast(err instanceof Error ? `Error al restaurar: ${err.message}` : 'Error durante la sincronización.', 'error');
        } finally {
          setIsRestoring(false);
          setRestoreProgress(null);
        }
      }
    });
  };

  // Live preview computed values for Product Editor
  const previewPrices: Record<string, number> = {};
  priceRows.forEach(r => {
    const s = normalizeSize(r.size);
    const val = Math.round(Number(r.price));
    if (s && val > 0) previewPrices[s] = val;
  });
  const previewSizes = getSortedSizes(previewPrices);
  const previewDefaultSize = getDefaultSelectedSize({
    id: 'preview',
    name: formName || 'Nombre del Perfume',
    price: '$0',
    priceRaw: 0,
    prices: previewPrices,
    image: ''
  });
  const previewPrice = previewPrices[previewDefaultSize] || 0;
  const previewHasDecants = previewSizes.some(isDecantSize);
  const previewImgSrc = formImage || imageUrlInput || FALLBACK_IMAGE;

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Resumen', icon: <LayoutDashboard size={18} /> },
    { id: 'products', label: 'Productos', icon: <Package size={18} />, badge: products.length },
    { id: 'add', label: editingProduct ? 'Editando' : 'Nuevo Perfume', icon: <PlusCircle size={18} /> },
    { id: 'categories', label: 'Categorías', icon: <Tags size={18} />, badge: categories.length },
    { id: 'settings', label: 'Configuración', icon: <Settings size={18} /> }
  ];

  const headerTitle: Record<AdminTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'Panel de Control',
      subtitle: 'Resumen general de tu inventario y accesos rápidos.'
    },
    products: {
      title: 'Gestión de Productos',
      subtitle: `Administra precios, presentaciones y disponibilidad de ${products.length} fragancias.`
    },
    add: {
      title: editingProduct ? `Editar: ${editingProduct.name}` : 'Subir Nuevo Perfume',
      subtitle: editingProduct
        ? 'Actualiza la información y mira los cambios en vivo.'
        : 'Crea un nuevo producto con presentaciones y vista previa instantánea.'
    },
    categories: {
      title: 'Gestión de Categorías',
      subtitle: 'Crea, renombra o elimina filtros — los perfumes se actualizan automáticamente.'
    },
    settings: {
      title: 'Configuración y Base de Datos',
      subtitle: 'Datos de contacto, anuncios, logo, seguridad PIN y sincronización en la nube.'
    }
  };

  return (
    <div className="hp-admin-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Panel Administrativo">
      <div className="hp-admin-shell" onClick={(e) => e.stopPropagation()}>
        {/* Floating Toast */}
        {toast && (
          <div className={`hp-admin-toast is-${toast.type}`} role="status">
            {toast.type === 'success' && <CheckCircle2 size={16} />}
            {toast.type === 'error' && <AlertTriangle size={16} />}
            {toast.type === 'info' && <Sparkles size={16} />}
            <span>{toast.message}</span>
          </div>
        )}

        {/* Custom Confirmation Dialog */}
        {confirmDialog && (
          <div className="hp-confirm-overlay" onClick={() => !isConfirmBusy && setConfirmDialog(null)}>
            <div className="hp-confirm-card" onClick={(e) => e.stopPropagation()}>
              <div className={`hp-confirm-icon is-${confirmDialog.tone || 'danger'}`}>
                {confirmDialog.tone === 'primary' ? <RefreshCw size={22} /> : <AlertTriangle size={22} />}
              </div>
              <h4>{confirmDialog.title}</h4>
              <p>{confirmDialog.description}</p>
              <div className="hp-confirm-actions">
                <button
                  type="button"
                  className="hp-btn-secondary"
                  disabled={isConfirmBusy}
                  onClick={() => setConfirmDialog(null)}
                >
                  {confirmDialog.cancelLabel || 'Cancelar'}
                </button>
                <button
                  type="button"
                  className={confirmDialog.tone === 'primary' ? 'hp-btn-primary' : 'hp-btn-danger'}
                  disabled={isConfirmBusy}
                  onClick={async () => {
                    setIsConfirmBusy(true);
                    try {
                      await confirmDialog.onConfirm();
                    } finally {
                      setIsConfirmBusy(false);
                      setConfirmDialog(null);
                    }
                  }}
                >
                  {isConfirmBusy ? 'Procesando...' : (confirmDialog.confirmLabel || 'Confirmar')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sidebar Navigation (Desktop) / Compact Bar (Mobile) */}
        <aside className="hp-admin-sidebar">
          <div className="hp-admin-brand">
            <img src={settings.siteLogo || FALLBACK_IMAGE} alt="Hermida Perfumes" className="hp-admin-brand-logo" />
            <div className="hp-admin-brand-text">
              <strong>HERMIDA</strong>
              <span>Admin Studio</span>
            </div>
            <button
              type="button"
              className="hp-mobile-close-btn"
              onClick={onClose}
              aria-label="Cerrar panel"
            >
              <X size={20} />
            </button>
          </div>

          <nav className="hp-admin-nav" aria-label="Secciones del panel">
            {navItems.map(item => (
              <button
                key={item.id}
                type="button"
                className={`hp-admin-nav-item ${activeTab === item.id ? 'is-active' : ''}`}
                onClick={() => {
                  if (item.id === 'add' && activeTab !== 'add' && !editingProduct) {
                    resetEditorForNew();
                  }
                  setActiveTab(item.id);
                }}
              >
                <span className="hp-nav-icon">{item.icon}</span>
                <span className="hp-nav-label">{item.label}</span>
                {item.badge !== undefined && (
                  <span className="hp-nav-badge">{item.badge}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="hp-admin-sidebar-footer">
            <div className={`hp-sync-pill ${health?.status === 'ok' ? 'is-online' : 'is-warn'}`}>
              <span className="hp-sync-dot" />
              <span>{health?.status === 'ok' ? 'Neon DB en línea' : 'Verificando nube...'}</span>
            </div>
            <button type="button" className="hp-admin-logout" onClick={onClose}>
              <LogOut size={16} />
              <span>Salir a la tienda</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <section className="hp-admin-main">
          <header className="hp-admin-header">
            <div className="hp-admin-header-info">
              <h2>{headerTitle[activeTab].title}</h2>
              <p>{headerTitle[activeTab].subtitle}</p>
            </div>
            <div className="hp-admin-header-actions">
              <button
                type="button"
                className="hp-icon-action-btn"
                onClick={handleManualSync}
                disabled={isSyncing}
                title="Sincronizar con la nube"
              >
                <RefreshCw size={16} className={isSyncing ? 'is-spinning' : ''} />
                <span className="hp-hide-sm">Sincronizar</span>
              </button>
              {activeTab !== 'add' && (
                <button
                  type="button"
                  className="hp-btn-primary hp-btn-compact"
                  onClick={() => {
                    resetEditorForNew();
                    setActiveTab('add');
                  }}
                >
                  <Plus size={16} />
                  <span className="hp-hide-sm">Nuevo</span>
                </button>
              )}
              <button
                type="button"
                className="hp-admin-close-btn"
                onClick={onClose}
                aria-label="Cerrar panel"
              >
                <X size={20} />
              </button>
            </div>
          </header>

          <div className="hp-admin-scroll">
            {/* TAB: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="hp-tab-pane">
                <div className="hp-kpi-grid">
                  <div className="hp-kpi-card is-obsidian">
                    <div className="hp-kpi-top">
                      <span>Total Perfumes</span>
                      <Package size={18} />
                    </div>
                    <strong className="hp-kpi-value">{stats.total}</strong>
                    <small>{stats.withPromo} con etiqueta promocional</small>
                  </div>
                  <div className="hp-kpi-card">
                    <div className="hp-kpi-top">
                      <span>Activos</span>
                      <CheckCircle2 size={18} className="is-success" />
                    </div>
                    <strong className="hp-kpi-value">{stats.activos}</strong>
                    <small>Disponibles para la venta</small>
                  </div>
                  <div className="hp-kpi-card">
                    <div className="hp-kpi-top">
                      <span>Agotados</span>
                      <AlertTriangle size={18} className="is-danger" />
                    </div>
                    <strong className="hp-kpi-value">{stats.agotados}</strong>
                    <small>{stats.agotados > 0 ? 'Requieren reposición' : 'Todo en stock'}</small>
                  </div>
                  <div className="hp-kpi-card">
                    <div className="hp-kpi-top">
                      <span>Con Decants</span>
                      <Droplets size={18} className="is-gold" />
                    </div>
                    <strong className="hp-kpi-value">{stats.decants}</strong>
                    <small>{stats.botellas} solo botella</small>
                  </div>
                </div>

                <div className="hp-overview-grid">
                  <div className="hp-panel-card">
                    <div className="hp-card-head">
                      <h3>Distribución por Categoría</h3>
                      <button type="button" className="hp-link-btn" onClick={() => setActiveTab('categories')}>
                        Gestionar →
                      </button>
                    </div>
                    <div className="hp-cat-bars">
                      {stats.categoryBreakdown.map(item => {
                        const pct = stats.total > 0 ? Math.round((item.count / stats.total) * 100) : 0;
                        return (
                          <button
                            key={item.name}
                            type="button"
                            className="hp-cat-bar-row"
                            onClick={() => {
                              setCategoryFilter(item.name);
                              setStockFilter('todos');
                              setActiveTab('products');
                            }}
                          >
                            <div className="hp-cat-bar-labels">
                              <span>{item.name}</span>
                              <strong>{item.count} <small>({pct}%)</small></strong>
                            </div>
                            <div className="hp-cat-bar-track">
                              <div className="hp-cat-bar-fill" style={{ width: `${Math.max(pct, item.count > 0 ? 4 : 0)}%` }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="hp-panel-card">
                    <div className="hp-card-head">
                      <h3>Acciones Rápidas</h3>
                    </div>
                    <div className="hp-quick-actions">
                      <button
                        type="button"
                        className="hp-quick-btn"
                        onClick={() => {
                          resetEditorForNew();
                          setActiveTab('add');
                        }}
                      >
                        <span className="hp-quick-icon is-gold"><Plus size={18} /></span>
                        <div>
                          <strong>Subir nuevo perfume</strong>
                          <small>Agrega foto, notas y decants</small>
                        </div>
                      </button>
                      <button type="button" className="hp-quick-btn" onClick={() => setActiveTab('products')}>
                        <span className="hp-quick-icon"><Package size={18} /></span>
                        <div>
                          <strong>Editar catálogo</strong>
                          <small>Precios, stock y promociones</small>
                        </div>
                      </button>
                      <button type="button" className="hp-quick-btn" onClick={() => setActiveTab('categories')}>
                        <span className="hp-quick-icon"><Tags size={18} /></span>
                        <div>
                          <strong>Organizar categorías</strong>
                          <small>{categories.length} categorías activas</small>
                        </div>
                      </button>
                      <button type="button" className="hp-quick-btn" onClick={() => setActiveTab('settings')}>
                        <span className="hp-quick-icon"><Settings size={18} /></span>
                        <div>
                          <strong>WhatsApp, logo y PIN</strong>
                          <small>Ajustes generales de la tienda</small>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="hp-panel-card">
                  <div className="hp-card-head">
                    <h3>{stats.agotados > 0 ? 'Productos Agotados' : 'Últimos en el Catálogo'}</h3>
                    <button
                      type="button"
                      className="hp-link-btn"
                      onClick={() => {
                        setStockFilter(stats.agotados > 0 ? 'agotados' : 'todos');
                        setActiveTab('products');
                      }}
                    >
                      Ver todos →
                    </button>
                  </div>
                  <div className="hp-compact-list">
                    {(stats.agotados > 0
                      ? products.filter(p => p.status === 'agotado').slice(0, 5)
                      : products.slice(0, 5)
                    ).map(p => (
                      <div key={p.id} className="hp-compact-row">
                        <img
                          src={p.image || FALLBACK_IMAGE}
                          alt={p.name}
                          onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                        />
                        <div className="hp-compact-info">
                          <strong>{p.name}</strong>
                          <span>{p.price} · {getProductCategories(p).slice(0, 2).join(', ')}</span>
                        </div>
                        <button
                          type="button"
                          className={`hp-status-pill is-${p.status || 'activo'}`}
                          onClick={() => handleToggleStatus(p)}
                        >
                          {p.status === 'agotado' ? 'Agotado' : 'Activo'}
                        </button>
                        <button
                          type="button"
                          className="hp-mini-icon-btn"
                          onClick={() => openEditorForProduct(p)}
                          title="Editar"
                        >
                          <Edit3 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: PRODUCTS */}
            {activeTab === 'products' && (
              <div className="hp-tab-pane">
                <div className="hp-products-toolbar">
                  <div className="hp-search-box">
                    <Search size={17} />
                    <input
                      type="text"
                      placeholder="Buscar perfume, categoría o nota olfativa..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                      <button type="button" onClick={() => setSearchTerm('')} aria-label="Limpiar búsqueda">
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <select
                    className="hp-select-control"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filtrar por categoría"
                  >
                    <option value="Todas">Todas las categorías</option>
                    {categories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div className="hp-chip-row">
                  <button
                    type="button"
                    className={`hp-filter-pill ${stockFilter === 'todos' ? 'is-active' : ''}`}
                    onClick={() => setStockFilter('todos')}
                  >
                    Todos <span>{products.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`hp-filter-pill ${stockFilter === 'decants' ? 'is-active' : ''}`}
                    onClick={() => setStockFilter('decants')}
                  >
                    Con Decants <span>{stats.decants}</span>
                  </button>
                  <button
                    type="button"
                    className={`hp-filter-pill ${stockFilter === 'botellas' ? 'is-active' : ''}`}
                    onClick={() => setStockFilter('botellas')}
                  >
                    Solo Botella <span>{stats.botellas}</span>
                  </button>
                  <button
                    type="button"
                    className={`hp-filter-pill ${stockFilter === 'agotados' ? 'is-active' : ''}`}
                    onClick={() => setStockFilter('agotados')}
                  >
                    Agotados <span>{stats.agotados}</span>
                  </button>
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="hp-empty-box">
                    <Package size={36} />
                    <h4>No encontramos perfumes</h4>
                    <p>Prueba ajustando los filtros o la búsqueda.</p>
                    <button
                      type="button"
                      className="hp-btn-secondary"
                      onClick={() => {
                        setSearchTerm('');
                        setStockFilter('todos');
                        setCategoryFilter('Todas');
                      }}
                    >
                      Limpiar filtros
                    </button>
                  </div>
                ) : (
                  <div className="hp-products-table">
                    {filteredProducts.map(product => {
                      const sizes = getSortedSizes(product.prices);
                      const hasDec = isProductDecant(product);
                      const cats = getProductCategories(product);
                      return (
                        <div key={product.id} className={`hp-product-row ${product.status === 'agotado' ? 'is-out' : ''}`}>
                          <img
                            src={product.image || FALLBACK_IMAGE}
                            alt={product.name}
                            className="hp-product-thumb"
                            onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                          />
                          <div className="hp-product-meta">
                            <div className="hp-product-name-row">
                              <h4>{product.name}</h4>
                              {product.promotion && (
                                <span className="hp-badge-promo">{product.promotion}</span>
                              )}
                            </div>
                            <div className="hp-product-tags">
                              {cats.slice(0, 3).map(c => (
                                <span key={c} className="hp-tag-cat">{c}</span>
                              ))}
                              {hasDec ? (
                                <span className="hp-tag-decant">Decants</span>
                              ) : (
                                <span className="hp-tag-bottle">Botella</span>
                              )}
                            </div>
                            <div className="hp-product-prices-line">
                              {sizes.length > 0 && product.prices
                                ? sizes.map(sz => (
                                    <span key={sz} className="hp-price-chip">
                                      {sz}: <strong>{formatCOP(product.prices![sz])}</strong>
                                    </span>
                                  ))
                                : <strong>{product.price}</strong>}
                            </div>
                          </div>

                          <div className="hp-product-actions">
                            <button
                              type="button"
                              className={`hp-status-pill is-${product.status || 'activo'}`}
                              onClick={() => handleToggleStatus(product)}
                              title="Cambiar disponibilidad"
                            >
                              {product.status === 'agotado' ? 'AGOTADO' : 'ACTIVO'}
                            </button>
                            <button
                              type="button"
                              className="hp-action-btn is-edit"
                              onClick={() => openEditorForProduct(product)}
                              title="Editar producto"
                              aria-label={`Editar ${product.name}`}
                            >
                              <Edit3 size={16} />
                            </button>
                            <button
                              type="button"
                              className="hp-action-btn is-delete"
                              onClick={() => requestDeleteProduct(product)}
                              title="Eliminar producto"
                              aria-label={`Eliminar ${product.name}`}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB: ADD / EDIT PRODUCT */}
            {activeTab === 'add' && (
              <div className="hp-tab-pane">
                <div className="hp-editor-layout">
                  <form onSubmit={handleSaveProduct} className="hp-editor-form">
                    <div className="hp-panel-card">
                      <h3 className="hp-section-title">Información Básica</h3>

                      <div className="hp-field">
                        <label htmlFor="hp-prod-name">Nombre del Perfume *</label>
                        <input
                          id="hp-prod-name"
                          type="text"
                          required
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder="Ej: CLUB DE NUIT INTENSE MAN"
                        />
                      </div>

                      <div className="hp-field-row">
                        <div className="hp-field">
                          <label htmlFor="hp-prod-status">Estado de Disponibilidad</label>
                          <select
                            id="hp-prod-status"
                            value={formStatus}
                            onChange={(e) => setFormStatus(e.target.value as ProductStatus)}
                          >
                            <option value="activo">Activo (Disponible)</option>
                            <option value="agotado">Agotado (Sin stock)</option>
                          </select>
                        </div>

                        <div className="hp-field">
                          <label htmlFor="hp-prod-promo">Etiqueta Especial (Opcional)</label>
                          <input
                            id="hp-prod-promo"
                            type="text"
                            value={formPromotion}
                            onChange={(e) => setFormPromotion(e.target.value)}
                            placeholder="Ej: TOP VENTAS, NUEVO, -20%"
                          />
                        </div>
                      </div>

                      <div className="hp-field">
                        <label htmlFor="hp-prod-desc">Descripción y Notas Olfativas</label>
                        <textarea
                          id="hp-prod-desc"
                          rows={3}
                          value={formDescription}
                          onChange={(e) => setFormDescription(e.target.value)}
                          placeholder="Describe la salida, corazón, fondo, ocasión y longevidad..."
                        />
                      </div>
                    </div>

                    <div className="hp-panel-card">
                      <h3 className="hp-section-title">Categorías y Etiquetas</h3>
                      <div className="hp-category-picker">
                        {categories.map(cat => {
                          const selected = formCategories.includes(cat);
                          return (
                            <button
                              key={cat}
                              type="button"
                              className={`hp-pick-pill ${selected ? 'is-selected' : ''}`}
                              onClick={() =>
                                setFormCategories(prev =>
                                  prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
                                )
                              }
                            >
                              {selected && <Check size={14} />}
                              <span>{cat}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="hp-inline-add">
                        <input
                          type="text"
                          value={inlineCategory}
                          onChange={(e) => setInlineCategory(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddInlineCategory();
                            }
                          }}
                          placeholder="+ Crear nueva categoría al instante..."
                        />
                        <button type="button" className="hp-btn-secondary" onClick={handleAddInlineCategory}>
                          Crear y Asignar
                        </button>
                      </div>
                    </div>

                    <div className="hp-panel-card">
                      <h3 className="hp-section-title">Presentaciones y Precios (COP) *</h3>
                      <div className="hp-preset-sizes">
                        {['100ml', '50ml', '10ml', '5ml', '3ml', ''].map(sz => (
                          <button
                            key={sz || 'custom'}
                            type="button"
                            className="hp-preset-btn"
                            onClick={() => handleAddSizeRow(sz)}
                          >
                            {sz ? `+ ${sz}` : '+ Otro tamaño'}
                          </button>
                        ))}
                      </div>

                      <div className="hp-price-rows">
                        {priceRows.map((row) => {
                          const isDec = row.size ? isDecantSize(row.size) : false;
                          return (
                            <div key={row.uid} className="hp-price-row">
                              <input
                                type="text"
                                className="hp-size-input"
                                placeholder="Ej: 100ml"
                                value={row.size}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPriceRows(prev =>
                                    prev.map(r => (r.uid === row.uid ? { ...r, size: val } : r))
                                  );
                                }}
                                required
                              />
                              <div className="hp-money-input-wrap">
                                <span>$</span>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min="1"
                                  placeholder="Precio en COP"
                                  value={row.price}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPriceRows(prev =>
                                      prev.map(r => (r.uid === row.uid ? { ...r, price: val } : r))
                                    );
                                  }}
                                  required
                                />
                              </div>
                              {row.size.trim() && (
                                <span className={`hp-type-badge ${isDec ? 'is-decant' : 'is-bottle'}`}>
                                  {isDec ? 'Decant' : 'Botella'}
                                </span>
                              )}
                              <button
                                type="button"
                                className="hp-row-del-btn"
                                disabled={priceRows.length === 1}
                                onClick={() => setPriceRows(prev => prev.filter(r => r.uid !== row.uid))}
                                title="Eliminar presentación"
                              >
                                <X size={16} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="hp-panel-card">
                      <h3 className="hp-section-title">Imagen del Producto *</h3>
                      <div className="hp-upload-zone">
                        {formImage ? (
                          <div className="hp-upload-preview">
                            <img src={formImage} alt="Vista previa" />
                            <button
                              type="button"
                              className="hp-remove-img-btn"
                              onClick={() => {
                                setFormImage('');
                                setImageUrlInput('');
                              }}
                              title="Quitar imagen"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div className="hp-upload-placeholder">
                            <ImageIcon size={28} />
                            <span>Sube una foto optimizada automáticamente</span>
                          </div>
                        )}

                        <div className="hp-upload-controls">
                          <label className="hp-btn-secondary hp-upload-label">
                            <UploadCloud size={17} />
                            <span>{isUploading ? 'Optimizando...' : (formImage ? 'Cambiar imagen' : 'Seleccionar imagen')}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={isUploading}
                              hidden
                              onChange={(e) => {
                                handleImageFileChange(e.target.files?.[0], false);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <input
                            type="url"
                            placeholder="O pega una URL directa (https://...)"
                            value={imageUrlInput}
                            onChange={(e) => {
                              const val = e.target.value;
                              setImageUrlInput(val);
                              if (val.trim().startsWith('http')) {
                                setFormImage(val.trim());
                              } else if (!val.trim() && !formImage.startsWith('data:')) {
                                setFormImage('');
                              }
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="hp-editor-actions">
                      <button
                        type="button"
                        className="hp-btn-secondary"
                        onClick={() => {
                          resetEditorForNew();
                          setActiveTab('products');
                        }}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="hp-btn-primary"
                        disabled={isSavingProduct || isUploading}
                      >
                        <Save size={17} />
                        <span>
                          {isSavingProduct
                            ? 'Guardando...'
                            : editingProduct
                              ? 'Guardar Cambios'
                              : 'Publicar Perfume'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {/* Live Preview */}
                  <aside className="hp-editor-preview">
                    <span className="hp-preview-eyebrow">VISTA PREVIA EN TIENDA</span>
                    <div className="hp-live-card">
                      <div className="hp-live-card-img">
                        {formPromotion.trim() && (
                          <span className="hp-live-badge">{formPromotion.trim()}</span>
                        )}
                        {formStatus === 'agotado' && (
                          <span className="hp-live-badge is-out">AGOTADO</span>
                        )}
                        <img
                          src={previewImgSrc}
                          alt={formName || 'Perfume'}
                          onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                        />
                      </div>
                      <div className="hp-live-card-body">
                        <div className="hp-live-meta">
                          <span>{formCategories[0] || categories[0] || 'Perfume'}</span>
                          {previewHasDecants && <span className="hp-live-decant">Decant disponible</span>}
                        </div>
                        <h4>{formName.trim() || 'Nombre del Perfume'}</h4>
                        <div className="hp-live-price">
                          <strong>{formatCOP(previewPrice)}</strong>
                          <span>· {getSizeLabel(previewDefaultSize)}</span>
                        </div>
                        {previewSizes.length > 1 && (
                          <div className="hp-live-sizes">
                            {previewSizes.map(sz => (
                              <span key={sz} className={sz === previewDefaultSize ? 'is-active' : ''}>{sz}</span>
                            ))}
                          </div>
                        )}
                        <div className="hp-live-btn">
                          {formStatus === 'agotado' ? 'AGOTADO' : `+ AGREGAR (${previewDefaultSize})`}
                        </div>
                      </div>
                    </div>
                  </aside>
                </div>
              </div>
            )}

            {/* TAB: CATEGORIES */}
            {activeTab === 'categories' && (
              <div className="hp-tab-pane">
                <div className="hp-panel-card">
                  <h3 className="hp-section-title">Crear Nueva Categoría</h3>
                  <div className="hp-inline-add">
                    <input
                      type="text"
                      placeholder="Ej: Nicho, Dulces, Verano, Exclusivos..."
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCreateCategory(newCategoryName);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="hp-btn-primary"
                      disabled={isCategoryBusy}
                      onClick={() => handleCreateCategory(newCategoryName)}
                    >
                      <Plus size={16} />
                      <span>Agregar</span>
                    </button>
                  </div>
                </div>

                <div className="hp-panel-card">
                  <div className="hp-card-head">
                    <h3>Categorías Activas ({categories.length})</h3>
                  </div>
                  <div className="hp-cat-list">
                    {categories.map(cat => {
                      const count = products.filter(p => {
                        if (cat.toLowerCase() === 'decants') {
                          return isProductDecant(p) || getProductCategories(p).some(c => c.toLowerCase() === 'decants');
                        }
                        return getProductCategories(p).some(c => c.toLowerCase() === cat.toLowerCase());
                      }).length;
                      const isEditing = editingCatOldName === cat;

                      return (
                        <div key={cat} className="hp-cat-row">
                          {isEditing ? (
                            <div className="hp-cat-edit-inline">
                              <input
                                type="text"
                                value={editingCatNewName}
                                autoFocus
                                onChange={(e) => setEditingCatNewName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleRenameCategory(cat, editingCatNewName);
                                  if (e.key === 'Escape') setEditingCatOldName(null);
                                }}
                              />
                              <button
                                type="button"
                                className="hp-btn-primary hp-btn-compact"
                                disabled={isCategoryBusy}
                                onClick={() => handleRenameCategory(cat, editingCatNewName)}
                              >
                                <Check size={15} />
                                <span>Guardar</span>
                              </button>
                              <button
                                type="button"
                                className="hp-btn-secondary hp-btn-compact"
                                onClick={() => setEditingCatOldName(null)}
                              >
                                <X size={15} />
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="hp-cat-info">
                                <span className="hp-cat-icon"><Tags size={16} /></span>
                                <strong>{cat}</strong>
                                <span className="hp-count-pill">
                                  {count} {count === 1 ? 'perfume' : 'perfumes'}
                                </span>
                              </div>
                              <div className="hp-cat-actions">
                                <button
                                  type="button"
                                  className="hp-btn-secondary hp-btn-compact"
                                  onClick={() => {
                                    setEditingCatOldName(cat);
                                    setEditingCatNewName(cat);
                                  }}
                                >
                                  <Edit3 size={14} />
                                  <span className="hp-hide-sm">Renombrar</span>
                                </button>
                                <button
                                  type="button"
                                  className="hp-action-btn is-delete"
                                  onClick={() => requestDeleteCategory(cat)}
                                  title={`Eliminar ${cat}`}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="hp-panel-card is-warm">
                  <h3 className="hp-section-title">Sugerencias Rápidas</h3>
                  <div className="hp-preset-sizes">
                    {SUGGESTED_CATEGORIES.map(sug => {
                      const exists = categories.some(c => c.toLowerCase() === sug.toLowerCase());
                      return (
                        <button
                          key={sug}
                          type="button"
                          disabled={exists || isCategoryBusy}
                          className={`hp-suggestion-chip ${exists ? 'is-added' : ''}`}
                          onClick={() => handleCreateCategory(sug)}
                        >
                          {exists ? `✓ ${sug}` : `+ ${sug}`}
                        </button>
                      );
                    })}
                  </div>
                  <div className="hp-preset-packs">
                    <button
                      type="button"
                      className="hp-btn-secondary"
                      onClick={() => requestApplyCategoryPreset(CLASSIC_CATEGORIES, 'las 6 categorías clásicas')}
                    >
                      Restablecer clásicas (6)
                    </button>
                    <button
                      type="button"
                      className="hp-btn-secondary"
                      onClick={() => requestApplyCategoryPreset(FULL_CATEGORIES, 'el pack completo de 10 categorías')}
                    >
                      Pack completo (10)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SETTINGS */}
            {activeTab === 'settings' && (
              <div className="hp-tab-pane hp-settings-grid">
                <form onSubmit={handleSaveSettings} className="hp-panel-card">
                  <h3 className="hp-section-title">
                    <Phone size={17} /> Contacto y Redes
                  </h3>

                  <div className="hp-field">
                    <label htmlFor="hp-set-phone">WhatsApp de Pedidos (con indicativo)</label>
                    <input
                      id="hp-set-phone"
                      type="tel"
                      required
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="573144679154"
                    />
                  </div>

                  <div className="hp-field-row">
                    <div className="hp-field">
                      <label htmlFor="hp-set-ig">Enlace Instagram</label>
                      <input
                        id="hp-set-ig"
                        type="url"
                        value={instagramInput}
                        onChange={(e) => setInstagramInput(e.target.value)}
                        placeholder="https://instagram.com/..."
                      />
                    </div>
                    <div className="hp-field">
                      <label htmlFor="hp-set-tk">Enlace TikTok</label>
                      <input
                        id="hp-set-tk"
                        type="url"
                        value={tiktokInput}
                        onChange={(e) => setTiktokInput(e.target.value)}
                        placeholder="https://tiktok.com/@..."
                      />
                    </div>
                  </div>

                  <div className="hp-field">
                    <label>
                      <Megaphone size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      Barra de Anuncios Superior
                    </label>
                    <div className="hp-ann-list">
                      {announcementsList.map((ann, idx) => (
                        <span key={`${ann}_${idx}`} className="hp-ann-chip">
                          <span>{ann}</span>
                          <button
                            type="button"
                            onClick={() => setAnnouncementsList(prev => prev.filter((_, i) => i !== idx))}
                            aria-label="Eliminar anuncio"
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="hp-inline-add">
                      <input
                        type="text"
                        value={newAnnouncement}
                        onChange={(e) => setNewAnnouncement(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddAnnouncement();
                          }
                        }}
                        placeholder="Nuevo anuncio (ej: Envíos gratis desde $200.000)"
                      />
                      <button type="button" className="hp-btn-secondary" onClick={handleAddAnnouncement}>
                        Añadir
                      </button>
                    </div>
                  </div>

                  <button type="submit" className="hp-btn-primary hp-full" disabled={isSavingSettings}>
                    <Save size={16} />
                    <span>{isSavingSettings ? 'Guardando...' : 'Guardar Configuración General'}</span>
                  </button>
                </form>

                <div className="hp-settings-side">
                  <div className="hp-panel-card">
                    <h3 className="hp-section-title">Logo de la Tienda</h3>
                    <div className="hp-logo-editor">
                      <img
                        src={settings.siteLogo || FALLBACK_IMAGE}
                        alt="Logo actual"
                        className="hp-logo-preview"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                      />
                      <div className="hp-logo-actions">
                        <p>Se muestra en el encabezado, pie de página y vista de respaldo.</p>
                        <label className="hp-btn-secondary hp-upload-label">
                          <UploadCloud size={16} />
                          <span>{isUploading ? 'Subiendo...' : 'Cambiar logo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploading}
                            hidden
                            onChange={(e) => {
                              handleImageFileChange(e.target.files?.[0], true);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleUpdatePin} className="hp-panel-card">
                    <h3 className="hp-section-title">
                      <ShieldCheck size={17} /> Seguridad (PIN de 4 Dígitos)
                    </h3>
                    <div className="hp-field-row">
                      <div className="hp-field">
                        <label htmlFor="hp-new-pin">Nuevo PIN</label>
                        <input
                          id="hp-new-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          placeholder="••••"
                          value={newPin}
                          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        />
                      </div>
                      <div className="hp-field">
                        <label htmlFor="hp-confirm-pin">Confirmar PIN</label>
                        <input
                          id="hp-confirm-pin"
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          placeholder="••••"
                          value={confirmPin}
                          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        />
                      </div>
                    </div>
                    <button type="submit" className="hp-btn-secondary hp-full" disabled={isSavingPin}>
                      {isSavingPin ? 'Actualizando...' : 'Actualizar PIN'}
                    </button>
                  </form>

                  <div className="hp-panel-card is-warm">
                    <h3 className="hp-section-title">
                      <Database size={17} /> Base de Datos y Respaldo
                    </h3>
                    <div className="hp-db-status-box">
                      <div>
                        <span className={`hp-sync-dot ${health?.status === 'ok' ? 'is-online' : 'is-warn'}`} />
                        <strong>{health?.status === 'ok' ? 'Conectada a Neon PostgreSQL' : 'Estado pendiente'}</strong>
                      </div>
                      {health?.productsCount !== undefined && (
                        <span>{health.productsCount} registros en nube</span>
                      )}
                    </div>
                    <p className="hp-muted-note">
                      Sincroniza los {initialProductsSeed.length} perfumes base verificados en la base de datos si necesitas restaurar el catálogo inicial.
                    </p>
                    {restoreProgress && (
                      <div className="hp-restore-progress">
                        <div className="hp-cat-bar-track">
                          <div
                            className="hp-cat-bar-fill"
                            style={{ width: `${Math.round((restoreProgress.done / restoreProgress.total) * 100)}%` }}
                          />
                        </div>
                        <small>{restoreProgress.done} / {restoreProgress.total} sincronizados</small>
                      </div>
                    )}
                    <div className="hp-db-actions">
                      <button
                        type="button"
                        className="hp-btn-secondary"
                        onClick={handleManualSync}
                        disabled={isSyncing || isRestoring}
                      >
                        <RefreshCw size={15} className={isSyncing ? 'is-spinning' : ''} />
                        <span>Sincronizar ahora</span>
                      </button>
                      <button
                        type="button"
                        className="hp-btn-primary"
                        onClick={requestRestoreCatalog}
                        disabled={isRestoring}
                      >
                        <ExternalLink size={15} />
                        <span>{isRestoring ? 'Restaurando...' : `Restaurar base (${initialProductsSeed.length})`}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
