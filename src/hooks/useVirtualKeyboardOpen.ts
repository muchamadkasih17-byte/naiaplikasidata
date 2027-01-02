import { useEffect, useState } from 'react';

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'date',
  'datetime-local',
  'file',
  'hidden',
  'image',
  'month',
  'radio',
  'range',
  'reset',
  'submit',
  'time',
  'week',
]);

function isTextEditableElement(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') {
    return !(el as HTMLTextAreaElement).disabled && !(el as HTMLTextAreaElement).readOnly;
  }
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    if (input.disabled || input.readOnly) return false;
    const type = (input.type || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

/**
 * Mendeteksi apakah keyboard virtual HP sedang terbuka agar menu bawah HP,
 * tombol mengambang, dan elemen pilihan tidak muncul menumpuk di atas keyboard.
 * Juga menutup keyboard saat pengguna berpindah langsung dari input teks ke <select>.
 */
export function useVirtualKeyboardOpen(): boolean {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let baselineHeight = window.visualViewport?.height ?? window.innerHeight;
    let blurTimer: number | null = null;

    const clearBlurTimer = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    const setKeyboardAttr = (open: boolean) => {
      setIsOpen(open);
      if (open) {
        document.documentElement.setAttribute('data-keyboard-open', 'true');
      } else {
        document.documentElement.removeAttribute('data-keyboard-open');
      }
    };

    const evaluateViewport = () => {
      const isMobile = window.innerWidth < 768;
      if (!isMobile) {
        setKeyboardAttr(false);
        return;
      }
      const currentHeight = window.visualViewport?.height ?? window.innerHeight;
      if (currentHeight > baselineHeight) {
        baselineHeight = currentHeight;
      }
      const heightDiff = Math.max(window.innerHeight - currentHeight, baselineHeight - currentHeight);
      const viewportShrunk = heightDiff > 140;
      const textFocused = isTextEditableElement(document.activeElement);
      setKeyboardAttr(viewportShrunk || textFocused);
    };

    const handleFocusIn = (e: FocusEvent) => {
      const isMobile = window.innerWidth < 768;
      if (!isMobile) return;
      clearBlurTimer();

      if (e.target instanceof HTMLElement && e.target.tagName === 'SELECT') {
        setKeyboardAttr(false);
        return;
      }

      if (isTextEditableElement(e.target)) {
        setKeyboardAttr(true);
      }
    };

    const handleFocusOut = () => {
      clearBlurTimer();
      blurTimer = window.setTimeout(() => {
        evaluateViewport();
      }, 120);
    };

    // Jika pengguna langsung mengetuk <select> saat keyboard masih terbuka,
    // blur input teks sebelumnya supaya picker pilihan tidak menempel di atas keyboard.
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (target instanceof HTMLElement && target.tagName === 'SELECT') {
        const active = document.activeElement;
        if (active && active !== target && isTextEditableElement(active)) {
          active.blur();
          setKeyboardAttr(false);
        }
      }
    };

    const handleOrientationChange = () => {
      window.setTimeout(() => {
        baselineHeight = window.visualViewport?.height ?? window.innerHeight;
        evaluateViewport();
      }, 250);
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('resize', evaluateViewport);
    window.addEventListener('orientationchange', handleOrientationChange);
    window.visualViewport?.addEventListener('resize', evaluateViewport);

    return () => {
      clearBlurTimer();
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('resize', evaluateViewport);
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.visualViewport?.removeEventListener('resize', evaluateViewport);
      document.documentElement.removeAttribute('data-keyboard-open');
    };
  }, []);

  return isOpen;
}
