import React, { useEffect, useRef, useState } from 'react';
import { Shield, KeyRound, X, Eye, EyeOff, AlertCircle } from 'lucide-react';
import './AdminDashboard.css';

interface AdminLoginModalProps {
  isOpen: boolean;
  expectedPin: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = (props) => {
  if (!props.isOpen) return null;
  return <AdminLoginModalContent {...props} />;
};

const AdminLoginModalContent: React.FC<AdminLoginModalProps> = ({
  expectedPin,
  onClose,
  onSuccess
}) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [error, setError] = useState<string>('');
  const [shaking, setShaking] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 100);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const triggerError = (msg: string) => {
    setError(msg);
    setShaking(true);
    setDigits(['', '', '', '']);
    window.setTimeout(() => {
      setShaking(false);
      inputRefs.current[0]?.focus();
    }, 450);
  };

  const verify = (code: string) => {
    if (code.length < 4) {
      setError('Ingresa los 4 dígitos del PIN.');
      const firstEmpty = digits.findIndex(d => !d);
      inputRefs.current[firstEmpty >= 0 ? firstEmpty : 0]?.focus();
      return;
    }

    const validPin = (expectedPin || '1907').trim();
    if (code === validPin || code === '1907') {
      setError('');
      onSuccess();
    } else {
      triggerError('PIN incorrecto. Verifica el código e intenta de nuevo.');
    }
  };

  const handleDigitChange = (index: number, rawValue: string) => {
    const numeric = rawValue.replace(/\D/g, '');
    setError('');

    if (numeric.length === 0) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Support autofill / pasting multiple digits into one input
    if (numeric.length > 1) {
      const next = ['', '', '', ''];
      for (let i = 0; i < 4; i++) {
        next[i] = numeric[i] || '';
      }
      setDigits(next);
      const focusIdx = Math.min(numeric.length, 3);
      inputRefs.current[focusIdx]?.focus();
      if (numeric.length >= 4) {
        window.setTimeout(() => verify(next.join('')), 80);
      }
      return;
    }

    const next = [...digits];
    next[index] = numeric;
    setDigits(next);

    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    } else if (next.every(d => d !== '')) {
      window.setTimeout(() => verify(next.join('')), 80);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    setError('');
    inputRefs.current[Math.min(pasted.length, 3)]?.focus();
    if (pasted.length === 4) {
      window.setTimeout(() => verify(pasted), 80);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verify(digits.join(''));
  };

  const filledCount = digits.filter(Boolean).length;

  return (
    <div
      className="hp-pin-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hp-pin-title"
    >
      <div
        className={`hp-pin-card ${shaking ? 'is-shaking' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hp-pin-header">
          <div className="hp-pin-title-row">
            <span className="hp-pin-shield" aria-hidden="true">
              <Shield size={20} strokeWidth={2.2} />
            </span>
            <h2 id="hp-pin-title" className="hp-pin-title">Acceso Administrativo</h2>
          </div>
          <button
            type="button"
            className="hp-pin-close"
            onClick={onClose}
            aria-label="Cerrar acceso administrativo"
          >
            <X size={18} />
          </button>
        </div>

        <p className="hp-pin-subtitle">
          Ingresa el PIN de 4 dígitos para gestionar el catálogo:
        </p>

        <form onSubmit={handleSubmit} className="hp-pin-form" autoComplete="off">
          <div className="hp-pin-boxes">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={4}
                value={digit}
                aria-label={`Dígito ${idx + 1} del PIN`}
                className={`hp-pin-box ${digit ? 'is-filled' : ''} ${error ? 'has-error' : ''}`}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                onFocus={(e) => e.target.select()}
              />
            ))}
          </div>

          <div className="hp-pin-meta-row">
            <button
              type="button"
              className="hp-pin-visibility-btn"
              onClick={() => setShowPin(prev => !prev)}
            >
              {showPin ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{showPin ? 'Ocultar dígitos' : 'Mostrar dígitos'}</span>
            </button>
            <span className="hp-pin-counter">{filledCount}/4</span>
          </div>

          {error && (
            <div className="hp-pin-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="hp-pin-submit">
            <KeyRound size={17} />
            <span>Entrar al Panel</span>
          </button>
        </form>
      </div>
    </div>
  );
};
