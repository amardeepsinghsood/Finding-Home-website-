// ============================================
// FINDING HOME - FORMS JAVASCRIPT (REDIRECT FIX)
// ============================================

document.addEventListener('DOMContentLoaded', function () {
    sanitizePhoneInputs();

    const viewingForm = document.getElementById('viewingForm');

    if (viewingForm) {
        const formInputs = viewingForm.querySelectorAll('.form-input, .form-select, .form-textarea');

        formInputs.forEach(input => {
            input.addEventListener('blur', () => validateField(input));
            input.addEventListener('input', () => {
                const formGroup = input.closest('.form-group');
                if (formGroup && formGroup.classList.contains('error')) {
                    formGroup.classList.remove('error');
                }
            });
        });

        viewingForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            let isValid = true;
            formInputs.forEach(input => {
                if (!validateField(input)) isValid = false;
            });
            if (!isValid) return;

            const captchaResponse = document.querySelector('[name="g-recaptcha-response"]');
            if (!captchaResponse || !captchaResponse.value.trim()) {
                alert('Please complete the reCAPTCHA verification first.');
                return;
            }

            const submitBtn = viewingForm.querySelector('button[type="submit"]');
            const originalText = submitBtn ? submitBtn.textContent : '';

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Sending...';
            }

            try {
                const result = await submitViewingForm(viewingForm);

                if (typeof grecaptcha !== 'undefined') {
                    try { grecaptcha.reset(); } catch (err) {}
                }

                const projectSlug = getRedirectSlug(viewingForm);
                const fromPage = getCurrentPageSlug();

                window.location.href = `/thank-you.html?project=${encodeURIComponent(projectSlug)}&from=${encodeURIComponent(fromPage)}`;
            } catch (error) {
                console.error(error);
                alert(error.message || 'Something went wrong. Please call +91 98990 11033');
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = originalText;
                }
            }
        });
    }

    function validateField(input) {
        const formGroup = input.closest('.form-group');
        if (!formGroup) return true;

        const value = input.value.trim();

        if (input.hasAttribute('required') && !value) {
            formGroup.classList.add('error');
            return false;
        }

        if (input.type === 'email' && value) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(value)) {
                formGroup.classList.add('error');
                return false;
            }
        }

        if (input.type === 'tel' && value) {
            const digits = value.replace(/\D/g, '');
            if (digits.length !== 10) {
                formGroup.classList.add('error');
                return false;
            }
        }

        formGroup.classList.remove('error');
        return true;
    }
});

// ========== FORM SUBMISSION FUNCTION ==========
async function submitViewingForm(form) {
    const formData = new FormData(form);
    formData.set('form_source', 'normal');
    formData.set('page_name', getCurrentPageSlug());
    formData.set('landing_page', window.location.pathname);

    const response = await fetch('/forms/enquiry.php', {
        method: 'POST',
        body: formData
    });

    const result = await safeJson(response);

    if (!response.ok || !result.success) {
        throw new Error(result.message || 'Submission failed');
    }

    return result;
}

// ========== PHONE INPUT SANITIZER ==========
function sanitizePhoneInputs() {
    const phoneFields = document.querySelectorAll('input[type="tel"]');

    phoneFields.forEach((field) => {
        const clean = () => {
            field.value = field.value.replace(/\D/g, '').slice(0, 10);
        };

        field.addEventListener('input', clean);
        field.addEventListener('paste', () => setTimeout(clean, 0));
        clean();
    });
}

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

function getRedirectSlug(form) {
    const projectField = form.querySelector('[name="project_slug"]') || form.querySelector('[name="project"]');
    const value = (projectField && projectField.value.trim()) ? projectField.value.trim() : '';
    return value || getCurrentPageSlug();
}

// ========== OPTIONAL HELPERS ==========
function submitBrochureRequest(projectName) {
    alert(`Thank you for your interest in ${projectName}! Our team will contact you shortly at +91 98990 11033.`);
}

function quickScheduleViewing(projectName) {
    const form = document.getElementById('viewingForm');
    if (!form) return;

    const projectField = form.querySelector('[name="project"]');
    if (projectField) {
        projectField.value = projectName;
    }

    form.scrollIntoView({ behavior: 'smooth' });
}
