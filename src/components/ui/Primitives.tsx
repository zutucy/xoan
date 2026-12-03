/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Loader2, X } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'outline'
  | 'ghost'
  | 'icon'
  | 'danger';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[#F07845] hover:bg-[#DC6336] text-[#0D0F12] font-semibold border border-transparent shadow-sm',
  secondary:
    'bg-[#1D232B] hover:bg-[#252D37] text-[#F5F5F2] font-medium border border-[#2B323C] hover:border-[#3A4350]',
  soft:
    'bg-[#F07845]/12 hover:bg-[#F07845]/20 text-[#F07845] font-medium border border-[#F07845]/35',
  outline:
    'bg-transparent hover:bg-[#1D232B]/70 text-[#F5F5F2] font-medium border border-[#2B323C] hover:border-[#3A4350]',
  ghost:
    'bg-transparent hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] font-medium border border-transparent',
  icon:
    'bg-[#15191F] hover:bg-[#1D232B] text-[#A0A7B1] hover:text-[#F5F5F2] font-medium border border-[#2B323C] hover:border-[#3A4350]',
  danger:
    'bg-[#E16A6A]/15 hover:bg-[#E16A6A]/25 text-[#E16A6A] font-medium border border-[#E16A6A]/35',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-1.5 text-xs rounded-lg min-h-[36px]',
  md: 'px-4 py-2 text-sm rounded-lg min-h-[40px]',
  lg: 'px-5 py-2.5 text-sm rounded-xl min-h-[44px]',
  icon: 'w-[40px] h-[40px] p-0 rounded-lg',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return `inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 xoan-transition cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F07845] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D0F12] ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClasses({ variant, size, className })}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export function Input({
  label,
  error,
  hint,
  id,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-[#F5F5F2]">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F12] border ${
          error ? 'border-[#E16A6A]' : 'border-[#2B323C] focus:border-[#F07845]'
        } text-[#F5F5F2] placeholder:text-[#A0A7B1]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#F07845]/30 xoan-transition min-h-[40px] ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[#A0A7B1]">{hint}</p>}
      {error && <p className="text-xs text-[#E16A6A]">{error}</p>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  hint,
  id,
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-[#F5F5F2]">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        className={`w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F12] border ${
          error ? 'border-[#E16A6A]' : 'border-[#2B323C] focus:border-[#F07845]'
        } text-[#F5F5F2] placeholder:text-[#A0A7B1]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#F07845]/30 xoan-transition ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-[#A0A7B1]">{hint}</p>}
      {error && <p className="text-xs text-[#E16A6A]">{error}</p>}
    </div>
  );
}

export interface SelectOptionItem {
  value: string;
  label: string;
  disabled?: boolean;
}

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

function parseSelectOptions(
  children: React.ReactNode,
  explicitOptions?: SelectOptionItem[]
): SelectOptionItem[] {
  if (explicitOptions && explicitOptions.length > 0) return explicitOptions;
  const items: SelectOptionItem[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement<React.OptionHTMLAttributes<HTMLOptionElement>>(child)) return;
    if (child.type === 'option') {
      const label = extractNodeText(child.props.children);
      const val =
        child.props.value !== undefined ? String(child.props.value) : label;
      items.push({
        value: val,
        label,
        disabled: Boolean(child.props.disabled),
      });
    } else if (child.type === React.Fragment) {
      items.push(...parseSelectOptions(child.props.children));
    }
  });
  return items;
}

export function Select({
  label,
  id,
  value,
  defaultValue,
  onChange,
  disabled = false,
  options,
  placeholder = 'Select an option',
  children,
  className = '',
  'aria-label': ariaLabel,
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> & {
  label?: string;
  options?: SelectOptionItem[];
  placeholder?: string;
  children?: React.ReactNode;
}) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const listboxId = `${selectId}-listbox`;

  const parsedOptions = useMemo(
    () => parseSelectOptions(children, options),
    [children, options]
  );

  const [internalValue, setInternalValue] = useState(
    defaultValue !== undefined ? String(defaultValue) : parsedOptions[0]?.value ?? ''
  );
  const currentValue = value !== undefined ? String(value) : internalValue;

  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selectedOption = parsedOptions.find((o) => o.value === currentValue) || parsedOptions[0];

  useEffect(() => {
    if (!open) return;

    // Position upward if clipped near bottom of viewport
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 240 && rect.top > 240);
    }

    const activeIdx = parsedOptions.findIndex((o) => o.value === currentValue && !o.disabled);
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : parsedOptions.findIndex((o) => !o.disabled));

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, currentValue, parsedOptions]);

  const commitSelection = (nextVal: string) => {
    if (value === undefined) setInternalValue(nextVal);
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextVal },
        currentTarget: { value: nextVal },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
    setOpen(false);
    triggerRef.current?.focus();
  };

  const moveHighlight = (step: 1 | -1) => {
    if (parsedOptions.length === 0) return;
    let idx = highlightedIndex;
    for (let i = 0; i < parsedOptions.length; i += 1) {
      idx = (idx + step + parsedOptions.length) % parsedOptions.length;
      if (!parsedOptions[idx].disabled) {
        setHighlightedIndex(idx);
        return;
      }
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else moveHighlight(-1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open && highlightedIndex >= 0 && parsedOptions[highlightedIndex] && !parsedOptions[highlightedIndex].disabled) {
        e.preventDefault();
        commitSelection(parsedOptions[highlightedIndex].value);
      } else if (!open) {
        e.preventDefault();
        setOpen(true);
      }
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-[#A0A7B1]">
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-label={ariaLabel || label || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full px-3.5 py-2 rounded-lg bg-[#0D0F12] border text-sm text-left flex items-center justify-between gap-2.5 min-h-[40px] xoan-transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#F07845]/30 ${
          open
            ? 'border-[#F07845] bg-[#15191F]'
            : 'border-[#2B323C] hover:border-[#3A4350]'
        } ${className}`}
      >
        <span className={`truncate ${selectedOption ? 'text-[#F5F5F2]' : 'text-[#A0A7B1]'}`}>
          {selectedOption?.label || placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 xoan-transition ${
            open ? 'rotate-180 text-[#F07845]' : 'text-[#A0A7B1]'
          }`}
        />
      </button>

      {open && parsedOptions.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={label || ariaLabel || 'Options'}
          className={`absolute left-0 right-0 z-50 rounded-xl bg-[#1D232B] border border-[#2B323C] shadow-2xl py-1.5 max-h-60 overflow-y-auto xoan-sidebar-scroll xoan-dropdown-enter ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {parsedOptions.map((opt, idx) => {
            const isSelected = opt.value === currentValue;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li key={`${opt.value}-${idx}`} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setHighlightedIndex(idx)}
                  onClick={() => !opt.disabled && commitSelection(opt.value)}
                  className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 xoan-transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-[#F07845]/15 text-[#F07845] font-medium'
                      : isHighlighted
                      ? 'bg-[#252D37] text-[#F5F5F2]'
                      : 'text-[#F5F5F2] hover:bg-[#252D37]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#F07845] shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-2xl bg-[#15191F] border border-[#2B323C] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto xoan-sidebar-scroll`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h2 id="modal-title" className="text-lg font-semibold text-[#F5F5F2]">
              {title}
            </h2>
            {description && <p className="text-sm text-[#A0A7B1]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-lg text-[#A0A7B1] hover:text-[#F5F5F2] hover:bg-[#1D232B] xoan-transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <p className="text-sm text-[#A0A7B1] leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button type="button" variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] p-10 text-center flex flex-col items-center gap-3">
      <div className="w-12 h-12 rounded-xl bg-[#1D232B] border border-[#2B323C] flex items-center justify-center text-[#A0A7B1]">
        {icon}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-[#F5F5F2]">{title}</h3>
        <p className="text-sm text-[#A0A7B1] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl bg-[#E16A6A]/10 border border-[#E16A6A]/35 p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 text-sm text-[#F5F5F2] min-w-0">
        <AlertCircle className="w-4 h-4 text-[#E16A6A] shrink-0" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-xl bg-[#15191F] border border-[#2B323C] overflow-hidden animate-pulse">
      <div className="aspect-video bg-[#1D232B]" />
      <div className="p-3.5 space-y-2.5">
        <div className="h-4 bg-[#1D232B] rounded w-4/5" />
        <div className="h-3 bg-[#1D232B] rounded w-3/5" />
      </div>
    </div>
  );
}
