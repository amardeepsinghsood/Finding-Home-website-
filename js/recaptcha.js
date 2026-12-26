(function () {
  'use strict';

  var config = window.FINDING_HOME_CONFIG || {};
  var siteKey = config.siteKey || '6Lf9lK4sAAAAAMyeuAwV5uCLS8wiBgz9KFIm37o5';
  var scriptLoaded = false;
  var renderRetryMs = 120;
  var maxRenderAttempts = 200;

  function loadGoogleRecaptcha() {
    if (scriptLoaded || document.querySelector('script[data-fh-recaptcha-loader="1"]')) {
      return;
    }

    if (document.querySelector('script[src*="google.com/recaptcha/api.js"]')) {
      scriptLoaded = true;
      return;
    }

    var script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js';
    script.async = true;
    script.defer = true;
    script.setAttribute('data-fh-recaptcha-loader', '1');
    script.onload = function () {
      scriptLoaded = true;
      tryRenderAll();
    };
    script.onerror = function () {
      console.warn('reCAPTCHA script could not be loaded.');
    };
    document.head.appendChild(script);
  }

  function getPlaceholders() {
    return Array.prototype.slice.call(
      document.querySelectorAll('.fh-recaptcha, .g-recaptcha')
    );
  }

  function tryRenderAll(attempt) {
    attempt = attempt || 0;

    if (!window.grecaptcha || typeof window.grecaptcha.render !== 'function') {
      if (attempt < maxRenderAttempts) {
        window.setTimeout(function () {
          tryRenderAll(attempt + 1);
        }, renderRetryMs);
      }
      return;
    }

    var placeholders = getPlaceholders();
    placeholders.forEach(function (el) {
      if (!el || (el.dataset && el.dataset.rendered === '1')) return;

      try {
        var widgetId = window.grecaptcha.render(el, {
          sitekey: siteKey,
          theme: 'light'
        });

        if (el.dataset) {
          el.dataset.rendered = '1';
          el.dataset.widgetId = String(widgetId);
        }
      } catch (err) {
        if (window.console && console.warn) {
          console.warn('reCAPTCHA render skipped:', err && err.message ? err.message : err);
        }
      }
    });
  }

  function getTokenFromForm(form) {
    if (!form) return '';

    var hiddenField = form.querySelector('textarea[name="g-recaptcha-response"], input[name="g-recaptcha-response"]');
    if (hiddenField && typeof hiddenField.value === 'string' && hiddenField.value.trim()) {
      return hiddenField.value.trim();
    }

    if (window.grecaptcha && typeof window.grecaptcha.getResponse === 'function') {
      var host = form.querySelector('.fh-recaptcha[data-widget-id], .g-recaptcha[data-widget-id]');
      if (host && host.dataset && host.dataset.widgetId) {
        try {
          return window.grecaptcha.getResponse(Number(host.dataset.widgetId)) || '';
        } catch (err) {
          return '';
        }
      }

      try {
        return window.grecaptcha.getResponse() || '';
      } catch (err2) {
        return '';
      }
    }

    return '';
  }

  function resetForForm(form) {
    if (!window.grecaptcha || typeof window.grecaptcha.reset !== 'function') {
      return;
    }

    var host = form && form.querySelector('.fh-recaptcha[data-widget-id], .g-recaptcha[data-widget-id]');
    if (host && host.dataset && host.dataset.widgetId) {
      try {
        window.grecaptcha.reset(Number(host.dataset.widgetId));
      } catch (err) {}
      return;
    }

    try {
      window.grecaptcha.reset();
    } catch (err2) {}
  }

  window.FHRecaptcha = {
    load: loadGoogleRecaptcha,
    renderAll: tryRenderAll,
    getResponseForForm: getTokenFromForm,
    resetForForm: resetForForm
  };

  function init() {
    loadGoogleRecaptcha();
    tryRenderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
