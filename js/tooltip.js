(function () {
  const GAP = 10;
  let tip = null;
  let activeEl = null;
  let hideTimer = null;

  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'site-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.appendChild(tip);
    return tip;
  }

  function prepareEl(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.closest('.sidenav')) return null;
    if (el.hasAttribute('data-tooltip')) return el;
    if (el.hasAttribute('title') && el.getAttribute('title')) {
      el.setAttribute('data-tooltip', el.getAttribute('title'));
      el.removeAttribute('title');
      return el;
    }
    const withTip = el.closest('[data-tooltip], [title]');
    if (!withTip || withTip.closest('.sidenav')) return null;
    if (withTip.hasAttribute('title') && withTip.getAttribute('title')) {
      withTip.setAttribute('data-tooltip', withTip.getAttribute('title'));
      withTip.removeAttribute('title');
    }
    return withTip.hasAttribute('data-tooltip') ? withTip : null;
  }

  function placeTip(el) {
    const node = ensureTip();
    const text = el.getAttribute('data-tooltip');
    if (!text) return;
    node.textContent = text;
    node.hidden = false;
    node.classList.add('is-visible');

    const rect = el.getBoundingClientRect();
    const tipRect = node.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    let top = rect.top - tipRect.height - GAP;

    if (top < 8) {
      top = rect.bottom + GAP;
      node.classList.add('is-below');
    } else {
      node.classList.remove('is-below');
    }

    left = Math.max(8, Math.min(left, window.innerWidth - tipRect.width - 8));
    node.style.left = Math.round(left) + 'px';
    node.style.top = Math.round(top) + 'px';
  }

  function show(el) {
    clearTimeout(hideTimer);
    activeEl = el;
    placeTip(el);
  }

  function hide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (!tip) return;
      tip.classList.remove('is-visible');
      tip.hidden = true;
      activeEl = null;
    }, 80);
  }

  function convertAll() {
    document.querySelectorAll('[title]').forEach(function (el) {
      if (el.closest('.sidenav')) {
        el.removeAttribute('title');
        return;
      }
      const t = el.getAttribute('title');
      if (!t) return;
      el.setAttribute('data-tooltip', t);
      el.removeAttribute('title');
    });
  }

  document.addEventListener(
    'mouseover',
    function (e) {
      const el = prepareEl(e.target);
      if (!el) return;
      show(el);
    },
    true
  );

  document.addEventListener(
    'mouseout',
    function (e) {
      if (!activeEl) return;
      const related = e.relatedTarget;
      if (related && activeEl.contains(related)) return;
      if (e.target === activeEl || activeEl.contains(e.target)) hide();
    },
    true
  );

  document.addEventListener('focusin', function (e) {
    const el = prepareEl(e.target);
    if (el) show(el);
  });

  document.addEventListener('focusout', function () {
    hide();
  });

  document.addEventListener('scroll', function () {
    if (activeEl) placeTip(activeEl);
  }, true);

  window.addEventListener('resize', function () {
    if (activeEl) placeTip(activeEl);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', convertAll);
  } else {
    convertAll();
  }
})();
