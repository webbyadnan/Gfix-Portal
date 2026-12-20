import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export interface GInputProps {
  label: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  disabled?: boolean;
  id?: string;
  autoComplete?: string;
}

export function GInput({
  label,
  type = 'text',
  value,
  onChange,
  error,
  icon,
  rightIcon,
  disabled = false,
  id,
  autoComplete,
}: GInputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

  const fieldId = id ?? `ginput-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="ginput-wrap">
      <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}>
        <div className={`ginput-field${error ? ' ginput-field--error' : ''}`}>
          {icon && (
            <span className="ginput-icon">{icon}</span>
          )}

          <input
            id={fieldId}
            type={inputType}
            value={value}
            onChange={onChange}
            disabled={disabled}
            autoComplete={autoComplete}
            placeholder=" "
            className="ginput-input"
          />

          <label htmlFor={fieldId} className="ginput-label">{label}</label>

          {isPassword && (
            <button
              type="button"
              className="ginput-pw-toggle"
              onClick={() => setShowPassword((v) => !v)}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          )}
          {!isPassword && rightIcon && (
            <span className="ginput-right-icon">{rightIcon}</span>
          )}
        </div>
      </div>

      {error && (
        <p className="ginput-error">{error}</p>
      )}
    </div>
  );
}
