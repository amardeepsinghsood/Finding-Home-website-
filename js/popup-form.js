// ============================================
// FINDING HOME - POPUP CALLBACK FORM
// Scroll-trigger, validation, submission
// ============================================

(function () {
    'use strict';

    // ========== CONFIG ==========
    const SCROLL_TRIGGER_PERCENT = 30;        // Show after 30% scroll
    const SESSION_KEY = 'fh_popup_shown';
    const FORM_ENDPOINT = '/forms/enquiry.php';

    // ========== DOM REFS ==========
    const overlay = document.getElementById('popupOverlay');
    const closeBtn = document.getElementById('popupCloseBtn');
    const form = document.getElementById('popup-enquiry-form');
    const triggerBtn = document.getElementById('popupTriggerBtn');
    const errorMsg = document.getElementById('popup-error-message');
    const successMsg = document.getElementById('popup-success-message');
    const submitBtn = document.getElementById('popup-submit-btn');
    const loadingEl = document.getElementById('popup-loading');

    if (!overlay || !form) return;

    // ========== OPEN / CLOSE ==========
    function openPopup() {
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closePopup() {
        overlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    // Close button
    if (closeBtn) closeBtn.addEventListener('click', closePopup);

    // Backdrop click
    overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closePopup();
    });

    // Escape key
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && overlay.classList.contains('active')) closePopup();
    });

    // Floating trigger button
    if (triggerBtn) {
        triggerBtn.addEventListener('click', function () {
            openPopup();
        });
    }

    // ========== SCROLL TRIGGER ==========
    function initScrollTrigger() {
        if (sessionStorage.getItem(SESSION_KEY)) return;

        let triggered = false;
        window.addEventListener('scroll', function onScroll() {
            if (triggered) return;
            const scrollPercent = (window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100;
            if (scrollPercent >= SCROLL_TRIGGER_PERCENT) {
                triggered = true;
                sessionStorage.setItem(SESSION_KEY, '1');
                openPopup();
                window.removeEventListener('scroll', onScroll);
            }
        }, { passive: true });
    }
    initScrollTrigger();

    // ========== VALIDATION ==========
    function validateForm() {
        let valid = true;
        clearErrors();

        // Full name
        const name = form.querySelector('[name="full_name"]');
        if (name && name.value.trim().length < 2) {
            showFieldError(name, 'Please enter your full name');
            valid = false;
        }

        // Phone
        const phone = form.querySelector('[name="phone"]');
        if (phone) {
            const phoneVal = phone.value.trim();
            if (!/^[6-9][0-9]{9}$/.test(phoneVal)) {
                showFieldError(phone, 'Enter a valid 10-digit mobile number');
                valid = false;
            }
        }

        // Property type
        const propType = form.querySelector('[name="property_type"]');
        if (propType && !propType.value) {
            showFieldError(propType, 'Please select a property type');
            valid = false;
        }

        // Budget
        const budget = form.querySelector('[name="budget"]');
        if (budget && !budget.value) {
            showFieldError(budget, 'Please select a budget range');
            valid = false;
        }

        // Call time
        const callTime = form.querySelector('[name="call_time"]');
        if (callTime && !callTime.value) {
            showFieldError(callTime, 'Please select a preferred call time');
            valid = false;
        }

        // Honeypot
        const honeypot = form.querySelector('[name="website"]');
        if (honeypot && honeypot.value) {
            valid = false; // Bot detected
        }

        return valid;
    }

    function showFieldError(field, msg) {
        const group = field.closest('.popup-form-group');
        if (!group) return;
        group.classList.add('has-error');
        const errorEl = group.querySelector('.field-error');
        if (errorEl) errorEl.textContent = msg;
    }

    function clearErrors() {
        form.querySelectorAll('.popup-form-group.has-error').forEach(function (g) {
            g.classList.remove('has-error');
        });
        if (errorMsg) { errorMsg.classList.remove('show'); errorMsg.textContent = ''; }
        if (successMsg) { successMsg.classList.remove('show'); successMsg.textContent = ''; }
    }

    // Clear error on input
    form.addEventListener('input', function (e) {
        var group = e.target.closest('.popup-form-group');
        if (group) group.classList.remove('has-error');
    });

    // ========== SUBMIT ==========
    form.addEventListener('submit', async function (e) {
        e.preventDefault();

        if (!validateForm()) return;

        // UI: loading state
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending...'; }
        if (loadingEl) loadingEl.classList.add('show');

        try {
            const formData = new FormData(form);
            formData.set('landing_page', window.location.pathname);
            formData.set('referrer', document.referrer || '');

            // Capture UTM params
            const params = new URLSearchParams(window.location.search);
            ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) {
                if (params.get(k)) formData.set(k, params.get(k));
            });

            const response = await fetch(FORM_ENDPOINT, {
                method: 'POST',
                body: formData
            });

            // GA4 event
            if (typeof gtag === 'function') {
                gtag('event', 'popup_enquiry_submit', {
                    property_type: formData.get('property_type'),
                    budget: formData.get('budget'),
                    page: window.location.pathname
                });
            }

            // Redirect to thank-you
            window.location.href = '/thank-you.html?source=popup';

        } catch (err) {
            console.error('Popup form error:', err);
            if (errorMsg) {
                errorMsg.textContent = 'Something went wrong. Please call +91 98990 11033.';
                errorMsg.classList.add('show');
            }
        } finally {
            if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Submit Enquiry'; }
            if (loadingEl) loadingEl.classList.remove('show');
        }
    });

})();
