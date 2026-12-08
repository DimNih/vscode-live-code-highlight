(function () {
  'use strict';
  if (window.__vscodeLiveHighlightBridgeActive) return;
  window.__vscodeLiveHighlightBridgeActive = true;

  var lastSentAt = 0;

  function extractFrameworkMeta(el) {
    var result = { file: null, line: null, componentNames: [], handlerNames: [] };

    var locEl = el.closest ? el.closest('[data-source-loc]') : null;
    if (locEl) {
      var raw = locEl.getAttribute('data-source-loc') || '';
      var parts = raw.split(':');
      if (parts.length >= 2) {
        result.file = parts[0];
        result.line = parseInt(parts[1], 10) || 1;
      }
    }

    var keys = Object.keys(el);
    var fiberKey = null;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('__reactFiber$') === 0 || keys[i].indexOf('__reactInternalInstance$') === 0) {
        fiberKey = keys[i];
        break;
      }
    }
    if (fiberKey) {
      var fiber = el[fiberKey];
      var steps = 0;
      while (fiber && steps < 30) {
        if (!result.file && fiber._debugSource && fiber._debugSource.fileName) {
          result.file = fiber._debugSource.fileName;
          result.line = fiber._debugSource.lineNumber || 1;
        }
        if (fiber.memoizedProps) {
          var props = fiber.memoizedProps;
          ['onClick', 'onSubmit', 'onChange', 'onMouseDown'].forEach(function (prop) {
            var fn = props[prop];
            if (typeof fn === 'function' && fn.name && result.handlerNames.indexOf(fn.name) === -1) {
              result.handlerNames.push(fn.name);
            }
          });
        }
        if (typeof fiber.type === 'function' || (fiber.type && typeof fiber.type === 'object')) {
          var cname = fiber.type.displayName || fiber.type.name || (fiber.type.render && fiber.type.render.name);
          if (cname && cname.length > 2 && cname !== 'Router' && cname !== 'Routes' && cname !== 'Route' && cname !== 'RenderedRoute' && cname !== 'Outlet' && result.componentNames.indexOf(cname) === -1) {
            result.componentNames.push(cname);
          }
        }
        fiber = fiber.return;
        steps++;
      }
    }

    if (el.__vueParentComponent) {
      var vc = el.__vueParentComponent;
      if (!result.file && vc.type && vc.type.__file) {
        result.file = vc.type.__file;
        result.line = 1;
      }
      if (vc.type && vc.type.__name && result.componentNames.indexOf(vc.type.__name) === -1) {
        result.componentNames.push(vc.type.__name);
      }
    }

    return result;
  }

  document.addEventListener('click', function (e) {
    var el = e.target;
    if (!el) return;

    var now = Date.now();
    if (now - lastSentAt < 220) return;
    lastSentAt = now;

    var target = (el.closest && el.closest('button,a,input,select,textarea,label,form,section,article,header,footer,nav,h1,h2,h3,h4,li,tr,td,div')) || el;
    var meta = extractFrameworkMeta(target);

    var form = target.closest ? target.closest('form') : null;
    var actionAttr = target.getAttribute ? (target.getAttribute('action') || '') : '';
    if (!actionAttr && form && form.getAttribute) {
      actionAttr = form.getAttribute('action') || '';
    }
    if (form) {
      var formMeta = extractFrameworkMeta(form);
      formMeta.handlerNames.forEach(function (h) {
        if (meta.handlerNames.indexOf(h) === -1) meta.handlerNames.push(h);
      });
    }

    var textContent = (target.innerText || target.textContent || '').replace(/\s+/g, ' ').trim();
    if (textContent.length > 100 && el !== target) {
      var directText = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (directText.length >= 2) textContent = directText;
    }

    var payload = {
      file: meta.file,
      line: meta.line,
      componentNames: meta.componentNames,
      handlerNames: meta.handlerNames,
      tag: (target.tagName || '').toLowerCase(),
      id: target.id || '',
      name: target.getAttribute ? (target.getAttribute('name') || '') : '',
      testId: target.getAttribute ? (target.getAttribute('data-testid') || target.getAttribute('data-cy') || '') : '',
      forAttr: target.getAttribute ? (target.getAttribute('for') || '') : '',
      title: target.getAttribute ? (target.getAttribute('title') || '') : '',
      value: typeof target.value === 'string' && target.type !== 'password' ? target.value.slice(0, 60) : '',
      placeholder: target.getAttribute ? (target.getAttribute('placeholder') || '') : '',
      ariaLabel: target.getAttribute ? (target.getAttribute('aria-label') || '') : '',
      href: target.getAttribute ? (target.getAttribute('href') || '') : '',
      action: actionAttr,
      classes: typeof target.className === 'string' ? target.className.split(/\s+/).filter(Boolean) : [],
      text: textContent.slice(0, 120),
      pagePath: location.pathname + location.search
    };

    window.dispatchEvent(new CustomEvent('__vscode_live_highlight_click', { detail: payload }));
  }, true);
})();
