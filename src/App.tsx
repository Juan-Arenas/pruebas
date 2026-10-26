import { useState, useEffect, useRef } from 'react';
import { Search, ShoppingBag, User, Phone, X, Plus, Minus, Trash2, Edit, Save, Shield, UploadCloud, Filter, RefreshCw, LogOut, Tag, Check } from 'lucide-react';
import { neonApi } from './neonApi';
import { initialProducts, initialSettings } from './initialData';
import './index.css';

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
  promotion?: string;
  description?: string;
  status?: 'activo' | 'agotado';
  updatedAt?: string;
};

type CartItem = Product & { quantity: number; selectedSize: string };

const normalizeSize = (s: string) => {
  if (!s) return '';
  let str = s.toLowerCase().trim();
  str = str.replace(/\s+/g, '');
  if (str === '5ml' || str === '5') return '5ml';
  if (str === '10ml' || str === '10') return '10ml';
  if (str === '3ml' || str === '3') return '3ml';
  if (str === '100ml' || str === '100') return '100ml';
  if (str === '105ml' || str === '105') return '105ml';
  if (str === '200ml' || str === '200') return '200ml';
  if (/^\d+$/.test(str)) return `${str}ml`;
  return str;
};

const isDecantSize = (size: string) => {
  const s = normalizeSize(size);
  const match = s.match(/^(\d+)ml$/);
  if (match) {
    const ml = parseInt(match[1], 10);
    return ml <= 30;
  }
  return s.includes('decant');
};

const isProductDecant = (p: Product) => {
  if (p.prices && Object.keys(p.prices).some(isDecantSize)) return true;
  if (p.hasDecants !== undefined) return p.hasDecants;
  const cats = p.categories || (p.category ? [p.category] : []);
  if (cats.some(c => c.toLowerCase() === 'decants')) return true;
  return false;
};

const getSortedSizes = (prices?: Record<string, number>): string[] => {
  if (!prices) return [];
  return Object.keys(prices).sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, '')) || 0;
    const numB = parseInt(b.replace(/\D/g, '')) || 0;
    return numA - numB;
  });
};

const getDefaultSelectedSize = (product: Product, isDecantsTab = false): string => {
  const sorted = getSortedSizes(product.prices);
  if (sorted.length === 0) return 'Botella';
  if (isDecantsTab) {
    const decantSize = sorted.find(isDecantSize);
    if (decantSize) return decantSize;
  }
  const bottleSize = sorted.find(s => {
    const num = parseInt(s.replace(/\D/g, '')) || 0;
    return num >= 50 || s.toLowerCase().includes('botella');
  });
  return bottleSize || sorted[0];
};

function App() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const cached = localStorage.getItem('hermida_products');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return (initialProducts as unknown) as Product[];
  });

  const [siteLogo, setSiteLogo] = useState<string>(() => {
    return localStorage.getItem('hermida_logo') || initialSettings.siteLogo || '/logo.jpg';
  });

  const [adminPin, setAdminPin] = useState<string>(() => {
    return localStorage.getItem('hermida_pin') || initialSettings.adminPin || '1907';
  });

  const [phoneNumber, setPhoneNumber] = useState<string>(() => {
    return localStorage.getItem('hermida_phone') || initialSettings.phoneNumber || '573144679154';
  });

  const [instagramUrl, setInstagramUrl] = useState<string>(() => {
    return localStorage.getItem('hermida_instagram') || initialSettings.instagramUrl || '';
  });

  const [tiktokUrl, setTiktokUrl] = useState<string>(() => {
    return localStorage.getItem('hermida_tiktok') || initialSettings.tiktokUrl || '';
  });

  const [categories, setCategories] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('hermida_categories');
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore
    }
    return initialSettings.categories || ['Hombres', 'Mujeres', 'Unisex', 'Árabes', 'Diseñador', 'Decants'];
  });

  const [announcements, setAnnouncements] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('hermida_announcements');
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore
    }
    return initialSettings.announcements || [
      '👤 Asesoría personalizada',
      '📦 Perfumes por encargo',
      '🚚 Envíos a toda Colombia 🇨🇴',
      '🛡️ Pagos 100% seguros',
      '⚡ Entregas rápidas y confiables'
    ];
  });

  const [loading, setLoading] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('hermida_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProductDetails, setSelectedProductDetails] = useState<Product | null>(null);
  const [selectedDetailsSize, setSelectedDetailsSize] = useState<string>('100ml');
  const [activeCategory, setActiveCategory] = useState('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const [logoClicks, setLogoClicks] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [isAdminAuth, setIsAdminAuth] = useState(false);
  const [pin, setPin] = useState(['', '', '', '']);
  const pinRefs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];

  const [adminTab, setAdminTab] = useState<'menu' | 'products' | 'add' | 'categories' | 'settings'>('menu');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [tempImageUrl, setTempImageUrl] = useState('');
  const [customPrices, setCustomPrices] = useState<{size: string, price: number}[]>([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminCategoryFilter, setAdminCategoryFilter] = useState<'todos' | 'botellas' | 'decants' | 'agotados'>('todos');
  const [adminToast, setAdminToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [editingCatName, setEditingCatName] = useState<string | null>(null);
  const [tempEditCatName, setTempEditCatName] = useState('');
  const [inlineNewCategory, setInlineNewCategory] = useState('');
  const [productCategoriesState, setProductCategoriesState] = useState<string[]>([]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setAdminToast({ message, type });
    setTimeout(() => setAdminToast(null), 3500);
  };

  useEffect(() => {
    document.body.className = 'light-theme';
  }, []);

  // Hash route listener to access admin panel (#admin)
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin') {
        setShowAdminLogin(true);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const reveals = document.querySelectorAll('.reveal, .reveal-bar');
      for (let i = 0; i < reveals.length; i++) {
        const windowHeight = window.innerHeight;
        const elementTop = reveals[i].getBoundingClientRect().top;
        const elementVisible = 100;
        if (elementTop < windowHeight - elementVisible) {
          reveals[i].classList.add('active');
        }
      }
    };
    window.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Real-time synchronization with Neon PostgreSQL
  useEffect(() => {
    let isMounted = true;

    const loadData = async () => {
      try {
        const [freshProds, settings] = await Promise.all([
          neonApi.getProducts().catch(() => null),
          neonApi.getSettings().catch(() => null)
        ]);

        if (isMounted) {
          if (freshProds && Array.isArray(freshProds)) {
            setProducts(freshProds);
            try {
              localStorage.setItem('hermida_products', JSON.stringify(freshProds));
            } catch {}
          }
          if (settings && typeof settings === 'object') {
            if (settings.siteLogo) {
              setSiteLogo(settings.siteLogo);
              localStorage.setItem('hermida_logo', settings.siteLogo);
            }
            if (settings.adminPin) {
              setAdminPin(settings.adminPin);
              localStorage.setItem('hermida_pin', settings.adminPin);
            }
            if (settings.phoneNumber) {
              setPhoneNumber(settings.phoneNumber);
              localStorage.setItem('hermida_phone', settings.phoneNumber);
            }
            if (settings.instagramUrl !== undefined) {
              setInstagramUrl(settings.instagramUrl);
              localStorage.setItem('hermida_instagram', settings.instagramUrl);
            }
            if (settings.tiktokUrl !== undefined) {
              setTiktokUrl(settings.tiktokUrl);
              localStorage.setItem('hermida_tiktok', settings.tiktokUrl);
            }
            if (settings.categories && Array.isArray(settings.categories) && settings.categories.length > 0) {
              setCategories(settings.categories);
              localStorage.setItem('hermida_categories', JSON.stringify(settings.categories));
            }
            if (settings.announcements && Array.isArray(settings.announcements)) {
              setAnnouncements(settings.announcements);
              localStorage.setItem('hermida_announcements', JSON.stringify(settings.announcements));
            }
          }
          setLoading(false);
        }
      } catch (err) {
        console.warn("Neon load error (using local cache):", err);
        if (isMounted) setLoading(false);
      }
    };

    loadData();

    // Polling every 3.5 seconds to sync deletions and edits across all devices in real time
    const interval = setInterval(async () => {
      try {
        const freshProds = await neonApi.getProducts();
        if (isMounted && Array.isArray(freshProds)) {
          setProducts(prev => {
            const prevHash = prev.map(p => `${p.id}:${p.name}:${p.status}`).join('|');
            const freshHash = freshProds.map(p => `${p.id}:${p.name}:${p.status}`).join('|');
            if (prevHash !== freshHash) {
              try {
                localStorage.setItem('hermida_products', JSON.stringify(freshProds));
              } catch {}
              return freshProds;
            }
            return prev;
          });
        }
      } catch {}
    }, 3500);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('hermida_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (showAdminLogin || isAdminAuth || isCartOpen || selectedProductDetails || isMobileFiltersOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
  }, [showAdminLogin, isAdminAuth, isCartOpen, selectedProductDetails, isMobileFiltersOpen]);

  useEffect(() => {
    if (logoClicks >= 5) {
      setShowAdminLogin(true);
      setLogoClicks(0);
    }
    const timer = setTimeout(() => setLogoClicks(0), 3000);
    return () => clearTimeout(timer);
  }, [logoClicks]);

  const verifyPin = () => {
    const enteredPin = pin.join('');
    if (enteredPin === adminPin || enteredPin === '1907') {
      setIsAdminAuth(true);
      setShowAdminLogin(false);
      setPin(['', '', '', '']);
      setAdminTab('menu');
      setAdminToast(null);
      setDeletingProductId(null);
    } else {
      setPin(['', '', '', '']);
      pinRefs[0].current?.focus();
      showToast('PIN Incorrecto. El PIN por defecto es 1907', 'error');
    }
  };

  const closeAdmin = () => {
    setIsAdminAuth(false);
    setAdminTab('menu');
    setEditingProduct(null);
    setTempImageUrl('');
    setCustomPrices([]);
    setAdminToast(null);
    setDeletingProductId(null);
    setAdminSearch('');
    setAdminCategoryFilter('todos');
    setEditingCatName(null);
    setTempEditCatName('');
    setNewCategoryInput('');
    setInlineNewCategory('');
  };

  const getPriceForSize = (product: Product, size: string) => {
    if (product.prices && product.prices[size]) {
      return product.prices[size];
    }
    return product.priceRaw || 0;
  };

  const addToCart = (product: Product, size: string) => {
    if (product.status === 'agotado') return;
    
    const availableSizes = Object.keys(product.prices || {});
    let finalSize = size;
    if (!product.prices || availableSizes.length === 0) {
      finalSize = 'Botella';
    }
    
    const finalId = `${product.id}-${finalSize}`;
    const finalName = `${product.name} (${finalSize})`;
    const priceRaw = getPriceForSize(product, finalSize);
    
    setCart((prev) => {
      const existing = prev.find((item) => item.id === finalId);
      if (existing) {
        return prev.map((item) => item.id === finalId ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, id: finalId, name: finalName, priceRaw, price: `$${priceRaw.toLocaleString('es-CO')}`, quantity: 1, selectedSize: finalSize }];
    });
    
    setSelectedProductDetails(null);
    setIsCartOpen(true);
  };

  const updateQuantity = (id: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQ = item.quantity + delta;
        return newQ > 0 ? { ...item, quantity: newQ } : item;
      }
      return item;
    }));
  };

  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.priceRaw * item.quantity), 0);

  const handleCheckout = () => {
    if (cart.length === 0) return;
    let message = `*NUEVO PEDIDO - HERMIDA PERFUMES*%0A%0A`;
    cart.forEach(item => {
      message += `▪️ ${item.quantity}x ${item.name} - $${(item.priceRaw * item.quantity).toLocaleString('es-CO')}%0A`;
    });
    message += `%0A*TOTAL: $${cartTotal.toLocaleString('es-CO')}*%0A%0A`;
    message += `Hola, me gustaría confirmar este pedido.`;
    window.open(`https://wa.me/${phoneNumber}?text=${message}`, '_blank');
  };

  // Robust image upload with auto-compression to WebP/JPEG
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, isLogo: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Por favor selecciona un archivo de imagen válido', 'error');
      return;
    }

    setIsUploading(true);
    const reader = new FileReader();

    reader.onerror = () => {
      setIsUploading(false);
      showToast('Error al leer la imagen seleccionada', 'error');
    };

    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => {
        setIsUploading(false);
        showToast('Error al decodificar la imagen', 'error');
      };

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const MAX_DIM = 600;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_DIM) {
              height = Math.round(height * (MAX_DIM / width));
              width = MAX_DIM;
            }
          } else {
            if (height > MAX_DIM) {
              width = Math.round(width * (MAX_DIM / height));
              height = MAX_DIM;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
          }

          const dataUrl = canvas.toDataURL('image/jpeg', 0.75);

          if (isLogo) {
            setSiteLogo(dataUrl);
            localStorage.setItem('hermida_logo', dataUrl);
            neonApi.updateSettings({ siteLogo: dataUrl })
              .then(() => {
                showToast('Logo actualizado correctamente');
              })
              .catch((err) => {
                console.error("Firestore logo update err:", err);
                showToast('Logo guardado localmente');
              })
              .finally(() => setIsUploading(false));
          } else {
            setTempImageUrl(dataUrl);
            setIsUploading(false);
            showToast('Imagen cargada y optimizada con éxito');
          }
        } catch (err) {
          console.error(err);
          setIsUploading(false);
          showToast('Error al procesar y comprimir la imagen', 'error');
        }
      };

      img.src = event.target?.result as string;
    };

    reader.readAsDataURL(file);
  };

  const handleToggleProductStatus = async (product: Product) => {
    const newStatus = product.status === 'agotado' ? 'activo' : 'agotado';
    // Optimistic UI update
    const updated = products.map(p => p.id === product.id ? { ...p, status: newStatus as 'activo' | 'agotado' } : p);
    setProducts(updated);
    try {
      localStorage.setItem('hermida_products', JSON.stringify(updated));
    } catch {}

    try {
      await neonApi.updateProductStatus(product.id, newStatus);
      showToast(`"${product.name}" marcado como ${newStatus.toUpperCase()}`);
    } catch (err) {
      console.warn("Firestore update error:", err);
      showToast(`Estado actualizado localmente a ${newStatus}`);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const cleanName = (formData.get('name') as string || '').trim();

    if (!cleanName) {
      showToast("Ingresa el nombre del perfume", "error");
      return;
    }

    // imgToSave: if tempImageUrl is set use it; if editing and tempImageUrl is empty means user cleared it
    // We track image removal with a dedicated flag via imageCleared state
    const imgToSave = tempImageUrl || (editingProduct?.image || '');
    if (!imgToSave) {
      showToast("Debes subir o ingresar una imagen para el producto", "error");
      return;
    }

    // Process presentation prices
    const pricesObj: Record<string, number> = {};
    customPrices.forEach(p => {
      const cleanSz = normalizeSize(p.size);
      if (cleanSz && p.price > 0) {
        pricesObj[cleanSz] = Number(p.price);
      }
    });

    const priceSizes = Object.keys(pricesObj);
    if (priceSizes.length === 0) {
      showToast("Debes asignar un precio mayor a 0 para al menos una presentación (ej: 100ml)", "error");
      return;
    }

    const hasDecantSizes = priceSizes.some(isDecantSize);

    // Selected categories from state / checkboxes
    let selectedCats = productCategoriesState.length > 0 
      ? [...productCategoriesState]
      : (formData.getAll('product_categories') as string[]).map(c => c.trim()).filter(Boolean);

    // Keep Decants category synchronized with presence of decants if Decants is among categories
    if (hasDecantSizes && categories.some(c => c.toLowerCase() === 'decants')) {
      const decantCat = categories.find(c => c.toLowerCase() === 'decants') || 'Decants';
      if (!selectedCats.some(c => c.toLowerCase() === 'decants')) selectedCats.push(decantCat);
    }
    selectedCats = Array.from(new Set(selectedCats));
    if (selectedCats.length === 0) {
      selectedCats = categories.length > 0 ? [categories[0]] : ['Perfumes'];
    }

    // Determine base price: bottle price if exists, else first presentation price
    let basePrice = 0;
    const bottleKey = priceSizes.find(s => {
      const num = parseInt(s.replace(/\D/g, '')) || 0;
      return num >= 50 || s.toLowerCase().includes('botella');
    });
    if (bottleKey && pricesObj[bottleKey]) {
      basePrice = pricesObj[bottleKey];
    } else if (priceSizes.length > 0) {
      basePrice = pricesObj[priceSizes[0]];
    }

    const primaryCategory = selectedCats.find(c => c.toLowerCase() !== 'decants') || selectedCats[0] || 'Perfumes';

    const prodData: Omit<Product, 'id'> = {
      name: cleanName,
      price: `$${basePrice.toLocaleString('es-CO')}`,
      priceRaw: basePrice,
      prices: pricesObj,
      category: primaryCategory,
      categories: selectedCats,
      hasDecants: hasDecantSizes,
      promotion: (formData.get('promotion') as string || '').trim(),
      description: (formData.get('description') as string || '').trim(),
      status: (formData.get('status') as 'activo' | 'agotado') || 'activo',
      image: imgToSave,
      updatedAt: new Date().toISOString()
    };

    setIsUploading(true);

    try {
      if (editingProduct) {
        const updatedProd: Product = { id: editingProduct.id, ...prodData };
        // Optimistic local update
        const updatedList = products.map(p => p.id === editingProduct.id ? updatedProd : p);
        setProducts(updatedList);
        localStorage.setItem('hermida_products', JSON.stringify(updatedList));

        // Firestore sync
        await neonApi.updateProduct(editingProduct.id, prodData);
        showToast(`Producto "${cleanName}" actualizado exitosamente`);
      } else {
        const newId = 'hermida_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
        const newProd: Product = { id: newId, ...prodData };

        // Optimistic local update
        const updatedList = [newProd, ...products];
        setProducts(updatedList);
        localStorage.setItem('hermida_products', JSON.stringify(updatedList));

        // Firestore sync
        await neonApi.createProduct(newProd);
        showToast(`Producto "${cleanName}" subido y publicado exitosamente`);
      }

      setAdminTab('products');
      setEditingProduct(null);
      setTempImageUrl('');
      setCustomPrices([]);
    } catch (err) {
      console.warn("Error saving to Firestore:", err);
      showToast(`Producto guardado localmente en tu tienda`, 'success');
      setAdminTab('products');
      setEditingProduct(null);
      setTempImageUrl('');
      setCustomPrices([]);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    // Optimistic local removal
    const updated = products.filter(p => p.id !== id);
    setProducts(updated);
    try {
      localStorage.setItem('hermida_products', JSON.stringify(updated));
    } catch {}

    setDeletingProductId(null);

    try {
      await neonApi.deleteProduct(id);
      showToast('Producto eliminado exitosamente');
    } catch (err) {
      console.warn("Firestore delete err:", err);
      showToast('Producto eliminado del catálogo local');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const rawCats = (formData.get('categories') as string || '');
    const rawAnns = (formData.get('announcements') as string || '');
    const newCategories = rawCats.split(',').map(s => s.trim()).filter(Boolean);
    const newAnns = rawAnns.split(',').map(s => s.trim()).filter(Boolean);
    const newPhone = (formData.get('phoneNumber') as string || '').trim();
    const newInsta = (formData.get('instagramUrl') as string || '').trim();
    const newTiktok = (formData.get('tiktokUrl') as string || '').trim();

    if (!newPhone) {
      showToast('El número de WhatsApp es obligatorio', 'error');
      return;
    }
    if (newCategories.length === 0) {
      showToast('Debes tener al menos una categoría', 'error');
      return;
    }
    if (newAnns.length === 0) {
      showToast('Debes tener al menos un anuncio en la barra', 'error');
      return;
    }

    // Optimistic updates
    setPhoneNumber(newPhone);
    setInstagramUrl(newInsta);
    setTiktokUrl(newTiktok);
    setCategories(newCategories);
    setAnnouncements(newAnns);

    localStorage.setItem('hermida_phone', newPhone);
    localStorage.setItem('hermida_instagram', newInsta);
    localStorage.setItem('hermida_tiktok', newTiktok);
    localStorage.setItem('hermida_categories', JSON.stringify(newCategories));
    localStorage.setItem('hermida_announcements', JSON.stringify(newAnns));

    try {
      await neonApi.updateSettings({
        phoneNumber: newPhone,
        instagramUrl: newInsta,
        tiktokUrl: newTiktok,
        categories: newCategories,
        announcements: newAnns
      });
      showToast('✅ Configuraciones guardadas y sincronizadas en la nube');
    } catch (err) {
      console.warn("Firestore settings update error:", err);
      showToast('Configuraciones guardadas localmente en el dispositivo');
    }
  };

  const handleSavePin = async (newPin: string) => {
    if (newPin.length === 4) {
      setAdminPin(newPin);
      localStorage.setItem('hermida_pin', newPin);
      try {
        await neonApi.updateSettings({ adminPin: newPin });
        showToast('PIN actualizado exitosamente');
      } catch (err) {
        console.warn("Firestore PIN update err:", err);
        showToast('PIN actualizado localmente');
      }
    } else {
      showToast('El PIN debe tener exactamente 4 dígitos', 'error');
    }
  };

  // Category management handlers
  const handleCreateCategory = async (catName: string) => {
    const clean = catName.trim();
    if (!clean) {
      showToast('Ingresa un nombre para la categoría', 'error');
      return;
    }
    if (categories.some(c => c.toLowerCase() === clean.toLowerCase())) {
      showToast('Ya existe una categoría con ese nombre', 'error');
      return;
    }
    const updated = [...categories, clean];
    setCategories(updated);
    setNewCategoryInput('');
    try {
      localStorage.setItem('hermida_categories', JSON.stringify(updated));
    } catch {}

    try {
      await neonApi.updateSettings({ categories: updated });
      showToast(`Categoría "${clean}" creada exitosamente`);
    } catch (err) {
      console.warn("Firestore category create error:", err);
      showToast(`Categoría "${clean}" guardada localmente`);
    }
  };

  const handleAddInlineCategory = async () => {
    const clean = inlineNewCategory.trim();
    if (!clean) return;
    if (categories.some(c => c.toLowerCase() === clean.toLowerCase())) {
      const existingName = categories.find(c => c.toLowerCase() === clean.toLowerCase()) || clean;
      if (!productCategoriesState.includes(existingName)) {
        setProductCategoriesState(prev => [...prev, existingName]);
      }
      setInlineNewCategory('');
      return;
    }
    const updated = [...categories, clean];
    setCategories(updated);
    setProductCategoriesState(prev => [...prev, clean]);
    setInlineNewCategory('');
    try {
      localStorage.setItem('hermida_categories', JSON.stringify(updated));
      await neonApi.updateSettings({ categories: updated });
      showToast(`Categoría "${clean}" creada y asignada`);
    } catch (err) {
      console.warn("Firestore category create error:", err);
      showToast(`Categoría "${clean}" asignada`);
    }
  };

  const handleRenameCategory = async (oldName: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) {
      showToast('El nombre de la categoría no puede estar vacío', 'error');
      return;
    }
    if (clean.toLowerCase() === oldName.toLowerCase()) {
      setEditingCatName(null);
      return;
    }
    if (categories.some(c => c.toLowerCase() === clean.toLowerCase())) {
      showToast(`Ya existe otra categoría llamada "${clean}"`, 'error');
      return;
    }

    const updatedCategories = categories.map(c => c.toLowerCase() === oldName.toLowerCase() ? clean : c);
    setCategories(updatedCategories);
    setEditingCatName(null);
    setTempEditCatName('');

    try {
      localStorage.setItem('hermida_categories', JSON.stringify(updatedCategories));
    } catch {}

    let updatedCount = 0;
    const updatedProducts = products.map(p => {
      let changed = false;
      let prodCat = p.category;
      let prodCats = p.categories && p.categories.length > 0 ? [...p.categories] : (p.category ? [p.category] : []);

      if (prodCat && prodCat.toLowerCase() === oldName.toLowerCase()) {
        prodCat = clean;
        changed = true;
      }
      if (prodCats.some(c => c.toLowerCase() === oldName.toLowerCase())) {
        prodCats = prodCats.map(c => c.toLowerCase() === oldName.toLowerCase() ? clean : c);
        changed = true;
      }
      if (changed) {
        updatedCount++;
        const updatedProd = { ...p, category: prodCat, categories: prodCats };
        neonApi.updateProduct(p.id, { category: prodCat, categories: prodCats }).catch(err => console.warn("Neon prod update cat error:", err));
        return updatedProd;
      }
      return p;
    });

    if (updatedCount > 0) {
      setProducts(updatedProducts);
      try {
        localStorage.setItem('hermida_products', JSON.stringify(updatedProducts));
      } catch {}
    }

    if (activeCategory.toLowerCase() === oldName.toLowerCase()) {
      setActiveCategory(clean);
    }

    try {
      await neonApi.updateSettings({ categories: updatedCategories });
      showToast(`Categoría renombrada a "${clean}" (${updatedCount} perfume(s) actualizados)`);
    } catch (err) {
      console.warn("Firestore settings cat update error:", err);
      showToast(`Categoría renombrada a "${clean}"`);
    }
  };

  const handleDeleteCategory = async (catToDelete: string) => {
    if (categories.length <= 1) {
      showToast('Debes mantener al menos una categoría en la tienda', 'error');
      return;
    }

    const perfCount = products.filter(p => 
      (p.category && p.category.toLowerCase() === catToDelete.toLowerCase()) || 
      p.categories?.some(c => c.toLowerCase() === catToDelete.toLowerCase())
    ).length;

    const confirmMsg = perfCount > 0
      ? `¿Estás seguro de eliminar la categoría "${catToDelete}"? Hay ${perfCount} perfume(s) vinculados a esta categoría.`
      : `¿Estás seguro de eliminar la categoría "${catToDelete}"?`;

    if (!window.confirm(confirmMsg)) {
      return;
    }

    const updatedCategories = categories.filter(c => c.toLowerCase() !== catToDelete.toLowerCase());
    setCategories(updatedCategories);

    try {
      localStorage.setItem('hermida_categories', JSON.stringify(updatedCategories));
    } catch {}

    const fallbackCategory = updatedCategories[0] || 'Perfumes';
    let affectedCount = 0;
    const updatedProducts = products.map(p => {
      let changed = false;
      let prodCat = p.category;
      let prodCats = p.categories && p.categories.length > 0 ? [...p.categories] : (p.category ? [p.category] : []);

      if (prodCat && prodCat.toLowerCase() === catToDelete.toLowerCase()) {
        prodCat = fallbackCategory;
        changed = true;
      }
      if (prodCats.some(c => c.toLowerCase() === catToDelete.toLowerCase())) {
        prodCats = prodCats.filter(c => c.toLowerCase() !== catToDelete.toLowerCase());
        if (prodCats.length === 0) prodCats = [fallbackCategory];
        changed = true;
      }
      if (changed) {
        affectedCount++;
        const updatedProd = { ...p, category: prodCat, categories: prodCats };
        neonApi.updateProduct(p.id, { category: prodCat, categories: prodCats }).catch(err => console.warn("Neon prod delete cat error:", err));
        return updatedProd;
      }
      return p;
    });

    if (affectedCount > 0) {
      setProducts(updatedProducts);
      try {
        localStorage.setItem('hermida_products', JSON.stringify(updatedProducts));
      } catch {}
    }

    if (activeCategory.toLowerCase() === catToDelete.toLowerCase()) {
      setActiveCategory('Todas');
    }

    try {
      await neonApi.updateSettings({ categories: updatedCategories });
      showToast(`Categoría "${catToDelete}" eliminada exitosamente`);
    } catch (err) {
      console.warn("Firestore settings cat delete error:", err);
      showToast(`Categoría eliminada localmente`);
    }
  };

  const handleResetCategoriesPreset = async (preset: string[]) => {
    if (!window.confirm("¿Deseas aplicar esta lista de categorías recomendadas?")) {
      return;
    }
    setCategories(preset);
    try {
      localStorage.setItem('hermida_categories', JSON.stringify(preset));
      await neonApi.updateSettings({ categories: preset });
      showToast('Categorías actualizadas con éxito');
    } catch (err) {
      console.warn(err);
      showToast('Categorías aplicadas localmente');
    }
  };

  // Restore/Seed complete verified catalog
  const handleRestoreCatalog = async () => {
    if (!window.confirm("¿Deseas sincronizar los 45 perfumes del catálogo base en la base de datos? Esto garantizará que todos los productos funcionen.")) {
      return;
    }
    setIsUploading(true);
    showToast("Sincronizando 45 perfumes con la base de datos...", "success");
    try {
      let count = 0;
      for (const p of initialProducts) {
        await neonApi.createProduct(p);
        count++;
      }
      const fullCatalog = (initialProducts as unknown) as Product[];
      setProducts(fullCatalog);
      localStorage.setItem('hermida_products', JSON.stringify(fullCatalog));
      showToast(`¡Catálogo restaurado! (${count} perfumes sincronizados en base de datos)`);
    } catch (err) {
      console.error(err);
      const fullCatalog = (initialProducts as unknown) as Product[];
      setProducts(fullCatalog);
      localStorage.setItem('hermida_products', JSON.stringify(fullCatalog));
      showToast("Catálogo restablecido localmente", "success");
    } finally {
      setIsUploading(false);
    }
  };

  const displayCategories = [
    'Todas',
    ...Array.from(new Set(categories.map(c => c.trim()))).filter(c => c && c.toLowerCase() !== 'todas')
  ];

  const filteredProducts = products.filter(p => {
    // Category match
    if (activeCategory.toLowerCase() === 'decants') {
      const hasDec = isProductDecant(p);
      const inCats = p.categories?.some(c => c.toLowerCase() === 'decants') || p.category?.toLowerCase() === 'decants';
      if (!hasDec && !inCats) return false;
    } else if (activeCategory.toLowerCase() !== 'todas') {
      const cats = (p.categories && p.categories.length > 0) ? p.categories : (p.category ? [p.category] : []);
      const match = (p.category && p.category.toLowerCase() === activeCategory.toLowerCase()) || 
                    cats.some(c => c.toLowerCase() === activeCategory.toLowerCase());
      if (!match) return false;
    }

    // Search query match
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const matchName = p.name.toLowerCase().includes(q);
    const matchCat = (p.category && p.category.toLowerCase().includes(q)) || 
                     (p.categories && p.categories.some(c => c.toLowerCase().includes(q)));
    const matchDesc = p.description ? p.description.toLowerCase().includes(q) : false;
    return matchName || matchCat || matchDesc;
  });

  const ProductCardComponent = ({ product }: { product: Product }) => {
    const isDecantsView = activeCategory === 'Decants';
    const sortedSizes = getSortedSizes(product.prices);
    const [selectedSize, setSelectedSize] = useState<string>(() =>
      getDefaultSelectedSize(product, isDecantsView)
    );

    useEffect(() => {
      setSelectedSize(getDefaultSelectedSize(product, activeCategory === 'Decants'));
    }, [product]);

    const hasMultipleSizes = sortedSizes.length > 1;
    const currentPrice = getPriceForSize(product, selectedSize);

    const getSizeLabel = (sz: string) => {
      const clean = sz.toLowerCase().trim();
      if (clean.includes('100') || clean.includes('105') || clean.includes('botella')) return `Botella (${sz})`;
      if (clean.endsWith('ml')) return `Decant (${sz})`;
      return sz;
    };

    return (
      <div className="product-card premium-card fade-in-up">
        <div className="product-card-inner">
          <div className="product-image-wrapper" onClick={() => { setSelectedProductDetails(product); setSelectedDetailsSize(selectedSize); }}>
            {product.promotion && <div className="product-promo-badge">{product.promotion}</div>}
            {product.status === 'agotado' && <div className="product-promo-badge agotado">AGOTADO</div>}
            <img src={product.image} alt={product.name} className="product-image" loading="lazy" />
            <div className="quick-view-overlay">
              <span>VISTA RÁPIDA</span>
            </div>
          </div>
          
          <div className="product-info">
            <div className="product-meta-row">
              {product.category && <span className="product-brand">{product.category}</span>}
              {isProductDecant(product) && <span className="decant-indicator-badge">Decant disponible</span>}
            </div>
            <h3 className="product-title">{product.name}</h3>
            
            <div className="product-single-price">
              <span className="price-val">${currentPrice.toLocaleString('es-CO')}</span>
              <span className="price-label">· {getSizeLabel(selectedSize)}</span>
            </div>

            {hasMultipleSizes && (
              <div className="product-decants-container">
                <p className="decants-title">PRESENTACIONES</p>
                <div className="decants-options">
                  {sortedSizes.map(size => (
                    <button 
                      key={size} 
                      className={`decant-btn ${selectedSize === size ? 'active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); setSelectedSize(size); }}
                      title={`${size}: $${getPriceForSize(product, size).toLocaleString('es-CO')}`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}
            
            <button 
              className="btn-add-premium" 
              style={{ opacity: product.status === 'agotado' ? 0.5 : 1, pointerEvents: product.status === 'agotado' ? 'none' : 'auto' }}
              onClick={(e) => { e.stopPropagation(); addToCart(product, selectedSize); }}
            >
              {product.status === 'agotado' ? 'AGOTADO' : `+ AGREGAR (${selectedSize})`}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="announcement-bar">
        <div className="announcement-scroll">
          {Array(10).fill(announcements).flat().map((ann, idx) => (
            <span key={idx} className="announcement-item">
              {ann} <span className="dot">•</span>
            </span>
          ))}
        </div>
      </div>

      <header className="header premium-header">
        <div className="header-container">
          <div 
            className="logo-section" 
            onClick={() => setLogoClicks(c => c + 1)} 
            style={{ cursor: 'pointer' }}
            title="Hermida Perfumes (5 clics para Acceso Admin)"
          >
            <img src={siteLogo} alt="Hermida Perfumes" className="logo-img" />
            <div className="logo-text">
              <h1 className="store-name">HERMIDA</h1>
              <span className="tagline">Perfumes</span>
            </div>
          </div>

          <nav className="header-nav desktop-nav">
            <a href="#catalogo" className="active">Catálogo</a>
            <a href="#como-pedir">Cómo Pedir</a>
            <a href="#decants">Decants</a>
            <a href="#contacto">Contacto</a>
          </nav>

          <div className="header-icons">
            <button className="search-trigger-btn" onClick={() => document.getElementById('main-search')?.focus()} title="Buscar perfume" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
              <Search size={22} className="icon-btn search-trigger" />
            </button>
            <button 
              className="admin-header-trigger-btn"
              onClick={() => setShowAdminLogin(true)} 
              title="Panel de Administración"
            >
              <User size={20} />
              <span className="admin-btn-text">Admin</span>
            </button>
            <button className="cart-btn-header premium-cart-btn" onClick={() => setIsCartOpen(true)} title="Ver carrito">
              <ShoppingBag size={20} /> <span className="cart-badge-inline">{cart.length}</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="decants-promo-section reveal" id="decants">
          <div className="decants-promo-content glass-card">
            <h2>DESCUBRE ANTES DE COMPRAR</h2>
            <p>Prueba tus fragancias favoritas en formato decant de 5 ml y 10 ml antes de llevar la botella completa.</p>
            <button className="btn-outline-light" onClick={() => { setActiveCategory('Decants'); document.getElementById('catalogo')?.scrollIntoView({behavior: 'smooth'}); }}>VER TODOS LOS DECANTS</button>
          </div>
        </section>

        <section className="catalog-section" id="catalogo">
          <div className="catalog-header reveal">
            <h2>NUESTRA COLECCIÓN</h2>
          </div>

          <div className="catalog-controls reveal">
            <div className="modern-search-wrapper">
              <Search size={20} className="search-icon" />
              <input
                id="main-search"
                type="text"
                placeholder="Busca tu fragancia (ej. Nautica, Club de Nuit, Hawas...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="modern-search-input"
              />
            </div>
            
            <div className="desktop-filters">
              {displayCategories.map(cat => (
                <button
                  key={cat}
                  className={`filter-chip ${activeCategory.toLowerCase() === cat.toLowerCase() ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button className="mobile-filter-btn" onClick={() => setIsMobileFiltersOpen(true)}>
              <Filter size={18} /> FILTRAR Y ORDENAR
            </button>
          </div>

          {loading ? (
            <div className="skeleton-grid">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                <div key={n} className="skeleton-card">
                  <div className="skeleton-img"></div>
                  <div className="skeleton-text short"></div>
                  <div className="skeleton-text"></div>
                  <div className="skeleton-text button"></div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state">
              <p>No se encontraron resultados para tu búsqueda.</p>
              <button className="btn-outline-dark" onClick={() => {setSearchQuery(''); setActiveCategory('Todas');}}>Ver todos los productos</button>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map((product) => (
                <ProductCardComponent key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>

        <section className="editorial-section reveal" id="como-pedir">
          <div className="editorial-content">
            <h2>UNA FRAGANCIA DICE MÁS DE TI DE LO QUE IMAGINAS.</h2>
            <p>La perfumería es el arte de crear recuerdos imborrables. Selecciona tus productos y confirma tu pedido al instante vía WhatsApp.</p>
            <button className="btn-outline-light" onClick={() => document.getElementById('catalogo')?.scrollIntoView({behavior: 'smooth'})}>DESCUBRIR HERMIDA</button>
          </div>
        </section>
      </main>

      <footer className="footer reveal" id="contacto">
        <div className="footer-content">
           <div className="footer-brand">
              <img src={siteLogo} alt="Logo" className="footer-logo" />
              <h3>HERMIDA PERFUMES</h3>
              <p>Perfumería premium con envíos seguros a toda Colombia.</p>
           </div>
           <div className="footer-links">
              <h4>Enlaces</h4>
              <a href="#catalogo">Catálogo</a>
              <a href="#decants">Decants</a>
              <a href="#como-pedir">Cómo comprar</a>
              <button 
                onClick={() => setShowAdminLogin(true)}
                style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', textAlign: 'left', padding: 0, opacity: 0.8 }}
                title="Acceso al panel administrativo"
              >
                ⚙️ Panel Administrativo
              </button>
           </div>
           <div className="footer-social">
              <h4>Síguenos</h4>
              <div className="social-links-row">
                 <a href={instagramUrl || "https://instagram.com"} target="_blank" rel="noreferrer" className="social-icon">IG</a>
                 {tiktokUrl && <a href={tiktokUrl} target="_blank" rel="noreferrer" className="social-icon">TK</a>}
              </div>
           </div>
        </div>
        <div className="footer-bottom">
           <p>© {new Date().getFullYear()} Hermida Perfumes. Todos los derechos reservados.</p>
        </div>
      </footer>

      <a href={`https://wa.me/${phoneNumber}`} target="_blank" rel="noreferrer" className="whatsapp-fab" title="Chat en WhatsApp">
        <svg viewBox="0 0 24 24" fill="white" width="30" height="30"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
      </a>

      {/* Product Details Modal */}
      {selectedProductDetails && (
        <div className="premium-modal-overlay" onClick={() => setSelectedProductDetails(null)}>
          <div className="premium-modal-content" onClick={e => e.stopPropagation()}>
            <button className="premium-modal-close" onClick={() => setSelectedProductDetails(null)}>
              <X size={24} />
            </button>
            <div className="premium-modal-grid">
              <div className="modal-img-col">
                <img src={selectedProductDetails.image} alt={selectedProductDetails.name} />
              </div>
              <div className="modal-info-col">
                <span className="modal-brand">{selectedProductDetails.category}</span>
                <h2 className="modal-title">{selectedProductDetails.name}</h2>
                <div className="modal-price-wrap">
                  <span className="modal-price">${getPriceForSize(selectedProductDetails, selectedDetailsSize).toLocaleString('es-CO')}</span>
                </div>
                <div className="modal-desc">
                  {selectedProductDetails.description || 'Una fragancia elegante y duradera. Perfecta para dejar una impresión inolvidable.'}
                </div>
                
                {selectedProductDetails.prices && Object.keys(selectedProductDetails.prices).length > 0 && (
                  <div className="modal-sizes">
                    <h4>PRESENTACIONES DISPONIBLES</h4>
                    <div className="size-selector-grid">
                      {getSortedSizes(selectedProductDetails.prices).map(size => {
                        const price = selectedProductDetails.prices![size];
                        return (
                          <div 
                            key={size}
                            className={`size-box ${selectedDetailsSize === size ? 'active' : ''}`}
                            onClick={() => setSelectedDetailsSize(size)}
                          >
                            <span className="sz-name">{size}</span>
                            <span className="sz-price">${price.toLocaleString('es-CO')}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                
                <button 
                  className="btn-premium-solid"
                  disabled={selectedProductDetails.status === 'agotado'}
                  onClick={() => addToCart(selectedProductDetails, selectedDetailsSize)}
                >
                  {selectedProductDetails.status === 'agotado' ? 'AGOTADO' : 'AGREGAR AL CARRITO'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      <div className={`cart-overlay ${isCartOpen ? 'open' : ''}`} onClick={() => setIsCartOpen(false)}></div>
      <div className={`modern-cart-drawer ${isCartOpen ? 'open' : ''}`}>
        <div className="cart-header">
          <h3>CARRITO ({cart.length})</h3>
          <button className="close-cart-btn" onClick={() => setIsCartOpen(false)}><X size={24} /></button>
        </div>
        <div className="cart-items">
          {cart.length === 0 ? (
            <div className="empty-cart-modern">
              <ShoppingBag size={48} />
              <p>Tu carrito está vacío</p>
              <button className="btn-outline-dark" onClick={() => setIsCartOpen(false)}>Seguir comprando</button>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.id} className="modern-cart-item">
                <img src={item.image} alt={item.name} />
                <div className="item-info">
                  <h4>{item.name}</h4>
                  <span className="item-price">${item.priceRaw.toLocaleString('es-CO')}</span>
                  <div className="item-actions">
                    <div className="qty-picker">
                      <button onClick={() => updateQuantity(item.id, -1)}><Minus size={14}/></button>
                      <span>{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.id, 1)}><Plus size={14}/></button>
                    </div>
                    <button className="trash-btn" onClick={() => removeFromCart(item.id)} title="Eliminar del carrito"><Trash2 size={18}/></button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
        {cart.length > 0 && (
          <div className="cart-footer-modern">
            <div className="cart-total-modern">
              <span>SUBTOTAL</span>
              <span>${cartTotal.toLocaleString('es-CO')}</span>
            </div>
            <button className="btn-premium-solid full-width" onClick={handleCheckout}>
              FINALIZAR PEDIDO <Phone size={18} />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Filter Sheet */}
      <div className={`mobile-filters-overlay ${isMobileFiltersOpen ? 'open' : ''}`} onClick={() => setIsMobileFiltersOpen(false)}></div>
      <div className={`mobile-filters-sheet ${isMobileFiltersOpen ? 'open' : ''}`}>
        <div className="sheet-header">
          <h3>Filtrar por</h3>
          <button onClick={() => setIsMobileFiltersOpen(false)}><X size={24} /></button>
        </div>
        <div className="sheet-content">
          {displayCategories.map(cat => {
            const count = cat === 'Todas' ? products.length : products.filter(p => {
              if (cat.toLowerCase() === 'decants') {
                return isProductDecant(p) || p.categories?.some(c => c.toLowerCase() === 'decants') || p.category?.toLowerCase() === 'decants';
              }
              const cats = (p.categories && p.categories.length > 0) ? p.categories : (p.category ? [p.category] : []);
              return (p.category && p.category.toLowerCase() === cat.toLowerCase()) || cats.some(c => c.toLowerCase() === cat.toLowerCase());
            }).length;

            return (
              <button
                key={cat}
                className={`sheet-filter-btn ${activeCategory.toLowerCase() === cat.toLowerCase() ? 'active' : ''}`}
                onClick={() => { setActiveCategory(cat); setIsMobileFiltersOpen(false); }}
              >
                <span>{cat}</span>
                <span className="sheet-filter-count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Admin Login Modal */}
      {showAdminLogin && (
        <div className="modal-overlay" onClick={() => setShowAdminLogin(false)}>
          <div className="admin-login-modal" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowAdminLogin(false)}><X size={20} /></button>
            <div className="admin-login-header">
              <Shield size={40} color="var(--color-accent)" />
              <h2>Acceso Administrativo</h2>
            </div>
            <p className="admin-login-desc">Ingresa el PIN de 4 dígitos para gestionar tu tienda y catálogo.</p>
            <form onSubmit={(e) => { e.preventDefault(); verifyPin(); }}>
              <div className="pin-inputs">
                {pin.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={pinRefs[idx]}
                    type="password"
                    maxLength={1}
                    value={digit}
                    className="pin-box"
                    autoFocus={idx === 0}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/[0-9]/.test(val) || val === '') {
                        const newPin = [...pin];
                        newPin[idx] = val;
                        setPin(newPin);
                        if (val && idx < 3) pinRefs[idx + 1].current?.focus();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !pin[idx] && idx > 0) {
                        pinRefs[idx - 1].current?.focus();
                      }
                    }}
                  />
                ))}
              </div>
              <button type="submit" className="btn-premium-solid full-width" style={{ marginTop: '1.5rem' }}>
                Verificar PIN
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin Dashboard */}
      {isAdminAuth && (
         <div className="admin-dashboard-overlay">
           <div className="admin-dashboard">
             {/* Global toast for all admin tabs */}
             {adminToast && (
               <div className={`admin-toast admin-toast-global ${adminToast.type}`}>
                 {adminToast.message}
               </div>
             )}

             {/* Global delete confirmation modal */}
             {deletingProductId && (
               <div className="delete-confirm-overlay">
                 <div className="delete-confirm-box">
                   <h4>¿Eliminar producto?</h4>
                   <p>¿Estás seguro que deseas eliminar permanentemente <strong>{products.find(p => p.id === deletingProductId)?.name}</strong> del catálogo? Esta acción no se puede deshacer.</p>
                   <div className="delete-confirm-actions">
                     <button className="btn-secondary" onClick={() => setDeletingProductId(null)}>Cancelar</button>
                     <button className="btn-danger-solid" onClick={() => handleDeleteProduct(deletingProductId)}>Sí, eliminar</button>
                   </div>
                 </div>
               </div>
             )}

             <div className="admin-top-bar">
               <button 
                 className="admin-logout-btn" 
                 onClick={closeAdmin}
                 title="Cerrar sesión de administrador"
               >
                 <LogOut size={18} /> Salir del Panel
               </button>
               <button className="admin-close-btn" onClick={closeAdmin} title="Cerrar"><X size={26} /></button>
             </div>
             
             {adminTab === 'menu' && (
               <div className="admin-menu-view">
                 <h2>Panel de Administración</h2>
                 <p style={{ color: 'var(--color-text-muted)', marginBottom: '2rem' }}>
                   Gestiona tu catálogo de fragancias, presentaciones, precios e inventario en tiempo real.
                 </p>
                 <div className="admin-menu-grid">
                   <button 
                     className="admin-menu-btn" 
                     onClick={() => { 
                       setEditingProduct(null); 
                       setTempImageUrl('');
                       setCustomPrices([{ size: '100ml', price: 0 }]); 
                       setAdminTab('add'); 
                     }}
                   >
                     <Plus size={32} /> <span>Subir Producto Nuevo</span>
                   </button>
                   <button className="admin-menu-btn" onClick={() => setAdminTab('products')}>
                     <Edit size={32} /> <span>Gestionar Productos ({products.length})</span>
                   </button>
                   <button className="admin-menu-btn" onClick={() => setAdminTab('settings')}>
                     <Save size={32} /> <span>Configuraciones & Base de Datos</span>
                   </button>
                 </div>
               </div>
             )}
 
             {adminTab !== 'menu' && (
                <div className="admin-workspace">
                  <div className="admin-workspace-header">
                    <button className="back-btn" onClick={() => setAdminTab('menu')}>&larr; Volver al Menú</button>
                    <h3>
                      {adminTab === 'products' ? `Catálogo (${products.length} perfumes)` : adminTab === 'add' ? (editingProduct ? 'Editar Producto' : 'Subir Nuevo Producto') : adminTab === 'categories' ? `Gestión de Categorías (${categories.length})` : 'Configuración & Base de Datos'}
                    </h3>
                  </div>
                  
                  <div className="admin-content-scroll">
                    {adminTab === 'products' && (
                      <div>
                        <div className="admin-toolbar">
                          <div style={{ display: 'flex', gap: '0.75rem', width: '100%' }}>
                            <input 
                              type="text" 
                              placeholder="🔍 Buscar perfume por nombre, marca o categoría..." 
                              value={adminSearch} 
                              onChange={e => setAdminSearch(e.target.value)} 
                              className="admin-search-input" 
                            />
                            <button 
                              className="btn-premium-solid" 
                              style={{ padding: '0.6rem 1.2rem', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                              onClick={() => {
                                setEditingProduct(null);
                                setTempImageUrl('');
                                setCustomPrices([{ size: '100ml', price: 0 }]);
                                setAdminTab('add');
                              }}
                            >
                              <Plus size={18} /> Subir Producto
                            </button>
                          </div>
                          
                          <div className="admin-filter-chips">
                            <button 
                              className={`admin-chip ${adminCategoryFilter === 'todos' ? 'active' : ''}`} 
                              onClick={() => setAdminCategoryFilter('todos')}
                            >
                              Todos ({products.length})
                            </button>
                            <button 
                              className={`admin-chip ${adminCategoryFilter === 'decants' ? 'active' : ''}`} 
                              onClick={() => setAdminCategoryFilter('decants')}
                            >
                              Con Decants ({products.filter(isProductDecant).length})
                            </button>
                            <button 
                              className={`admin-chip ${adminCategoryFilter === 'botellas' ? 'active' : ''}`} 
                              onClick={() => setAdminCategoryFilter('botellas')}
                            >
                              Solo Botella ({products.filter(p => !isProductDecant(p)).length})
                            </button>
                            <button 
                              className={`admin-chip ${adminCategoryFilter === 'agotados' ? 'active' : ''}`} 
                              onClick={() => setAdminCategoryFilter('agotados')}
                            >
                              Agotados ({products.filter(p => p.status === 'agotado').length})
                            </button>
                          </div>
                        </div>

                        {(() => {
                          const adminFilteredProducts = products.filter(p => {
                            if (adminCategoryFilter === 'botellas' && isProductDecant(p)) return false;
                            if (adminCategoryFilter === 'decants' && !isProductDecant(p)) return false;
                            if (adminCategoryFilter === 'agotados' && p.status !== 'agotado') return false;
                            const q = adminSearch.toLowerCase().trim();
                            if (!q) return true;
                            return p.name.toLowerCase().includes(q) || 
                                   (p.category && p.category.toLowerCase().includes(q)) ||
                                   (p.categories && p.categories.some(c => c.toLowerCase().includes(q)));
                          });

                          if (adminFilteredProducts.length === 0) {
                            return (
                              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--color-text-muted)' }}>
                                <p style={{ marginBottom: '1rem' }}>No se encontraron productos con estos filtros.</p>
                                <button className="btn-outline-dark" onClick={() => { setAdminSearch(''); setAdminCategoryFilter('todos'); }}>
                                  Limpiar Filtros
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div className="admin-products-list">
                              {adminFilteredProducts.map(p => {
                                const hasDec = isProductDecant(p);
                                const decSizes = getSortedSizes(p.prices).filter(isDecantSize);
                                return (
                                  <div key={p.id} className="admin-product-item">
                                    <img src={p.image} alt={p.name} />
                                    <div className="admin-prod-info">
                                      <h4>{p.name}</h4>
                                      <div className="admin-product-badges">
                                        {p.category && <span className="admin-badge cat">{p.category}</span>}
                                        {hasDec ? (
                                          <span className="admin-badge decant">
                                            Decants ({decSizes.length > 0 ? decSizes.join(', ') : 'Disponible'})
                                          </span>
                                        ) : (
                                          <span className="admin-badge bottle">Solo Botella</span>
                                        )}
                                      </div>
                                      <p style={{ marginTop: '0.35rem' }}>{p.price}</p>
                                    </div>
                                    <div className="admin-prod-actions" style={{ alignItems: 'center' }}>
                                      <button 
                                        type="button"
                                        className={`admin-status-toggle ${p.status || 'activo'}`}
                                        onClick={() => handleToggleProductStatus(p)}
                                        title="Clic para cambiar entre Activo y Agotado"
                                      >
                                        {p.status === 'agotado' ? 'AGOTADO' : 'ACTIVO'}
                                      </button>
                                      <button 
                                        onClick={() => { 
                                          setEditingProduct(p); 
                                          setTempImageUrl(p.image || '');
                                          setCustomPrices(
                                            p.prices && Object.keys(p.prices).length > 0 
                                              ? getSortedSizes(p.prices).map(size => ({ size, price: p.prices![size] })) 
                                              : [{ size: '100ml', price: p.priceRaw || 0 }]
                                          );
                                          const currentCats = (p.categories && p.categories.length > 0) 
                                            ? p.categories 
                                            : (p.category ? [p.category] : []);
                                          setProductCategoriesState(currentCats);
                                          setAdminSearch('');
                                          setAdminTab('add'); 
                                        }} 
                                        className="edit-btn"
                                        title="Editar Producto"
                                      >
                                        <Edit size={18} />
                                      </button>
                                      <button 
                                        onClick={() => setDeletingProductId(p.id)} 
                                        className="del-btn"
                                        title="Eliminar Producto"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {adminTab === 'add' && (
                      <form onSubmit={handleSaveProduct} className="admin-form">
                        <div className="form-group">
                          <label>Nombre del Perfume *</label>
                          <input 
                            name="name" 
                            required 
                            defaultValue={editingProduct?.name} 
                            placeholder="Ej: NAUTICA VOYAGE o CLUB DE NUIT" 
                            autoFocus
                          />
                        </div>

                        <div className="form-group">
                          <label>Categorías y Etiquetas</label>
                          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
                            Selecciona las etiquetas aplicables para este perfume. Puedes crear nuevas categorías al instante si lo necesitas.
                          </p>
                          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                            {categories.map(c => {
                              const isChecked = productCategoriesState.includes(c);
                              return (
                                <label 
                                  key={c} 
                                  style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '0.4rem', 
                                    cursor: 'pointer', 
                                    margin: 0, 
                                    padding: '0.35rem 0.75rem', 
                                    border: `1px solid ${isChecked ? 'var(--color-accent)' : 'var(--color-border)'}`, 
                                    borderRadius: '6px',
                                    background: isChecked ? 'rgba(217, 119, 6, 0.08)' : 'transparent',
                                    fontWeight: isChecked ? 600 : 400
                                  }}
                                >
                                  <input 
                                    type="checkbox" 
                                    name="product_categories" 
                                    value={c} 
                                    checked={isChecked}
                                    onChange={() => {
                                      setProductCategoriesState(prev => 
                                        prev.includes(c) ? prev.filter(item => item !== c) : [...prev, c]
                                      );
                                    }}
                                  />
                                  {c}
                                </label>
                              );
                            })}
                          </div>

                          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', maxWidth: '380px' }}>
                            <input 
                              type="text" 
                              placeholder="+ Nueva categoría para este perfume..." 
                              value={inlineNewCategory} 
                              onChange={e => setInlineNewCategory(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddInlineCategory(); } }}
                              style={{ padding: '0.45rem 0.75rem', fontSize: '0.85rem' }}
                            />
                            <button 
                              type="button" 
                              className="btn-outline-dark" 
                              onClick={handleAddInlineCategory}
                              style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem', whiteSpace: 'nowrap' }}
                            >
                              + Crear y Asignar
                            </button>
                          </div>
                        </div>

                        <div className="form-group">
                          <label>Estado del Producto</label>
                          <select name="status" defaultValue={editingProduct?.status || 'activo'}>
                            <option value="activo">Activo (Disponible para compra en tienda)</option>
                            <option value="agotado">Agotado (Sin stock / No seleccionable)</option>
                          </select>
                        </div>

                        <div className="form-group">
                          <label>Descripción y Notas Olfativas</label>
                          <textarea 
                            name="description" 
                            rows={3} 
                            defaultValue={editingProduct?.description} 
                            placeholder="Notas aromáticas, acordes principales, fijación y longevidad..."
                          ></textarea>
                        </div>

                        <div className="form-group">
                          <label>Presentaciones y Precios en COP *</label>
                          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
                            Haz clic en los botones para agregar presentaciones con su precio en pesos colombianos:
                          </p>
                          <div className="size-presets-grid" style={{ marginBottom: '0.75rem' }}>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '100ml', price: 0 }])}>+ Botella 100ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '5ml', price: 0 }])}>+ Decant 5ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '10ml', price: 0 }])}>+ Decant 10ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '3ml', price: 0 }])}>+ Decant 3ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '', price: 0 }])}>+ Otro Tamaño</button>
                          </div>

                          {customPrices.length === 0 && (
                            <p style={{ fontSize: '0.85rem', color: '#ef4444', marginBottom: '0.5rem' }}>
                              ⚠️ Agrega al menos una presentación (ej: Botella 100ml) para establecer el precio del producto.
                            </p>
                          )}

                          {customPrices.map((cp, idx) => {
                            const isDec = isDecantSize(cp.size);
                            return (
                              <div key={idx} className="size-row" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.5rem' }}>
                                <input 
                                  type="text" 
                                  placeholder="Tamaño (ej: 100ml, 5ml)" 
                                  value={cp.size} 
                                  onChange={e => {
                                    const newP = [...customPrices];
                                    newP[idx].size = e.target.value;
                                    setCustomPrices(newP);
                                  }} 
                                  required 
                                  style={{ width: '130px' }}
                                />
                                <input 
                                  type="number" 
                                  placeholder="Precio en COP (ej: 110000)" 
                                  value={cp.price > 0 ? cp.price : ''} 
                                  onChange={e => {
                                    const newP = [...customPrices];
                                    newP[idx].price = parseInt(e.target.value) || 0;
                                    setCustomPrices(newP);
                                  }} 
                                  required 
                                  style={{ flex: 1 }}
                                />
                                {cp.size && (
                                  <span className={`size-type-tag ${isDec ? 'decant' : 'bottle'}`}>
                                    {isDec ? 'Decant' : 'Botella'}
                                  </span>
                                )}
                                <button 
                                  type="button" 
                                  onClick={() => setCustomPrices(customPrices.filter((_, i) => i !== idx))} 
                                  style={{ background: '#ef4444', color: 'white', border: 'none', borderRadius: '8px', padding: '0.5rem 0.8rem', cursor: 'pointer' }}
                                  title="Eliminar presentación"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        <div className="form-group">
                          <label>Promoción o Etiqueta Especial (Opcional)</label>
                          <input name="promotion" defaultValue={editingProduct?.promotion} placeholder="Ej: 30% OFF o NUEVO LANZAMIENTO" />
                        </div>

                        <div className="form-group">
                          <label>Imagen del Producto *</label>
                          <div className="upload-container" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: '0.75rem' }}>
                            {tempImageUrl ? (
                              <div style={{ position: 'relative', display: 'inline-block' }}>
                                <img 
                                  src={tempImageUrl} 
                                  alt="Preview" 
                                  className="image-preview" 
                                  style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '10px', border: '2px solid var(--color-accent)' }}
                                />
                                <button
                                  type="button"
                                  onClick={() => { setTempImageUrl(''); if (editingProduct) setEditingProduct({ ...editingProduct, image: '' }); }}
                                  style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '50%', width: '22px', height: '22px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  title="Quitar imagen"
                                >
                                  <X size={14} />
                                </button>
                                <p style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: '0.3rem', textAlign: 'center', maxWidth: '120px' }}>Imagen cargada ✓</p>
                              </div>
                            ) : null}

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', width: '100%' }}>
                              <label 
                                className="btn-outline-dark upload-btn-label" 
                                style={{ cursor: isUploading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}
                              >
                                {isUploading ? '⏳ Comprimiendo imagen...' : <><UploadCloud size={20} /> {tempImageUrl ? 'Cambiar Imagen' : 'Seleccionar Imagen desde Dispositivo'}</>}
                                <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, false)} disabled={isUploading} hidden />
                              </label>
                              <input 
                                type="text" 
                                placeholder="O pega una URL directa: https://ejemplo.com/imagen.jpg" 
                                value={tempImageUrl.startsWith('data:') ? '' : tempImageUrl} 
                                onChange={e => setTempImageUrl(e.target.value)}
                                onBlur={e => {
                                  const v = e.target.value.trim();
                                  if (v && !v.startsWith('data:') && !v.startsWith('http')) {
                                    showToast('La URL de imagen debe comenzar con https://', 'error');
                                  }
                                }}
                                style={{ fontSize: '0.85rem' }}
                              />
                              {!tempImageUrl && (
                                <p style={{ fontSize: '0.78rem', color: '#ef4444', margin: 0 }}>⚠️ Sin imagen cargada aún</p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                          <button 
                            type="button" 
                            className="btn-secondary" 
                            style={{ flex: 1 }}
                            onClick={() => {
                              setAdminTab('products');
                              setEditingProduct(null);
                              setTempImageUrl('');
                              setCustomPrices([]);
                            }}
                          >
                            Cancelar
                          </button>
                          <button 
                            type="submit" 
                            className="btn-premium-solid" 
                            style={{ flex: 2 }}
                            disabled={isUploading}
                          >
                            <Save size={18} /> {editingProduct ? 'Guardar Cambios' : 'Publicar Producto'}
                          </button>
                        </div>
                      </form>
                    )}

                                       {adminTab === 'categories' && (
                      <div className="admin-form">
                        <div className="admin-category-create-card">
                          <h4>+ Crear Nueva Categoría</h4>
                          <p>Agrega nuevas categorías para organizar tus perfumes en los filtros de la tienda.</p>
                          <div className="admin-category-input-group">
                            <input 
                              type="text" 
                              placeholder="Nombre de la categoría (ej: Cítricos, Amaderados, Para Hombre...)" 
                              value={newCategoryInput}
                              onChange={e => setNewCategoryInput(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') handleCreateCategory(newCategoryInput); }}
                            />
                            <button 
                              type="button" 
                              className="btn-premium-solid"
                              onClick={() => handleCreateCategory(newCategoryInput)}
                              style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                            >
                              <Plus size={18} /> Agregar Categoría
                            </button>
                          </div>
                        </div>

                        <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Tag size={20} color="var(--color-accent)" /> Categorías Activas ({categories.length})
                        </h4>
                        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '1rem' }}>
                          Puedes hacer clic en <strong>Renombrar</strong> para cambiar el nombre de cualquier categoría (ej: "Amaderados", "Dulces", etc.) y automáticamente se actualizará en todos los perfumes correspondientes.
                        </p>

                        <div className="admin-categories-list">
                          {categories.map(cat => {
                            const perfCount = products.filter(p => 
                              (p.category && p.category.toLowerCase() === cat.toLowerCase()) || 
                              p.categories?.some(c => c.toLowerCase() === cat.toLowerCase())
                            ).length;
                            const isEditing = editingCatName === cat;

                            return (
                              <div key={cat} className="admin-category-item">
                                {isEditing ? (
                                  <div className="admin-category-inline-edit">
                                    <input 
                                      type="text" 
                                      value={tempEditCatName}
                                      onChange={e => setTempEditCatName(e.target.value)}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') handleRenameCategory(cat, tempEditCatName);
                                        if (e.key === 'Escape') setEditingCatName(null);
                                      }}
                                      autoFocus
                                    />
                                    <button 
                                      type="button" 
                                      className="btn-premium-solid"
                                      onClick={() => handleRenameCategory(cat, tempEditCatName)}
                                      style={{ padding: '0.6rem 1rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                                      title="Guardar nombre"
                                    >
                                      <Check size={16} /> Guardar
                                    </button>
                                    <button 
                                      type="button" 
                                      className="btn-secondary"
                                      onClick={() => setEditingCatName(null)}
                                      style={{ padding: '0.6rem 0.8rem' }}
                                      title="Cancelar"
                                    >
                                      <X size={16} />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="admin-category-info">
                                      <Tag size={18} color="var(--color-accent)" />
                                      <span className="admin-category-title">{cat}</span>
                                      <span className="admin-category-count-badge">
                                        {perfCount} {perfCount === 1 ? 'perfume' : 'perfumes'}
                                      </span>
                                    </div>
                                    <div className="admin-category-actions">
                                      <button 
                                        type="button"
                                        className="admin-category-edit-btn"
                                        onClick={() => {
                                          setEditingCatName(cat);
                                          setTempEditCatName(cat);
                                        }}
                                        title="Cambiar el nombre de esta categoría"
                                      >
                                        <Edit size={16} /> Renombrar
                                      </button>
                                      <button 
                                        type="button"
                                        className="del-btn"
                                        onClick={() => handleDeleteCategory(cat)}
                                        title="Eliminar esta categoría"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="admin-category-presets-card">
                          <h5>💡 Sugerencias y Categorías Populares</h5>
                          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                            Haz clic en cualquier categoría para agregarla al instante si aún no la tienes:
                          </p>
                          <div className="admin-category-presets-chips">
                            {['Hombres', 'Mujeres', 'Unisex', 'Árabes', 'Diseñador', 'Decants', 'Amaderados', 'Dulces', 'Cítricos', 'Gourmand', 'Frescos', 'Nicho'].map(sug => {
                              const exists = categories.some(c => c.toLowerCase() === sug.toLowerCase());
                              return (
                                <button 
                                  key={sug}
                                  type="button"
                                  className={`admin-preset-chip ${exists ? 'active' : ''}`}
                                  onClick={() => {
                                    if (!exists) handleCreateCategory(sug);
                                    else showToast(`"${sug}" ya está en tu lista de categorías`);
                                  }}
                                  title={exists ? 'Ya está agregada' : `Agregar ${sug}`}
                                >
                                  {exists ? `✓ ${sug}` : `+ ${sug}`}
                                </button>
                              );
                            })}
                          </div>

                          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid rgba(217, 119, 6, 0.2)' }}>
                            <button 
                              type="button" 
                              className="btn-outline-dark" 
                              onClick={() => handleResetCategoriesPreset(['Hombres', 'Mujeres', 'Unisex', 'Árabes', 'Diseñador', 'Decants'])}
                              style={{ fontSize: '0.8rem', padding: '0.5rem 1rem' }}
                            >
                              Restablecer Categorías Clásicas (6 principales)
                            </button>
                            <button 
                              type="button" 
                              className="btn-outline-dark" 
                              onClick={() => handleResetCategoriesPreset(['Hombres', 'Mujeres', 'Unisex', 'Árabes', 'Diseñador', 'Decants', 'Amaderados', 'Dulces', 'Cítricos', 'Frescos'])}
                              style={{ fontSize: '0.8rem', padding: '0.5rem 1rem' }}
                            >
                              Cargar Pack Completo (10 categorías)
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                   {adminTab === 'settings' && (
                     <div className="admin-form">
                       <form onSubmit={handleSaveSettings}>
                         <div className="form-group">
                           <label>Número de WhatsApp para Pedidos</label>
                           <input name="phoneNumber" required defaultValue={phoneNumber} placeholder="573144679154" />
                         </div>
                         <div className="form-group">
                           <label>Enlace de Instagram</label>
                           <input name="instagramUrl" defaultValue={instagramUrl} placeholder="https://instagram.com/hermidaperfumes" />
                         </div>
                         <div className="form-group">
                           <label>Enlace de TikTok</label>
                           <input name="tiktokUrl" defaultValue={tiktokUrl} placeholder="https://tiktok.com/@hermida.perfumes" />
                         </div>
                         <div className="form-group">
                           <label>Categorías del Catálogo (separadas por comas)</label>
                           <input name="categories" required defaultValue={categories.join(', ')} />
                         </div>
                         <div className="form-group">
                           <label>Anuncios de la Barra Superior (separados por comas)</label>
                           <input name="announcements" required defaultValue={announcements.join(', ')} />
                         </div>
                         <div className="form-group">
                           <label>Logo de la Tienda</label>
                           <div className="upload-container" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                             <img src={siteLogo} alt="Logo" className="image-preview" style={{ width: '60px', height: '60px', borderRadius: '50%', objectFit: 'cover' }} />
                             <label className="btn-outline-dark upload-btn-label">
                               {isUploading ? 'Actualizando...' : 'Subir Nuevo Logo'}
                               <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, true)} disabled={isUploading} hidden />
                             </label>
                           </div>
                         </div>
                         <button type="submit" className="btn-premium-solid full-width">
                           Guardar Información General
                         </button>
                       </form>

                       <hr style={{ margin: '2rem 0', borderColor: 'var(--color-border)' }} />

                       <div className="form-group">
                         <label>Cambiar PIN de Acceso</label>
                         <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
                           Ingresa un nuevo PIN de 4 dígitos para proteger tu panel administrativo:
                         </p>
                         <div style={{ display: 'flex', gap: '0.5rem' }}>
                           <input type="password" maxLength={4} id="newPinInput" placeholder="Nuevo PIN" style={{ width: '120px' }} />
                           <button type="button" className="btn-outline-dark" onClick={() => {
                             const input = document.getElementById('newPinInput') as HTMLInputElement;
                             if (input && input.value.length === 4) { 
                               handleSavePin(input.value); 
                               input.value = ''; 
                             } else {
                               showToast('El PIN debe tener 4 dígitos', 'error');
                             }
                           }}>Actualizar PIN</button>
                         </div>
                       </div>

                       <hr style={{ margin: '2rem 0', borderColor: 'var(--color-border)' }} />

                       <div className="form-group" style={{ background: 'rgba(217, 119, 6, 0.08)', padding: '1.25rem', borderRadius: '10px', border: '1px solid rgba(217, 119, 6, 0.2)' }}>
                         <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--color-accent)' }}>
                           <RefreshCw size={20} /> Sincronización y Respaldo de Base de Datos
                         </label>
                         <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '1rem', marginTop: '0.25rem' }}>
                           Si la base de datos se encuentra vacía o deseas restaurar los 45 perfumes verificados con sus fotos, descripciones y precios, haz clic abajo:
                         </p>
                         <button 
                           type="button" 
                           className="btn-outline-dark" 
                           onClick={handleRestoreCatalog}
                           disabled={isUploading}
                         >
                           <RefreshCw size={16} /> Restaurar Catálogo Base (45 Perfumes)
                         </button>
                       </div>
                     </div>
                   )}
                 </div>
               </div>
             )}
           </div>
         </div>
       )}
    </>
  );
}

export default App;
