import React, { memo, useMemo, useState } from 'react';
import { Check, Droplets, Eye, Plus } from 'lucide-react';
import type { Product } from '../types';
import {
  FALLBACK_IMAGE,
  formatCOP,
  getDefaultSelectedSize,
  getPriceForSize,
  getSizeLabel,
  getSortedSizes,
  isDecantSize,
  isProductDecant
} from '../utils';

interface ProductCardProps {
  product: Product;
  isDecantsTab: boolean;
  onQuickView: (product: Product, size: string) => void;
  onAddToCart: (product: Product, size: string) => void;
}

const ProductCardComponent: React.FC<ProductCardProps> = ({
  product,
  isDecantsTab,
  onQuickView,
  onAddToCart
}) => {
  const sortedSizes = useMemo(() => getSortedSizes(product.prices), [product.prices]);
  const [pickedSize, setPickedSize] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  const selectedSize = useMemo(() => {
    if (pickedSize && sortedSizes.includes(pickedSize)) {
      if (!isDecantsTab || isDecantSize(pickedSize)) {
        return pickedSize;
      }
    }
    return getDefaultSelectedSize(product, isDecantsTab);
  }, [pickedSize, sortedSizes, isDecantsTab, product]);

  const hasMultipleSizes = sortedSizes.length > 1;
  const currentPrice = getPriceForSize(product, selectedSize);
  const hasDecants = useMemo(() => isProductDecant(product), [product]);
  const isOut = product.status === 'agotado';

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOut) return;
    onAddToCart(product, selectedSize);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1100);
  };

  return (
    <article className={`hp-card ${isOut ? 'is-out' : ''}`}>
      <div
        className="hp-card-media"
        onClick={() => onQuickView(product, selectedSize)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onQuickView(product, selectedSize);
          }
        }}
        aria-label={`Ver detalles de ${product.name}`}
      >
        <div className="hp-card-badges">
          {product.promotion && (
            <span className="hp-card-badge is-promo">{product.promotion}</span>
          )}
          {isOut && (
            <span className="hp-card-badge is-agotado">Agotado</span>
          )}
        </div>

        <img
          src={product.image || FALLBACK_IMAGE}
          alt={product.name}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            const target = e.currentTarget as HTMLImageElement;
            if (target.src !== window.location.origin + FALLBACK_IMAGE) {
              target.src = FALLBACK_IMAGE;
            }
          }}
        />

        <div className="hp-card-quickview">
          <Eye size={14} />
          <span>Vista rápida</span>
        </div>
      </div>

      <div className="hp-card-body">
        <div className="hp-card-meta">
          {product.category && (
            <span className="hp-card-category">{product.category}</span>
          )}
          {hasDecants && (
            <span className="hp-card-decant-tag">
              <Droplets size={10} />
              Decants
            </span>
          )}
        </div>

        <h3
          className="hp-card-title"
          onClick={() => onQuickView(product, selectedSize)}
        >
          {product.name}
        </h3>

        <div className="hp-card-price-row">
          <strong className="hp-card-price">{formatCOP(currentPrice)}</strong>
          <span className="hp-card-size-label">{getSizeLabel(selectedSize)}</span>
        </div>

        {hasMultipleSizes && (
          <div className="hp-card-sizes" role="group" aria-label={`Presentaciones de ${product.name}`}>
            {sortedSizes.map(size => (
              <button
                key={size}
                type="button"
                className={`hp-size-chip ${selectedSize === size ? 'is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setPickedSize(size);
                }}
                title={`${size}: ${formatCOP(getPriceForSize(product, size))}`}
              >
                {size}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          className={`hp-card-add-btn ${justAdded ? 'is-added' : ''}`}
          disabled={isOut}
          onClick={handleAdd}
        >
          {isOut ? (
            'AGOTADO'
          ) : justAdded ? (
            <>
              <Check size={14} />
              <span>AGREGADO</span>
            </>
          ) : (
            <>
              <Plus size={14} />
              <span>AGREGAR ({selectedSize})</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
};

export const ProductCard = memo(ProductCardComponent);
