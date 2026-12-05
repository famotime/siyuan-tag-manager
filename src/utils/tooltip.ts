import type { Directive } from 'vue';

let tooltipEl: HTMLDivElement | null = null;
let showTimer: any = null;
let hideTimer: any = null;
let currentTarget: HTMLElement | null = null;

function ensureTooltipElement(): HTMLDivElement {
  if (!tooltipEl) {
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'tm-tooltip-bubble';
    tooltipEl.setAttribute('role', 'tooltip');
    tooltipEl.style.position = 'fixed';
    tooltipEl.style.zIndex = '999999';
    tooltipEl.style.pointerEvents = 'none';
    tooltipEl.style.opacity = '0';
    tooltipEl.style.transform = 'scale(0.96)';
    tooltipEl.style.transition = 'opacity 0.12s cubic-bezier(0.16, 1, 0.3, 1), transform 0.12s cubic-bezier(0.16, 1, 0.3, 1)';
    tooltipEl.style.padding = '5px 9px';
    tooltipEl.style.fontSize = '11.5px';
    tooltipEl.style.lineHeight = '1.45';
    tooltipEl.style.borderRadius = '4px';
    tooltipEl.style.width = 'max-content';
    tooltipEl.style.maxWidth = 'min(280px, calc(100vw - 16px))';
    tooltipEl.style.whiteSpace = 'normal';
    tooltipEl.style.wordBreak = 'break-word';
    tooltipEl.style.boxShadow = '0 4px 14px rgba(0, 0, 0, 0.25)';
    tooltipEl.style.border = '1px solid rgba(255, 255, 255, 0.15)';
    tooltipEl.style.backgroundColor = 'rgba(24, 27, 34, 0.92)';
    tooltipEl.style.color = '#ffffff';
    tooltipEl.style.backdropFilter = 'blur(6px)';
    tooltipEl.style.fontWeight = '500';
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

function showTooltip(el: HTMLElement, text: string) {
  if (!text) return;
  const bubble = ensureTooltipElement();
  bubble.textContent = text;

  const rect = el.getBoundingClientRect();
  const bubbleRect = bubble.getBoundingClientRect();

  // 计算理想位置：元素上方居中
  let top = rect.top - bubbleRect.height - 6;
  let left = rect.left + (rect.width - bubbleRect.width) / 2;

  // 边界保护：若上方空间不足，则翻转至下方
  if (top < 10) {
    top = rect.bottom + 6;
  }
  // 左侧防溢出
  if (left < 8) {
    left = 8;
  }
  // 右侧防溢出
  const viewportWidth = window.innerWidth;
  if (left + bubbleRect.width > viewportWidth - 8) {
    left = viewportWidth - bubbleRect.width - 8;
  }

  bubble.style.top = `${top}px`;
  bubble.style.left = `${left}px`;
  bubble.style.opacity = '1';
  bubble.style.transform = 'scale(1)';
}

function hideTooltip() {
  if (tooltipEl) {
    tooltipEl.style.opacity = '0';
    tooltipEl.style.transform = 'scale(0.96)';
  }
  currentTarget = null;
}

export const vTooltip: Directive<HTMLElement, string | undefined> = { mounted(el, binding) {
  el.setAttribute('data-tm-tooltip', binding.value || '');

  const onMouseEnter = () => {
    const text = el.getAttribute('data-tm-tooltip');
    if (!text) return;
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    currentTarget = el;
    // 150ms 延迟淡入，即时但避免鼠标快速掠过时误触发
    showTimer = setTimeout(() => {
      if (currentTarget === el) {
        showTooltip(el, text);
      }
    }, 150);
  };

  const onMouseLeave = () => {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    if (currentTarget === el) {
      // 80ms 快速消失
      hideTimer = setTimeout(() => {
        hideTooltip();
      }, 80);
    }
  };

  const onFocusIn = () => {
    const text = el.getAttribute('data-tm-tooltip');
    if (!text) return;
    let isKeyboardFocus = false;
    try {
      isKeyboardFocus = el.matches(':focus-visible');
    } catch {
      isKeyboardFocus = false;
    }
    if (!isKeyboardFocus) return;
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    currentTarget = el;
    showTooltip(el, text);
  };

  const onFocusOut = () => {
    clearTimeout(showTimer);
    if (currentTarget === el) {
      hideTooltip();
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && currentTarget === el) {
      clearTimeout(showTimer);
      hideTooltip();
    }
  };

  (el as any)._tmTooltipEnter = onMouseEnter;
  (el as any)._tmTooltipLeave = onMouseLeave;
  (el as any)._tmTooltipFocusIn = onFocusIn;
  (el as any)._tmTooltipFocusOut = onFocusOut;
  (el as any)._tmTooltipKeyDown = onKeyDown;

  el.addEventListener('mouseenter', onMouseEnter);
  el.addEventListener('mouseleave', onMouseLeave);
  el.addEventListener('focusin', onFocusIn);
  el.addEventListener('focusout', onFocusOut);
  el.addEventListener('keydown', onKeyDown);
}, updated(el, binding) {
  el.setAttribute('data-tm-tooltip', binding.value || '');
  if (currentTarget === el && tooltipEl && tooltipEl.style.opacity === '1') {
    tooltipEl.textContent = binding.value || '';
  }
}, unmounted(el) {
  if ((el as any)._tmTooltipEnter) {
    el.removeEventListener('mouseenter', (el as any)._tmTooltipEnter);
  }
  if ((el as any)._tmTooltipLeave) {
    el.removeEventListener('mouseleave', (el as any)._tmTooltipLeave);
  }
  if ((el as any)._tmTooltipFocusIn) {
    el.removeEventListener('focusin', (el as any)._tmTooltipFocusIn);
  }
  if ((el as any)._tmTooltipFocusOut) {
    el.removeEventListener('focusout', (el as any)._tmTooltipFocusOut);
  }
  if ((el as any)._tmTooltipKeyDown) {
    el.removeEventListener('keydown', (el as any)._tmTooltipKeyDown);
  }
  if (currentTarget === el) {
    hideTooltip();
  }
} };

/**
 * 插件卸载时回收全局 tooltip 资源：清理挂起定时器并移除 body 上的气泡节点
 */
export function destroyTooltip(): void {
  if (showTimer) {
    clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
  currentTarget = null;
  if (tooltipEl) {
    tooltipEl.remove();
    tooltipEl = null;
  }
}
