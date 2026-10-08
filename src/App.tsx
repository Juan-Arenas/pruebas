import { useState, useEffect, useRef } from 'react';
import { Search, ShoppingBag, User, Phone, X, Plus, Minus, Trash2, Edit, Save, Shield, UploadCloud, Filter } from 'lucide-react';
import { collection, onSnapshot, doc, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import './index.css';

type Product = {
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
  if (p.hasDecants !== undefined) return p.hasDecants;
  const cats = p.categories || (p.category ? [p.category] : []);
  if (cats.some(c => c.toLowerCase() === 'decants')) return true;
  if (!p.prices) return false;
  return Object.keys(p.prices).some(isDecantSize);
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
  const [products, setProducts] = useState<Product[]>([]);
  const [siteLogo, setSiteLogo] = useState('/logo.jpg');
  const [adminPin, setAdminPin] = useState('1907');
  const [phoneNumber, setPhoneNumber] = useState('573144679154');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [tiktokUrl, setTiktokUrl] = useState('');
  const [categories, setCategories] = useState(['Amaderados', 'Dulces', 'Cítricos']);
  const [announcements, setAnnouncements] = useState(['🚚 Envíos a toda Colombia 🇨🇴', '🛡️ Pagos 100% seguros', '⚡ Entregas rápidas y confiables']);
  const [loading, setLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = localStorage.getItem('hermida_cart');
    return saved ? JSON.parse(saved) : [];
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

  const [adminTab, setAdminTab] = useState<'menu' | 'products' | 'add' | 'settings'>('menu');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [tempImageUrl, setTempImageUrl] = useState('');
  const [customPrices, setCustomPrices] = useState<{size: string, price: number}[]>([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminCategoryFilter, setAdminCategoryFilter] = useState<'todos' | 'botellas' | 'decants' | 'agotados'>('todos');
  const [adminToast, setAdminToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setAdminToast({ message, type });
    setTimeout(() => setAdminToast(null), 3500);
  };

  useEffect(() => {
    document.body.className = 'light-theme';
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

  useEffect(() => {
    const unsubscribeProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      const prods: Product[] = [];
      snapshot.forEach((doc) => prods.push({ id: doc.id, ...doc.data() } as Product));
      setProducts(prods);
      setLoading(false);
    });

    const unsubscribeSettings = onSnapshot(doc(db, 'settings', 'global'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.siteLogo) setSiteLogo(data.siteLogo);
        if (data.adminPin) setAdminPin(data.adminPin);
        if (data.phoneNumber) setPhoneNumber(data.phoneNumber);
        if (data.instagramUrl) setInstagramUrl(data.instagramUrl);
        if (data.tiktokUrl) setTiktokUrl(data.tiktokUrl);
        if (data.categories) setCategories(data.categories);
        if (data.announcements) setAnnouncements(data.announcements);
      } else {
        setDoc(doc(db, 'settings', 'global'), {
          siteLogo: '/logo.jpg',
          adminPin: '1907',
          phoneNumber: '573144679154',
          instagramUrl: 'https://instagram.com/hermida.perfumes',
          tiktokUrl: 'https://tiktok.com/@hermida.perfumes',
          categories: ['Amaderados', 'Dulces', 'Cítricos'],
          announcements: ['🚚 Envíos a toda Colombia 🇨🇴', '🛡️ Pagos 100% seguros', '⚡ Entregas rápidas y confiables']
        });
      }
    });

    return () => {
      unsubscribeProducts();
      unsubscribeSettings();
    };
  }, []);

  useEffect(() => localStorage.setItem('hermida_cart', JSON.stringify(cart)), [cart]);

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
    if (enteredPin === adminPin) {
      setIsAdminAuth(true);
      setShowAdminLogin(false);
      setPin(['', '', '', '']);
      setAdminTab('menu');
    } else {
      alert('PIN Incorrecto');
      setPin(['', '', '', '']);
      pinRefs[0].current?.focus();
    }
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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, isLogo: boolean) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 800;
          const MAX_HEIGHT = 800;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
          } else {
            if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          
          if (isLogo) {
            updateDoc(doc(db, 'settings', 'global'), { siteLogo: dataUrl }).then(() => setIsUploading(false));
          } else {
            setTempImageUrl(dataUrl);
            setIsUploading(false);
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleToggleProductStatus = async (product: Product) => {
    const newStatus = product.status === 'agotado' ? 'activo' : 'agotado';
    try {
      await updateDoc(doc(db, 'products', product.id), { status: newStatus });
      showToast(`Estado de "${product.name}" actualizado a ${newStatus}`);
    } catch {
      showToast('Error al actualizar estado del producto', 'error');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const imgToSave = tempImageUrl || (editingProduct?.image || '');
    
    if (!imgToSave) {
      alert("Debes subir una imagen para el producto.");
      return;
    }

    const pricesObj: Record<string, number> = {};
    customPrices.forEach(p => {
      const cleanSz = normalizeSize(p.size);
      if (cleanSz && p.price > 0) {
        pricesObj[cleanSz] = p.price;
      }
    });

    const priceSizes = Object.keys(pricesObj);
    const hasDecantSizes = priceSizes.some(isDecantSize);

    // Selected categories from checkboxes
    let selectedCats = formData.getAll('product_categories') as string[];
    selectedCats = selectedCats.map(c => c.trim()).filter(Boolean);

    // Keep Decants category synchronized with presence of decants
    if (hasDecantSizes) {
      if (!selectedCats.includes('Decants')) selectedCats.push('Decants');
    } else {
      selectedCats = selectedCats.filter(c => c !== 'Decants');
    }
    selectedCats = Array.from(new Set(selectedCats));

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

    const cleanName = (formData.get('name') as string || '').trim();
    const prodData = {
      name: cleanName,
      price: `$${basePrice.toLocaleString('es-CO')}`,
      priceRaw: basePrice,
      prices: pricesObj,
      category: selectedCats.find(c => c !== 'Decants') || (formData.get('category') as string || 'Perfumes'),
      categories: selectedCats,
      hasDecants: hasDecantSizes,
      promotion: (formData.get('promotion') as string || '').trim(),
      description: (formData.get('description') as string || '').trim(),
      status: (formData.get('status') as 'activo' | 'agotado') || 'activo',
      image: imgToSave,
      updatedAt: new Date().toISOString()
    };

    try {
      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), prodData);
        showToast(`Producto "${cleanName}" actualizado exitosamente`);
      } else {
        const newRef = doc(collection(db, 'products'));
        await setDoc(newRef, prodData);
        showToast(`Producto "${cleanName}" creado exitosamente`);
      }
      setAdminTab('products');
      setEditingProduct(null);
      setTempImageUrl('');
      setCustomPrices([]);
    } catch {
      showToast("Error al guardar producto en la base de datos", "error");
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'products', id));
      showToast('Producto eliminado exitosamente');
      setDeletingProductId(null);
    } catch {
      showToast('Error al eliminar producto', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const newCategories = (formData.get('categories') as string).split(',').map(s => s.trim()).filter(s => s);
    const newAnns = (formData.get('announcements') as string).split(',').map(s => s.trim()).filter(s => s);
    
    await updateDoc(doc(db, 'settings', 'global'), {
      phoneNumber: formData.get('phoneNumber'),
      instagramUrl: formData.get('instagramUrl'),
      tiktokUrl: formData.get('tiktokUrl'),
      categories: newCategories,
      announcements: newAnns
    });
    showToast('Configuración guardada exitosamente');
  };

  const handleSavePin = async (newPin: string) => {
    if (newPin.length === 4) {
      await updateDoc(doc(db, 'settings', 'global'), { adminPin: newPin });
      showToast('PIN actualizado exitosamente');
    }
  };

  const displayCategories = [
    'Todas',
    'Decants',
    ...categories.filter(c => c !== 'Decants' && c !== 'Todas')
  ];

  const filteredProducts = products.filter(p => {
    // Category match
    if (activeCategory === 'Decants') {
      if (!isProductDecant(p)) return false;
    } else if (activeCategory !== 'Todas') {
      const cats = p.categories || (p.category ? [p.category] : []);
      const match = p.category === activeCategory || cats.includes(activeCategory);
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
          <div className="logo-section" onClick={() => setLogoClicks(c => c + 1)} style={{ cursor: 'pointer' }}>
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
            <Search size={22} className="icon-btn search-trigger" onClick={() => document.getElementById('main-search')?.focus()} />
            <User size={22} className="icon-btn" onClick={() => setShowAdminLogin(true)} />
            <button className="cart-btn-header premium-cart-btn" onClick={() => setIsCartOpen(true)}>
              <ShoppingBag size={20} /> <span className="cart-badge-inline">{cart.length}</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Removed Hero Section */}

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
                placeholder="Busca tu fragancia (ej. Khamrah, Lattafa...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="modern-search-input"
              />
            </div>
            
            <div className="desktop-filters">
              {displayCategories.map(cat => (
                <button
                  key={cat}
                  className={`filter-chip ${activeCategory === cat ? 'active' : ''}`}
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

        <section className="editorial-section reveal">
          <div className="editorial-content">
            <h2>UNA FRAGANCIA DICE MÁS DE TI DE LO QUE IMAGINAS.</h2>
            <p>La perfumería es el arte de crear recuerdos imborrables.</p>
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
           </div>
           <div className="footer-social">
              <h4>Síguenos</h4>
              <div className="social-links-row">
                 <a href={instagramUrl || "https://instagram.com"} target="_blank" rel="noreferrer" className="social-icon">IG</a>
                 <a href={tiktokUrl || "https://tiktok.com"} target="_blank" rel="noreferrer" className="social-icon">TK</a>
              </div>
           </div>
        </div>
        <div className="footer-bottom">
           <p>© {new Date().getFullYear()} Hermida Perfumes. Todos los derechos reservados.</p>
        </div>
      </footer>

      <a href={`https://wa.me/${phoneNumber}`} target="_blank" rel="noreferrer" className="whatsapp-fab">
        <svg viewBox="0 0 24 24" fill="white" width="30" height="30"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
      </a>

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
                    <button className="trash-btn" onClick={() => removeFromCart(item.id)}><Trash2 size={18}/></button>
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

      <div className={`mobile-filters-overlay ${isMobileFiltersOpen ? 'open' : ''}`} onClick={() => setIsMobileFiltersOpen(false)}></div>
      <div className={`mobile-filters-sheet ${isMobileFiltersOpen ? 'open' : ''}`}>
        <div className="sheet-header">
          <h3>Filtrar por</h3>
          <button onClick={() => setIsMobileFiltersOpen(false)}><X size={24} /></button>
        </div>
        <div className="sheet-content">
          {displayCategories.map(cat => (
            <button
              key={cat}
              className={`sheet-filter-btn ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => { setActiveCategory(cat); setIsMobileFiltersOpen(false); }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {showAdminLogin && (
        <div className="modal-overlay">
          <div className="admin-login-modal">
            <button className="modal-close" onClick={() => setShowAdminLogin(false)}><X size={20} /></button>
            <div className="admin-login-header">
              <Shield size={40} color="var(--color-accent)" />
              <h2>Acceso Administrativo</h2>
            </div>
            <p className="admin-login-desc">Ingresa el PIN de 4 dígitos para gestionar tu tienda.</p>
            <div className="pin-inputs">
              {pin.map((digit, idx) => (
                <input
                  key={idx}
                  ref={pinRefs[idx]}
                  type="password"
                  maxLength={1}
                  value={digit}
                  className="pin-box"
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
            <button className="btn-premium-solid full-width" onClick={verifyPin}>Verificar PIN</button>
          </div>
        </div>
      )}

      {isAdminAuth && (
         <div className="admin-dashboard-overlay">
           <div className="admin-dashboard">
             <button className="admin-close-btn" onClick={() => setIsAdminAuth(false)}><X size={28} /></button>
             
             {adminTab === 'menu' && (
               <div className="admin-menu-view">
                 <h2>Panel de Administración</h2>
                 <div className="admin-menu-grid">
                   <button className="admin-menu-btn" onClick={() => { setEditingProduct(null); setCustomPrices([{size: '100ml', price: 0}]); setAdminTab('add'); }}>
                     <Plus size={32} /> <span>Agregar Producto</span>
                   </button>
                   <button className="admin-menu-btn" onClick={() => setAdminTab('products')}>
                     <Edit size={32} /> <span>Editar Productos</span>
                   </button>
                   <button className="admin-menu-btn" onClick={() => setAdminTab('settings')}>
                     <Save size={32} /> <span>Configuraciones</span>
                   </button>
                 </div>
               </div>
             )}
 
             {adminTab !== 'menu' && (
                <div className="admin-workspace">
                  {adminToast && (
                    <div className={`admin-toast ${adminToast.type}`}>
                      {adminToast.message}
                    </div>
                  )}

                  {deletingProductId && (
                    <div className="delete-confirm-overlay">
                      <div className="delete-confirm-box">
                        <h4>¿Eliminar producto?</h4>
                        <p>¿Estás seguro de que deseas eliminar permanentemente <strong>{products.find(p => p.id === deletingProductId)?.name}</strong> del catálogo?</p>
                        <div className="delete-confirm-actions">
                          <button className="btn-secondary" onClick={() => setDeletingProductId(null)}>Cancelar</button>
                          <button className="btn-danger-solid" onClick={() => handleDeleteProduct(deletingProductId)}>Sí, eliminar</button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="admin-workspace-header">
                    <button className="back-btn" onClick={() => setAdminTab('menu')}>&larr; Volver</button>
                    <h3>{adminTab === 'products' ? `Productos (${products.length})` : adminTab === 'add' ? (editingProduct ? 'Editar Producto' : 'Nuevo Producto') : 'Configuración'}</h3>
                  </div>
                  
                  <div className="admin-content-scroll">
                    {adminTab === 'products' && (
                      <div>
                        <div className="admin-toolbar">
                          <input 
                            type="text" 
                            placeholder="🔍 Buscar por nombre, marca o categoría..." 
                            value={adminSearch} 
                            onChange={e => setAdminSearch(e.target.value)} 
                            className="admin-search-input" 
                          />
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
                              Solo Botellas ({products.filter(p => !isProductDecant(p)).length})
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
                                          setCustomPrices(p.prices ? getSortedSizes(p.prices).map(size => ({ size, price: p.prices![size] })) : [{ size: '100ml', price: p.priceRaw || 0 }]); 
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
                          <label>Nombre del Perfume</label>
                          <input name="name" required defaultValue={editingProduct?.name} placeholder="Ej: ASAD BOURBON" />
                        </div>
                        <div className="form-group">
                          <label>Categorías</label>
                          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
                            Selecciona las etiquetas aplicables. Si agregas presentaciones pequeñas (ej: 5ml o 10ml), "Decants" se activará automáticamente.
                          </p>
                          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                            {categories.map(c => (
                              <label key={c} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', margin: 0 }}>
                                <input 
                                  type="checkbox" 
                                  name="product_categories" 
                                  value={c} 
                                  defaultChecked={editingProduct?.categories?.includes(c) || editingProduct?.category === c || (c === 'Decants' && customPrices.some(cp => isDecantSize(cp.size)))} 
                                />
                                {c}
                              </label>
                            ))}
                          </div>
                        </div>
                        <div className="form-group">
                          <label>Estado del Producto</label>
                          <select name="status" defaultValue={editingProduct?.status || 'activo'}>
                            <option value="activo">Activo (Disponible para compra)</option>
                            <option value="agotado">Agotado (Sin inventario)</option>
                          </select>
                        </div>
                        <div className="form-group">
                          <label>Descripción</label>
                          <textarea name="description" rows={3} defaultValue={editingProduct?.description} placeholder="Notas aromáticas, acordes principales y longevidad..."></textarea>
                        </div>

                        <div className="form-group">
                          <label>Presentaciones y Precios</label>
                          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
                            Usa los botones rápidos para añadir presentaciones comunes o ingresa una personalizada:
                          </p>
                          <div className="size-presets-grid">
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '100ml', price: 0 }])}>+ Botella 100ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '5ml', price: 0 }])}>+ Decant 5ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '10ml', price: 0 }])}>+ Decant 10ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '3ml', price: 0 }])}>+ Decant 3ml</button>
                            <button type="button" className="size-preset-btn" onClick={() => setCustomPrices([...customPrices, { size: '', price: 0 }])}>+ Otro Tamaño</button>
                          </div>

                          {customPrices.map((cp, idx) => {
                            const isDec = isDecantSize(cp.size);
                            return (
                              <div key={idx} className="size-row">
                                <input 
                                  type="text" 
                                  placeholder="Tamaño (ej: 5ml, 100ml)" 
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
                                  placeholder="Precio en COP (ej: 25000)" 
                                  value={cp.price || ''} 
                                  onChange={e => {
                                    const newP = [...customPrices];
                                    newP[idx].price = parseInt(e.target.value) || 0;
                                    setCustomPrices(newP);
                                  }} 
                                  required 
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
                          <label>Promoción (Opcional)</label>
                          <input name="promotion" defaultValue={editingProduct?.promotion} placeholder="Ej: 30% OFF o NUEVO" />
                        </div>
                        <div className="form-group">
                          <label>Imagen del Producto</label>
                          <div className="upload-container" style={{ alignItems: 'flex-start' }}>
                            {(tempImageUrl || editingProduct?.image) && (
                              <img src={tempImageUrl || editingProduct?.image} alt="Preview" className="image-preview" />
                            )}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', width: '100%' }}>
                              <label className="btn-outline-dark upload-btn-label">
                                {isUploading ? 'Procesando imagen...' : <><UploadCloud size={20} /> Subir Imagen desde Dispositivo</>}
                                <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, false)} disabled={isUploading} hidden />
                              </label>
                              <input 
                                type="text" 
                                placeholder="O pega una URL directa de imagen (https://...)" 
                                value={tempImageUrl} 
                                onChange={e => setTempImageUrl(e.target.value)} 
                                style={{ fontSize: '0.85rem' }}
                              />
                            </div>
                          </div>
                        </div>
                        <button type="submit" className="btn-premium-solid full-width" disabled={isUploading}>
                          <Save size={18} /> {editingProduct ? 'Guardar Cambios' : 'Crear Producto'}
                        </button>
                      </form>
                    )}

                   {adminTab === 'settings' && (
                     <form onSubmit={handleSaveSettings} className="admin-form">
                       <div className="form-group">
                         <label>WhatsApp (código país)</label>
                         <input name="phoneNumber" required defaultValue={phoneNumber} />
                       </div>
                       <div className="form-group">
                         <label>Instagram URL</label>
                         <input name="instagramUrl" defaultValue={instagramUrl} />
                       </div>
                       <div className="form-group">
                         <label>TikTok URL</label>
                         <input name="tiktokUrl" defaultValue={tiktokUrl} />
                       </div>
                       <div className="form-group">
                         <label>Categorías (comas)</label>
                         <input name="categories" required defaultValue={categories.join(', ')} />
                       </div>
                       <div className="form-group">
                         <label>Logo</label>
                         <div className="upload-container">
                           <img src={siteLogo} alt="Logo" className="image-preview" />
                           <label className="btn-outline-dark upload-btn-label">
                             {isUploading ? 'Actualizando...' : 'Subir Nuevo Logo'}
                             <input type="file" accept="image/*" onChange={(e) => handleFileUpload(e, true)} disabled={isUploading} hidden />
                           </label>
                         </div>
                       </div>
                       <div className="form-group">
                         <label>Nuevo PIN</label>
                         <input type="text" maxLength={4} id="newPinInput" />
                         <button type="button" className="btn-outline-dark" onClick={() => {
                           const input = document.getElementById('newPinInput') as HTMLInputElement;
                           if (input.value.length === 4) { handleSavePin(input.value); input.value = ''; }
                         }}>Actualizar PIN</button>
                       </div>
                       <button type="submit" className="btn-premium-solid full-width">
                         Guardar Configuración
                       </button>
                     </form>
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
