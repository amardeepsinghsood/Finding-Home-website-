// ============================================
// FINDING HOME - POPUP CALLBACK FORM (REDIRECT FIX)
// ============================================

(function () {
    'use strict';

    const SCROLL_TRIGGER_PERCENT = 9999;
    const AUTO_OPEN_DELAY = 900;
    const SESSION_KEY = 'fh_popup_shown_' + window.location.pathname;
    const FORM_ENDPOINT = '/forms/enquiry.php';

    const overlay = document.getElementById('popupOverlay');
    const closeBtn = document.getElementById('popupCloseBtn');
    const form = document.getElementById('popup-enquiry-form');
    const triggerBtn = document.getElementById('popupTriggerBtn');
    const errorMsg = document.getElementById('popup-error-message');
    const successMsg = document.getElementById('popup-success-message');
    const submitBtn = document.getElementById('popup-submit-btn');
    const loadingEl = document.getElementById('popup-loading');

    if (!overlay || !form) return;

    sanitizePopupPhoneInputs();

    let hasShownThisSession = false;

    function storageAvailable() {
        try {
            const testKey = '__fh_test__';
            sessionStorage.setItem(testKey, '1');
            sessionStorage.removeItem(testKey);
            return true;
        } catch (e) {
            return false;
        }
    }

    function markShown() {
        hasShownThisSession = true;
        if (storageAvailable()) {
            sessionStorage.setItem(SESSION_KEY, '1');
        }
    }

    function shouldShowAgain() {
        if (hasShownThisSession) return false;
        if (!storageAvailable()) return true;
        return !sessionStorage.getItem(SESSION_KEY);
    }

    function openPopup(force) {
        if (!force && !shouldShowAgain()) return;
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
        markShown();
    }

    function closePopup() {
        overlay.classList.remove('active');
        document.body.style.overflow = '';
        if (storageAvailable()) {
            sessionStorage.setItem(SESSION_KEY, '1');
        }
    }

    if (closeBtn) closeBtn.addEventListener('click', closePopup);

    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closePopup();
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && overlay.classList.contains('active')) closePopup();
    });
    if (triggerBtn) {
        triggerBtn.addEventListener('click', function (e) {
            e.preventDefault();
            openPopup(true);
        });
    }

    function initScrollTrigger() {
        let triggered = false;
        let ticking = false;

        function evaluateScroll() {
            ticking = false;
            if (triggered || !shouldShowAgain()) return;

            const scrollRange = document.documentElement.scrollHeight - window.innerHeight;
            if (scrollRange <= 0) return;

            const scrollPercent = (window.scrollY / scrollRange) * 100;
            if (scrollPercent >= SCROLL_TRIGGER_PERCENT) {
                triggered = true;
                openPopup();
                window.removeEventListener('scroll', onScroll);
            }
        }

        function onScroll() {
            if (!ticking) {
                window.requestAnimationFrame(evaluateScroll);
                ticking = true;
            }
        }

        window.addEventListener('scroll', onScroll, { passive: true });
        evaluateScroll();
    }

    // initScrollTrigger();

    function scheduleAutoOpen() {
        if (!shouldShowAgain()) return;
        window.setTimeout(function () {
            if (shouldShowAgain()) {
                openPopup();
            }
        }, AUTO_OPEN_DELAY);
    }

    scheduleAutoOpen();

    function validateForm() {
        let valid = true;
        clearErrors();

        const name = form.querySelector('[name="full_name"]');
        if (name && name.value.trim().length < 2) {
            showFieldError(name, 'Please enter your full name');
            valid = false;
        }

        const phone = form.querySelector('[name="phone"]');
        if (phone && !/^[0-9]{10}$/.test(phone.value.trim())) {
            showFieldError(phone, 'Enter a valid 10-digit mobile number');
            valid = false;
        }

        const captcha = form.querySelector('[name="g-recaptcha-response"]');
        if (!captcha || !captcha.value.trim()) {
            showFieldError(phone || form, 'Please complete the reCAPTCHA');
            valid = false;
        }

        return valid;
    }

    function clearErrors() {
        form.querySelectorAll('.error-message').forEach(el => el.remove());
        form.querySelectorAll('.error').forEach(el => el.classList.remove('error'));
        if (errorMsg) errorMsg.style.display = 'none';
        if (successMsg) successMsg.style.display = 'none';
    }

    function showFieldError(field, message) {
        const group = field.closest('.popup-form-group') || field.parentElement;

        if (group) group.classList.add('error');

        const error = document.createElement('div');
        error.className = 'error-message';
        error.textContent = message;

        if (group) group.appendChild(error);
    }

    async function submitForm() {
        if (!validateForm()) return false;

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Sending...';
        }

        if (loadingEl) loadingEl.style.display = 'block';

        const formData = new FormData(form);
        formData.set('form_source', 'popup');
        formData.set('page_name', getCurrentPageSlug());
        formData.set('landing_page', window.location.pathname);

        try {
            const response = await fetch(FORM_ENDPOINT, {
                method: 'POST',
                body: formData
            });

            const result = await safeJson(response);

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Submission failed');
            }

            if (typeof grecaptcha !== 'undefined') {
                try { grecaptcha.reset(); } catch (err) {}
            }

            const fromPage = getCurrentPageSlug();
            window.location.href = `/thank-you.html?source=popup&from=${encodeURIComponent(fromPage)}`;
            return true;
        } catch (err) {
            console.error('Popup form error:', err);

            if (errorMsg) {
                errorMsg.textContent = err.message || 'Something went wrong. Call +91 98990 11033';
                errorMsg.style.display = 'block';
            }

            return false;
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Enquiry';
            }

            if (loadingEl) loadingEl.style.display = 'none';
        }
    }

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        submitForm();
    });

    function safeJson(response) {
        return response.text().then((text) => {
            const trimmed = (text || '').trim();
            if (!trimmed) {
                return response.ok
                    ? { success: true, message: 'Enquiry submitted successfully' }
                    : { success: false, message: 'Invalid server response' };
            }

            try {
                return JSON.parse(trimmed);
            } catch (err) {
                return response.ok
                    ? { success: true, message: 'Enquiry submitted successfully' }
                    : { success: false, message: trimmed || 'Invalid server response' };
            }
        }).catch(() => {
            return response.ok
                ? { success: true, message: 'Enquiry submitted successfully' }
                : { success: false, message: 'Invalid server response' };
        });
    }

    function getCurrentPageSlug() {
        const path = window.location.pathname.replace(/\/+$/, '');
        const last = path.split('/').pop() || 'home';
        return last.replace(/\.html?$/i, '') || 'home';
    }

})();

// ========== PHONE SANITIZER ==========
function sanitizePopupPhoneInputs() {
    const fields = document.querySelectorAll('input[type="tel"]');

    fields.forEach(field => {
        const clean = () => {
            field.value = field.value.replace(/\D/g, '').slice(0, 10);
        };

        field.addEventListener('input', clean);
        field.addEventListener('paste', () => setTimeout(clean, 0));
        clean();
    });
}
