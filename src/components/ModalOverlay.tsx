import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalScrollLock } from '../utils/modalScrollLock';

export interface ModalOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string | React.ReactNode;
  subtitle?: string | React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: string; // e.g. 'max-w-md', 'max-w-lg', 'max-w-2xl', 'max-w-4xl'
  maxHeight?: string; // e.g. 'max-h-[88vh]'
  zIndex?: string; // e.g. 'z-[999]'
  hideCloseButton?: boolean;
  footer?: React.ReactNode;
  headerClassName?: string;
  bodyClassName?: string;
  className?: string;
}

export const ModalOverlay: React.FC<ModalOverlayProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  maxWidth = 'max-w-lg',
  maxHeight = 'max-h-[90vh]',
  zIndex = 'z-[999]',
  hideCloseButton = false,
  footer,
  headerClassName = '',
  bodyClassName = '',
  className = ''
}) => {
  useModalScrollLock(isOpen);
  const modalRef = useRef<HTMLDivElement>(null);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 ${zIndex} w-screen h-screen min-h-[100dvh] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-[#110D0E]/80 backdrop-blur-md transition-all select-none overscroll-none`}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100dvh',
      }}
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className={`relative w-full ${maxWidth} ${maxHeight} bg-[#FAF7F2] rounded-2xl sm:rounded-3xl border border-[#E5DCCB] shadow-2xl flex flex-col overflow-hidden antialiased select-auto pointer-events-auto ${className}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        {(title || !hideCloseButton) && (
          <div
            className={`p-4 sm:p-5 border-b border-[#E5DCCB] flex items-center justify-between bg-white shrink-0 gap-3 ${headerClassName}`}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              {icon && (
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F7ECEE] border border-[#D9B4BC] flex items-center justify-center text-[#7A1224] shrink-0">
                  {icon}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {typeof title === 'string' ? (
                  <h3 className="text-sm sm:text-base font-bold text-[#181312] truncate">
                    {title}
                  </h3>
                ) : (
                  title
                )}
                {subtitle && (
                  <p className="text-[11px] sm:text-xs text-[#6B5F58] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            {!hideCloseButton && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 sm:p-2 rounded-xl text-[#7A6F69] hover:text-[#181312] hover:bg-[#F3EEE5] transition-colors cursor-pointer shrink-0 focus:outline-none focus:ring-2 focus:ring-[#C9A96E]/50"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* Modal Scrollable Body - ONLY the popup content area scrolls */}
        <div
          className={`p-4 sm:p-6 overflow-y-auto overscroll-contain min-h-0 flex-1 bg-[#FAF7F2] ${bodyClassName}`}
        >
          {children}
        </div>

        {/* Modal Footer */}
        {footer && (
          <div className="p-3.5 sm:p-4 border-t border-[#E5DCCB] bg-white shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
