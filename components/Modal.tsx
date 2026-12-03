'use client';

import React, { useEffect, useRef } from 'react';

interface ModalProps {
  ariaLabelledBy: string;
  onClose: () => void;
  maxWidthClass?: string;
  alignBottomOnMobile?: boolean;
  children: React.ReactNode;
}

let openModalCount = 0;

/**
 * Native <dialog> modal wrapper providing built-in Escape handling, focus trapping,
 * top-layer stacking, background scroll lock, and focus restoration on close.
 */
export default function Modal({
  ariaLabelledBy,
  onClose,
  maxWidthClass = 'max-w-lg',
  alignBottomOnMobile = false,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    openModalCount += 1;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = previousOverflow || '';
      }
      if (dialog?.open) {
        dialog.close();
      }
      if (triggerRef.current && document.contains(triggerRef.current)) {
        triggerRef.current.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={ariaLabelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          onClose();
        }
      }}
      className={`fk-modal m-auto w-full bg-transparent p-0 border-0 max-w-none max-h-none overflow-visible hidden open:flex ${
        alignBottomOnMobile
          ? 'fixed inset-0 items-end sm:items-center justify-center sm:p-4'
          : 'fixed inset-0 items-center justify-center p-2 sm:p-4'
      }`}
    >
      <div
        className={`w-full ${maxWidthClass} bg-white border border-slate-200 shadow-2xl flex flex-col max-h-[94vh] overflow-hidden overscroll-contain ${
          alignBottomOnMobile ? 'rounded-t-3xl sm:rounded-2xl' : 'rounded-2xl'
        }`}
      >
        {children}
      </div>
    </dialog>
  );
}
