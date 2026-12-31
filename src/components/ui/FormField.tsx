import React, { useId, useState } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';

interface BaseFieldProps {
  label: string;
  helperText?: string;
  error?: string | null;
  required?: boolean;
  containerClassName?: string;
}

export interface InputFieldProps
  extends BaseFieldProps,
    Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id?: string;
  leftIcon?: React.ReactNode;
  enablePasswordToggle?: boolean;
}

export function InputField({
  id: providedId,
  label,
  helperText,
  error,
  required,
  containerClassName = '',
  leftIcon,
  enablePasswordToggle = false,
  type = 'text',
  className = '',
  ...rest
}: InputFieldProps) {
  const autoId = useId();
  const id = providedId || autoId;
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === 'password' && enablePasswordToggle;
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;

  return (
    <div className={`space-y-1 ${containerClassName}`}>
      <label
        htmlFor={id}
        className="block text-xs font-bold text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span className="text-[var(--color-error)] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className="relative">
        {leftIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]"
          >
            {leftIcon}
          </span>
        )}

        <input
          id={id}
          type={resolvedType}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={[
            'w-full min-h-[44px] rounded-[12px] border px-3.5 py-2.5 text-sm leading-6',
            'bg-[var(--bg-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] placeholder:opacity-70',
            'transition-colors duration-150 focus:outline-none focus:ring-2',
            error
              ? 'border-[var(--color-error)] bg-[var(--color-error-soft)] focus:ring-[var(--color-error)]'
              : 'border-[var(--border-subtle)] focus:border-[var(--accent)] focus:ring-[var(--accent)]',
            leftIcon ? 'pl-10' : '',
            isPassword ? 'pr-12' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={showPassword}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] rounded-[10px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Eye className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-[var(--color-error)] flex items-start gap-1.5 pt-0.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-[var(--text-secondary)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

export interface SelectFieldProps
  extends BaseFieldProps,
    Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  id?: string;
}

export function SelectField({
  id: providedId,
  label,
  helperText,
  error,
  required,
  containerClassName = '',
  className = '',
  children,
  ...rest
}: SelectFieldProps) {
  const autoId = useId();
  const id = providedId || autoId;
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div className={`space-y-1 ${containerClassName}`}>
      <label
        htmlFor={id}
        className="block text-xs font-bold text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span className="text-[var(--color-error)] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={[
          'w-full min-h-[44px] rounded-[12px] border px-3.5 py-2.5 text-sm font-medium',
          'bg-[var(--bg-subtle)] text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus:ring-2',
          error
            ? 'border-[var(--color-error)] focus:ring-[var(--color-error)]'
            : 'border-[var(--border-subtle)] focus:border-[var(--accent)] focus:ring-[var(--accent)]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      >
        {children}
      </select>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-[var(--color-error)] flex items-start gap-1.5 pt-0.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-[var(--text-secondary)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

export interface TextareaFieldProps
  extends BaseFieldProps,
    Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  id?: string;
}

export function TextareaField({
  id: providedId,
  label,
  helperText,
  error,
  required,
  containerClassName = '',
  className = '',
  ...rest
}: TextareaFieldProps) {
  const autoId = useId();
  const id = providedId || autoId;
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div className={`space-y-1 ${containerClassName}`}>
      <label
        htmlFor={id}
        className="block text-xs font-bold text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span className="text-[var(--color-error)] ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <textarea
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={[
          'w-full rounded-[12px] border px-3.5 py-2.5 text-sm leading-6',
          'bg-[var(--bg-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] placeholder:opacity-70',
          'transition-colors duration-150 focus:outline-none focus:ring-2',
          error
            ? 'border-[var(--color-error)] bg-[var(--color-error-soft)] focus:ring-[var(--color-error)]'
            : 'border-[var(--border-subtle)] focus:border-[var(--accent)] focus:ring-[var(--accent)]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      />

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-semibold text-[var(--color-error)] flex items-start gap-1.5 pt-0.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-[var(--text-secondary)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
