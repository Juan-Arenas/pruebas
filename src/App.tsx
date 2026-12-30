import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Droplets,
  Filter,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  User,
  X
} from 'lucide-react';
import { neonApi } from './neonApi';
import { initialProducts, initialSettings } from './initialData';
import type { CartItem, Product, SettingsData, SortOption } from './types';
import {
  FALLBACK_IMAGE,
  computeCatalogSignature,
  formatCOP,
  getDisplayPriceRange,
  getPriceForSize,
  getProductCategories,
  getSizeLabel,
  getSortedSizes,
  isProductDecant,
  safeStorageSet
} from './utils';
import { ProductCard } from './components/ProductCard';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminDashboard } from './components/AdminDashboard';
import './index.css';

const SEED_PRODUCTS = (initialProducts as unknown) as Product[];
const DEFAULT_CATEGORIES = initialSettings.categories || [
  'Hombres',
  'Mujeres',
  'Unisex',
  'Árabes',
  'Diseñador',
  'Decants'
];
const DEFAULT_ANNOUNCEMENTS = initialSettings.announcements || [
  'Asesoría personalizada',
  'Perfumes por encargo',
  'Envíos a toda Colombia',
  'Pagos 100% seguros',
  'Entregas rápidas y confiables'
];

function App() {
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const cached = localStorage.getItem('hermida_products');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore corrupted cache
    }
    return SEED_PRODUCTS;
  });

  const [siteLogo, setSiteLogo] = useState<string>(
    () => localStorage.getItem('hermida_logo') || initialSettings.siteLogo || FALLBACK_IMAGE
  );
  const [adminPin, setAdminPin] = useState<string>(
    () => localStorage.getItem('hermida_pin') || initialSettings.adminPin || '1907'
  );
  const [phoneNumber, setPhoneNumber] = useState<string>(
    () => localStorage.getItem('hermida_phone') || initialSettings.phoneNumber || '573144679154'
  );
  const [instagramUrl, setInstagramUrl] = useState<string>(
    () => localStorage.getItem('hermida_instagram') || initialSettings.instagramUrl || ''
  );
  const [tiktokUrl, setTiktokUrl] = useState<string>(
    () => localStorage.getItem('hermida_tiktok') || initialSettings.tiktokUrl || ''
  );
  const [categories, setCategories] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('hermida_categories');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_CATEGORIES;
  });
  const [announcements, setAnnouncements] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem('hermida_announcements');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_ANNOUNCEMENTS;
  });

  const [loading, setLoading] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('hermida_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProductDetails, setSelectedProductDetails] = useState<Product | null>(null);
  const [selectedDetailsSize, setSelectedDetailsSize] = useState<string>('100ml');
  const [selectedDetailsQty, setSelectedDetailsQty] = useState<number>(1);
  const [activeCategory, setActiveCategory] = useState('Todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const [logoClicks, setLogoClicks] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [isAdminAuth, setIsAdminAuth] = useState(false);

  const isAdminAuthRef = useRef(isAdminAuth);
  const logoClickTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isAdminAuthRef.current = isAdminAuth;
  }, [isAdminAuth]);

  const applySettings = useCallback((settings: Partial<SettingsData>) => {
    if (settings.siteLogo !== undefined && settings.siteLogo) {
      setSiteLogo(settings.siteLogo);
      safeStorageSet('hermida_logo', settings.siteLogo);
    }
    if (settings.adminPin !== undefined && settings.adminPin) {
      setAdminPin(settings.adminPin);
      safeStorageSet('hermida_pin', settings.adminPin);
    }
    if (settings.phoneNumber !== undefined && settings.phoneNumber) {
      setPhoneNumber(settings.phoneNumber);
      safeStorageSet('hermida_phone', settings.phoneNumber);
    }
    if (settings.instagramUrl !== undefined) {
      setInstagramUrl(settings.instagramUrl);
      safeStorageSet('hermida_instagram', settings.instagramUrl);
    }
    if (settings.tiktokUrl !== undefined) {
      setTiktokUrl(settings.tiktokUrl);
      safeStorageSet('hermida_tiktok', settings.tiktokUrl);
    }
    if (settings.categories && Array.isArray(settings.categories) && settings.categories.length > 0) {
      setCategories(settings.categories);
      safeStorageSet('hermida_categories', JSON.stringify(settings.categories));
    }
    if (settings.announcements && Array.isArray(settings.announcements) && settings.announcements.length > 0) {
      setAnnouncements(settings.announcements);
      safeStorageSet('hermida_announcements', JSON.stringify(settings.announcements));
    }
  }, []);

  const handleProductsChange = useCallback((next: Product[]) => {
    setProducts(next);
    safeStorageSet('hermida_products', JSON.stringify(next));
  }, []);

  const handleCategoriesChange = useCallback((next: string[]) => {
    setCategories(next);
    safeStorageSet('hermida_categories', JSON.stringify(next));
    setActiveCategory(prev => {
      if (prev.toLowerCase() === 'todas') return prev;
      return next.some(c => c.toLowerCase() === prev.toLowerCase()) ? prev : 'Todas';
    });
  }, []);

  const syncFromCloud = useCallback(async (): Promise<boolean> => {
    try {
      const [freshProds, freshSettings] = await Promise.all([
        neonApi.getProducts().catch(() => null),
        neonApi.getSettings().catch(() => null)
      ]);

      let ok = false;
      if (freshProds && Array.isArray(freshProds) && freshProds.length > 0) {
        ok = true;
        setProducts(prev => {
          if (computeCatalogSignature(prev) !== computeCatalogSignature(freshProds)) {
            safeStorageSet('hermida_products', JSON.stringify(freshProds));
            return freshProds;
          }
          return prev;
        });
      }
      if (freshSettings && typeof freshSettings === 'object') {
        ok = true;
        applySettings(freshSettings);
      }
      return ok;
    } catch {
      return false;
    } finally {
      setLoading(false);
    }
  }, [applySettings]);

  // Initial load + smart background sync (pauses when tab hidden or admin open)
  useEffect(() => {
    let isMounted = true;
    const kickoff = window.setTimeout(() => {
      if (isMounted) void syncFromCloud();
    }, 0);

    const interval = window.setInterval(() => {
      if (!isMounted || document.hidden || isAdminAuthRef.current) return;
      neonApi
        .getProducts()
        .then(freshProds => {
          if (!isMounted || isAdminAuthRef.current || !Array.isArray(freshProds) || freshProds.length === 0) return;
          setProducts(prev => {
            if (computeCatalogSignature(prev) !== computeCatalogSignature(freshProds)) {
              safeStorageSet('hermida_products', JSON.stringify(freshProds));
              return freshProds;
            }
            return prev;
          });
        })
        .catch(() => {
          // silently keep cache
        });
    }, 30000);

    return () => {
      isMounted = false;
      window.clearTimeout(kickoff);
      window.clearInterval(interval);
    };
  }, [syncFromCloud]);

  // Hash route (#admin)
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash === '#admin' && !isAdminAuthRef.current) {
        setShowAdminLogin(true);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Scroll header elevation & reveal animations
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24);
      const reveals = document.querySelectorAll('.reveal');
      const windowHeight = window.innerHeight;
      reveals.forEach(el => {
        if (el.getBoundingClientRect().top < windowHeight - 80) {
          el.classList.add('active');
        }
      });
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Save cart
  useEffect(() => {
    safeStorageSet('hermida_cart', JSON.stringify(cart));
  }, [cart]);

  // Body scroll lock for overlays
  useEffect(() => {
    const hasModal = showAdminLogin || isAdminAuth || isCartOpen || Boolean(selectedProductDetails) || isMobileFiltersOpen;
    if (hasModal) {
      const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (scrollBarWidth > 0) {
        document.body.style.paddingRight = `${scrollBarWidth}px`;
      }
    } else {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.paddingRight = '';
    };
  }, [showAdminLogin, isAdminAuth, isCartOpen, selectedProductDetails, isMobileFiltersOpen]);

  // Secret 5-click trigger on brand logo
  const handleLogoClick = () => {
    if (logoClickTimerRef.current) window.clearTimeout(logoClickTimerRef.current);
    const next = logoClicks + 1;
    if (next >= 5) {
      setShowAdminLogin(true);
      setLogoClicks(0);
    } else {
      setLogoClicks(next);
      logoClickTimerRef.current = window.setTimeout(() => setLogoClicks(0), 2500);
    }
  };

  useEffect(() => {
    return () => {
      if (logoClickTimerRef.current) window.clearTimeout(logoClickTimerRef.current);
    };
  }, []);

  // ESC key closes quick view / cart / mobile filter sheet
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedProductDetails) setSelectedProductDetails(null);
      else if (isCartOpen) setIsCartOpen(false);
      else if (isMobileFiltersOpen) setIsMobileFiltersOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProductDetails, isCartOpen, isMobileFiltersOpen]);

  const closeAdmin = useCallback(() => {
    setIsAdminAuth(false);
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const addToCart = useCallback((product: Product, size: string, qty = 1) => {
    if (product.status === 'agotado') return;
    const availableSizes = getSortedSizes(product.prices);
    const finalSize = availableSizes.length > 0 ? size : 'Botella';
    const finalId = `${product.id}-${finalSize}`;
    const finalName = `${product.name} (${finalSize})`;
    const priceRaw = getPriceForSize(product, finalSize);

    setCart(prev => {
      const existing = prev.find(item => item.id === finalId);
      if (existing) {
        return prev.map(item =>
          item.id === finalId
            ? { ...item, priceRaw, price: formatCOP(priceRaw), quantity: item.quantity + qty }
            : item
        );
      }
      return [
        ...prev,
        {
          ...product,
          id: finalId,
          productId: product.id,
          name: finalName,
          priceRaw,
          price: formatCOP(priceRaw),
          quantity: qty,
          selectedSize: finalSize
        }
      ];
    });
  }, []);

  const handleQuickView = useCallback((product: Product, size: string) => {
    setSelectedProductDetails(product);
    setSelectedDetailsSize(size);
    setSelectedDetailsQty(1);
  }, []);

  const updateCartQuantity = (id: string, delta: number) => {
    setCart(prev =>
      prev
        .map(item => (item.id === id ? { ...item, quantity: item.quantity + delta } : item))
        .filter(item => item.quantity > 0)
    );
  };

  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  const cartItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.priceRaw * item.quantity, 0),
    [cart]
  );

  const handleCheckout = () => {
    if (cart.length === 0) return;
    const lines = [
      '*NUEVO PEDIDO - HERMIDA PERFUMES*',
      '',
      ...cart.map(
        item => `• ${item.quantity}x ${item.name} — ${formatCOP(item.priceRaw * item.quantity)}`
      ),
      '',
      `*TOTAL: ${formatCOP(cartTotal)}*`,
      '',
      'Hola, me gustaría confirmar disponibilidad y envío para este pedido.'
    ];
    const encoded = encodeURIComponent(lines.join('\n'));
    window.open(`https://wa.me/${phoneNumber}?text=${encoded}`, '_blank', 'noopener,noreferrer');
  };

  const handleConsultProduct = (product: Product, size: string) => {
    const msg = `Hola Hermida Perfumes, quiero información sobre ${product.name} (${size}) - ${formatCOP(getPriceForSize(product, size))}.`;
    window.open(
      `https://wa.me/${phoneNumber}?text=${encodeURIComponent(msg)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const displayCategories = useMemo(
    () => [
      'Todas',
      ...Array.from(new Set(categories.map(c => c.trim()))).filter(
        c => c && c.toLowerCase() !== 'todas'
      )
    ],
    [categories]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { Todas: products.length };
    displayCategories.forEach(cat => {
      if (cat === 'Todas') return;
      map[cat] = products.filter(p => {
        if (cat.toLowerCase() === 'decants') {
          return isProductDecant(p) || getProductCategories(p).some(c => c.toLowerCase() === 'decants');
        }
        return getProductCategories(p).some(c => c.toLowerCase() === cat.toLowerCase());
      }).length;
    });
    return map;
  }, [products, displayCategories]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = products.filter(p => {
      if (activeCategory.toLowerCase() === 'decants') {
        const hasDec = isProductDecant(p);
        const inCats = getProductCategories(p).some(c => c.toLowerCase() === 'decants');
        if (!hasDec && !inCats) return false;
      } else if (activeCategory.toLowerCase() !== 'todas') {
        const match = getProductCategories(p).some(
          c => c.toLowerCase() === activeCategory.toLowerCase()
        );
        if (!match) return false;
      }

      if (!q) return true;
      const matchName = p.name.toLowerCase().includes(q);
      const matchCat = getProductCategories(p).some(c => c.toLowerCase().includes(q));
      const matchDesc = (p.description || '').toLowerCase().includes(q);
      return matchName || matchCat || matchDesc;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => getDisplayPriceRange(a) - getDisplayPriceRange(b));
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => getDisplayPriceRange(b) - getDisplayPriceRange(a));
    }
    if (sortBy === 'name-asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }
    // featured: active items before out-of-stock
    return [...list].sort((a, b) => {
      const aOut = a.status === 'agotado' ? 1 : 0;
      const bOut = b.status === 'agotado' ? 1 : 0;
      return aOut - bOut;
    });
  }, [products, activeCategory, searchQuery, sortBy]);

  const scrollToCatalog = (category?: string) => {
    if (category) setActiveCategory(category);
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
  };

  const marqueeItems = useMemo(() => {
    const base = announcements.length > 0 ? announcements : DEFAULT_ANNOUNCEMENTS;
    return [...base, ...base, ...base, ...base];
  }, [announcements]);

  const isDecantsTab = activeCategory.toLowerCase() === 'decants';

  return (
    <>
      {/* Announcement Bar */}
      <div className="announcement-bar" aria-label="Anuncios de la tienda">
        <div className="announcement-scroll">
          {marqueeItems.map((ann, idx) => (
            <span key={`${ann}-${idx}`} className="announcement-item">
              {ann}
              <span className="dot" aria-hidden="true">✦</span>
            </span>
          ))}
        </div>
      </div>

      {/* Header */}
      <header className={`premium-header ${isScrolled ? 'is-scrolled' : ''}`}>
        <div className="header-container">
          <div
            className="logo-section"
            onClick={handleLogoClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            title="Hermida Perfumes"
          >
            <img
              src={siteLogo}
              alt="Hermida Perfumes"
              className="logo-img"
              onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
            />
            <div className="logo-text">
              <span className="store-name">HERMIDA</span>
              <span className="tagline">Perfumes</span>
            </div>
          </div>

          <nav className="desktop-nav" aria-label="Navegación principal">
            <a href="#catalogo" className="nav-link">Catálogo</a>
            <button type="button" className="nav-link" onClick={() => scrollToCatalog('Decants')}>
              Decants
            </button>
            <a href="#como-pedir" className="nav-link">Cómo Pedir</a>
            <a href="#contacto" className="nav-link">Contacto</a>
          </nav>

          <div className="header-icons">
            <button
              type="button"
              className="header-icon-btn"
              onClick={() => {
                document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                window.setTimeout(() => searchInputRef.current?.focus(), 350);
              }}
              aria-label="Buscar fragancia"
              title="Buscar fragancia"
            >
              <Search size={19} />
            </button>

            <button
              type="button"
              className="admin-header-trigger-btn"
              onClick={() => setShowAdminLogin(true)}
              aria-label="Panel Administrativo"
              title="Panel de Administración"
            >
              <User size={16} />
              <span className="admin-btn-label">Admin</span>
            </button>

            <button
              type="button"
              className="premium-cart-btn"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Ver carrito (${cartItemCount} productos)`}
            >
              <ShoppingBag size={18} />
              <span className="cart-badge-inline">{cartItemCount}</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Editorial Luxury Hero */}
        <section className="hero-section">
          <div className="hero-background" aria-hidden="true" />
          <div className="hero-scrim" aria-hidden="true" />

          <div className="hero-content">
            <span className="hero-eyebrow">
              <Sparkles size={13} />
              ALTA PERFUMERÍA · ORIGINALES & DECANTS
            </span>
            <h1 className="hero-title">
              El arte de dejar una <em>huella inolvidable.</em>
            </h1>
            <p className="hero-desc">
              Descubre fragancias árabes, de diseñador y nicho en botellas selladas o en formato decant de 3ml, 5ml y 10ml para probar antes de elegir.
            </p>
            <div className="hero-cta-group">
              <button type="button" className="btn-hero-primary" onClick={() => scrollToCatalog('Todas')}>
                <span>Explorar Catálogo</span>
                <ArrowRight size={17} />
              </button>
              <button type="button" className="btn-hero-ghost" onClick={() => scrollToCatalog('Decants')}>
                <Droplets size={16} />
                <span>Ver Decants</span>
              </button>
            </div>
          </div>

          <div className="hero-trust-bar">
            <div className="hero-trust-inner">
              <div className="trust-item">
                <CheckCircle2 size={16} />
                <span>100% Originales</span>
              </div>
              <div className="trust-item">
                <Droplets size={16} />
                <span>Decants desde 3 ml</span>
              </div>
              <div className="trust-item">
                <Truck size={16} />
                <span>Envíos a toda Colombia</span>
              </div>
              <div className="trust-item">
                <ShieldCheck size={16} />
                <span>Compra Segura</span>
              </div>
            </div>
          </div>
        </section>

        {/* Catalog Section */}
        <section className="catalog-section" id="catalogo">
          <div className="catalog-header reveal">
            <span className="section-eyebrow">COLECCIÓN CURADA</span>
            <h2>Nuestra Colección</h2>
            <p className="catalog-subtitle">
              {filteredProducts.length} {filteredProducts.length === 1 ? 'fragancia disponible' : 'fragancias disponibles'}
              {activeCategory !== 'Todas' ? ` en ${activeCategory}` : ''}
            </p>
          </div>

          <div className="catalog-controls reveal">
            <div className="controls-top-row">
              <div className="modern-search-wrapper">
                <Search size={18} className="search-icon" />
                <input
                  ref={searchInputRef}
                  id="main-search"
                  type="search"
                  placeholder="Busca por nombre, casa o nota olfativa..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="modern-search-input"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="controls-right-group">
                <select
                  className="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Ordenar perfumes"
                >
                  <option value="featured">Destacados</option>
                  <option value="price-asc">Menor precio</option>
                  <option value="price-desc">Mayor precio</option>
                  <option value="name-asc">Nombre A–Z</option>
                </select>

                <button
                  type="button"
                  className="mobile-filter-btn"
                  onClick={() => setIsMobileFiltersOpen(true)}
                >
                  <Filter size={16} />
                  <span>{activeCategory === 'Todas' ? 'Categorías' : activeCategory}</span>
                </button>
              </div>
            </div>

            <div className="desktop-filters" role="tablist" aria-label="Filtrar por categoría">
              {displayCategories.map(cat => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory.toLowerCase() === cat.toLowerCase()}
                  className={`filter-chip ${activeCategory.toLowerCase() === cat.toLowerCase() ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat)}
                >
                  <span>{cat}</span>
                  <span className="filter-chip-count">{categoryCounts[cat] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="skeleton-grid">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                <div key={n} className="skeleton-card">
                  <div className="skeleton-img" />
                  <div className="skeleton-text short" />
                  <div className="skeleton-text" />
                  <div className="skeleton-text button" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state">
              <Sparkles size={32} />
              <h3>No encontramos resultados</h3>
              <p>Intenta buscar otro nombre o explora todas las categorías de la colección.</p>
              <button
                type="button"
                className="btn-outline-dark"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('Todas');
                  setSortBy('featured');
                }}
              >
                Ver toda la colección
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map(product => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isDecantsTab={isDecantsTab}
                  onQuickView={handleQuickView}
                  onAddToCart={(p, sz) => {
                    addToCart(p, sz, 1);
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Decants Spotlight */}
        <section className="decants-promo-section reveal" id="decants">
          <div className="decants-promo-card">
            <span className="section-eyebrow is-gold">FORMATO DECANT</span>
            <h2>Descubre antes de llevar la botella</h2>
            <p>
              Prueba fragancias de lujo en atomizadores de vidrio de 3 ml, 5 ml y 10 ml extraídos directamente de la botella original. Ideal para tu día a día, viajes o elegir tu próximo perfume firma.
            </p>
            <button type="button" className="btn-gold-pill" onClick={() => scrollToCatalog('Decants')}>
              <Droplets size={16} />
              <span>Explorar Decants ({categoryCounts['Decants'] ?? products.filter(isProductDecant).length})</span>
            </button>
          </div>
        </section>

        {/* How to Order Editorial Section */}
        <section className="editorial-section reveal" id="como-pedir">
          <div className="editorial-content">
            <span className="section-eyebrow is-gold">EXPERIENCIA HERMIDA</span>
            <h2>Pedir tu fragancia es rápido y seguro</h2>
            <div className="steps-grid">
              <div className="step-card">
                <span className="step-num">01</span>
                <h3>Elige tu aroma</h3>
                <p>Explora el catálogo por categoría, notas o busca tu fragancia favorita.</p>
              </div>
              <div className="step-card">
                <span className="step-num">02</span>
                <h3>Selecciona formato</h3>
                <p>Escoge botella completa o decant y agrégalo a tu carrito de compras.</p>
              </div>
              <div className="step-card">
                <span className="step-num">03</span>
                <h3>Confirma por WhatsApp</h3>
                <p>Te respondemos al instante para coordinar pago seguro y envío a tu ciudad.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="footer" id="contacto">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="footer-brand-row">
              <img
                src={siteLogo}
                alt="Hermida Perfumes"
                className="footer-logo"
                onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
              />
              <div>
                <h3>HERMIDA</h3>
                <span>PERFUMES</span>
              </div>
            </div>
            <p>Perfumería original y decants seleccionados con asesoría personalizada y envíos seguros a toda Colombia.</p>
          </div>

          <div className="footer-links">
            <h4>Navegación</h4>
            <a href="#catalogo">Catálogo completo</a>
            <button type="button" onClick={() => scrollToCatalog('Decants')}>Decants disponibles</button>
            <a href="#como-pedir">Cómo pedir</a>
            <button type="button" className="footer-admin-link" onClick={() => setShowAdminLogin(true)}>
              <ShieldCheck size={14} />
              <span>Acceso Administrativo</span>
            </button>
          </div>

          <div className="footer-social">
            <h4>Conecta con nosotros</h4>
            <div className="social-links-row">
              <a
                href={instagramUrl || 'https://instagram.com'}
                target="_blank"
                rel="noreferrer"
                className="social-icon"
                aria-label="Instagram"
              >
                IG
              </a>
              {tiktokUrl && (
                <a
                  href={tiktokUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="social-icon"
                  aria-label="TikTok"
                >
                  TK
                </a>
              )}
              <a
                href={`https://wa.me/${phoneNumber}`}
                target="_blank"
                rel="noreferrer"
                className="social-icon"
                aria-label="WhatsApp"
              >
                WA
              </a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} Hermida Perfumes. Todos los derechos reservados.</p>
        </div>
      </footer>

      {/* WhatsApp FAB */}
      <a
        href={`https://wa.me/${phoneNumber}`}
        target="_blank"
        rel="noreferrer"
        className="whatsapp-fab"
        aria-label="Chatear por WhatsApp"
        title="Asesoría por WhatsApp"
      >
        <svg viewBox="0 0 24 24" fill="white" width="27" height="27">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
        </svg>
      </a>

      {/* Quick View Product Modal */}
      {selectedProductDetails && (
        <div
          className="premium-modal-overlay"
          onClick={() => setSelectedProductDetails(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selectedProductDetails.name}
        >
          <div className="premium-modal-content" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              className="premium-modal-close"
              onClick={() => setSelectedProductDetails(null)}
              aria-label="Cerrar vista rápida"
            >
              <X size={20} />
            </button>

            <div className="premium-modal-grid">
              <div className="modal-img-col">
                <img
                  src={selectedProductDetails.image || FALLBACK_IMAGE}
                  alt={selectedProductDetails.name}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                />
              </div>

              <div className="modal-info-col">
                <div className="modal-meta-row">
                  <span className="modal-brand">{selectedProductDetails.category || 'Fragancia'}</span>
                  {selectedProductDetails.status === 'agotado' && (
                    <span className="modal-out-badge">Agotado</span>
                  )}
                  {selectedProductDetails.promotion && (
                    <span className="modal-promo-badge">{selectedProductDetails.promotion}</span>
                  )}
                </div>

                <h2 className="modal-title">{selectedProductDetails.name}</h2>

                <div className="modal-price-wrap">
                  <span className="modal-price">
                    {formatCOP(getPriceForSize(selectedProductDetails, selectedDetailsSize))}
                  </span>
                  <span className="modal-size-caption">
                    {getSizeLabel(selectedDetailsSize)}
                  </span>
                </div>

                <p className="modal-desc">
                  {selectedProductDetails.description ||
                    'Una fragancia original, elegante y duradera. Seleccionada para dejar una impresión inolvidable.'}
                </p>

                {getSortedSizes(selectedProductDetails.prices).length > 0 && (
                  <div className="modal-sizes">
                    <h4>Selecciona la presentación</h4>
                    <div className="size-selector-grid">
                      {getSortedSizes(selectedProductDetails.prices).map(size => (
                        <button
                          key={size}
                          type="button"
                          className={`size-box ${selectedDetailsSize === size ? 'active' : ''}`}
                          onClick={() => setSelectedDetailsSize(size)}
                        >
                          <span className="sz-name">{size}</span>
                          <span className="sz-price">
                            {formatCOP(selectedProductDetails.prices![size])}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="modal-buy-row">
                  <div className="modal-qty-picker">
                    <button
                      type="button"
                      onClick={() => setSelectedDetailsQty(q => Math.max(1, q - 1))}
                      aria-label="Reducir cantidad"
                    >
                      <Minus size={15} />
                    </button>
                    <span>{selectedDetailsQty}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedDetailsQty(q => q + 1)}
                      aria-label="Aumentar cantidad"
                    >
                      <Plus size={15} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="btn-premium-solid modal-add-btn"
                    disabled={selectedProductDetails.status === 'agotado'}
                    onClick={() => {
                      addToCart(selectedProductDetails, selectedDetailsSize, selectedDetailsQty);
                      setSelectedProductDetails(null);
                      setIsCartOpen(true);
                    }}
                  >
                    {selectedProductDetails.status === 'agotado'
                      ? 'AGOTADO'
                      : `AGREGAR · ${formatCOP(getPriceForSize(selectedProductDetails, selectedDetailsSize) * selectedDetailsQty)}`}
                  </button>
                </div>

                <button
                  type="button"
                  className="modal-whatsapp-btn"
                  onClick={() => handleConsultProduct(selectedProductDetails, selectedDetailsSize)}
                >
                  <MessageCircle size={16} />
                  <span>Consultar por WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      <div
        className={`cart-overlay ${isCartOpen ? 'open' : ''}`}
        onClick={() => setIsCartOpen(false)}
      />
      <aside className={`modern-cart-drawer ${isCartOpen ? 'open' : ''}`} aria-label="Carrito de compras">
        <div className="cart-header">
          <div>
            <h3>Tu Carrito ({cartItemCount})</h3>
            {cart.length > 0 && (
              <button
                type="button"
                className="clear-cart-link"
                onClick={() => setCart([])}
              >
                Vaciar carrito
              </button>
            )}
          </div>
          <button
            type="button"
            className="close-cart-btn"
            onClick={() => setIsCartOpen(false)}
            aria-label="Cerrar carrito"
          >
            <X size={20} />
          </button>
        </div>

        <div className="cart-items">
          {cart.length === 0 ? (
            <div className="empty-cart-modern">
              <div className="empty-cart-icon">
                <ShoppingBag size={30} />
              </div>
              <h4>Tu carrito está vacío</h4>
              <p>Explora nuestra colección y agrega tus fragancias favoritas.</p>
              <button type="button" className="btn-outline-dark" onClick={() => setIsCartOpen(false)}>
                Explorar perfumes
              </button>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.id} className="modern-cart-item">
                <img
                  src={item.image || FALLBACK_IMAGE}
                  alt={item.name}
                  onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMAGE; }}
                />
                <div className="item-info">
                  <h4>{item.name}</h4>
                  <span className="item-price">{formatCOP(item.priceRaw)} c/u</span>
                  <div className="item-actions">
                    <div className="qty-picker">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.id, -1)}
                        aria-label="Disminuir cantidad"
                      >
                        <Minus size={13} />
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.id, 1)}
                        aria-label="Aumentar cantidad"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <strong className="item-line-total">
                      {formatCOP(item.priceRaw * item.quantity)}
                    </strong>
                    <button
                      type="button"
                      className="trash-btn"
                      onClick={() => removeFromCart(item.id)}
                      aria-label={`Quitar ${item.name}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="cart-footer-modern">
            <div className="cart-total-modern">
              <span>Subtotal</span>
              <strong>{formatCOP(cartTotal)}</strong>
            </div>
            <p className="cart-shipping-note">Envíos asegurados a toda Colombia. Pago coordinado por WhatsApp.</p>
            <button type="button" className="btn-whatsapp-checkout" onClick={handleCheckout}>
              <MessageCircle size={18} />
              <span>Finalizar Pedido por WhatsApp</span>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Filter Sheet */}
      <div
        className={`mobile-filters-overlay ${isMobileFiltersOpen ? 'open' : ''}`}
        onClick={() => setIsMobileFiltersOpen(false)}
      />
      <div className={`mobile-filters-sheet ${isMobileFiltersOpen ? 'open' : ''}`} role="dialog" aria-label="Filtrar por categoría">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-header">
          <h3>Filtrar por categoría</h3>
          <button type="button" onClick={() => setIsMobileFiltersOpen(false)} aria-label="Cerrar filtros">
            <X size={20} />
          </button>
        </div>
        <div className="sheet-content">
          {displayCategories.map(cat => (
            <button
              key={cat}
              type="button"
              className={`sheet-filter-btn ${activeCategory.toLowerCase() === cat.toLowerCase() ? 'active' : ''}`}
              onClick={() => {
                setActiveCategory(cat);
                setIsMobileFiltersOpen(false);
              }}
            >
              <span>{cat}</span>
              <span className="sheet-filter-count">{categoryCounts[cat] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Admin PIN Login Modal (Reference-inspired, Hermida Palette) */}
      <AdminLoginModal
        isOpen={showAdminLogin}
        expectedPin={adminPin}
        onClose={() => {
          setShowAdminLogin(false);
          if (window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        onSuccess={() => {
          setShowAdminLogin(false);
          setIsAdminAuth(true);
        }}
      />

      {/* Unified Single-Window Admin Dashboard */}
      <AdminDashboard
        isOpen={isAdminAuth}
        products={products}
        categories={categories}
        settings={{
          siteLogo,
          phoneNumber,
          instagramUrl,
          tiktokUrl,
          announcements,
          adminPin
        }}
        initialProductsSeed={SEED_PRODUCTS}
        onClose={closeAdmin}
        onSyncRefresh={syncFromCloud}
        onProductsChange={handleProductsChange}
        onCategoriesChange={handleCategoriesChange}
        onSettingsChange={applySettings}
      />
    </>
  );
}

export default App;
