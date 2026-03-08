// ============================================
// FINDING HOME - LANDING PAGE JAVASCRIPT
// Form handler, UTM capture, FAQ, Gallery, Analytics
// ============================================

document.addEventListener('DOMContentLoaded', function () {

    // ========== UTM CAPTURE ==========
    function captureUTM() {
        const params = new URLSearchParams(window.location.search);
        const fields = {
            'utm_source': params.get('utm_source') || '',
            'utm_medium': params.get('utm_medium') || '',
            'utm_campaign': params.get('utm_campaign') || '',
            'landing_page': window.location.pathname,
            'referrer': document.referrer || ''
        };
        Object.entries(fields).forEach(([name, value]) => {
            const input = document.querySelector(`input[name="${name}"]`);
            if (input) input.value = value;
        });
    }
    captureUTM();

    // ========== ENQUIRY FORM ==========
    const enquiryForm = document.getElementById('enquiryForm');

    if (enquiryForm) {
        const formInputs = enquiryForm.querySelectorAll('.form-input, .form-select, .form-textarea');

        // Real-time validation
        formInputs.forEach(input => {
            input.addEventListener('blur', () => validateField(input));
            input.addEventListener('input', () => {
                const fg = input.closest('.form-group');
                if (fg && fg.classList.contains('error')) fg.classList.remove('error');
            });
        });

        // Submit handler
        enquiryForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            // Validate consent
            const consent = document.getElementById('consent');
            if (consent && !consent.checked) {
                consent.closest('.consent-group').classList.add('error');
                return;
            }

            // Validate all fields
            let isValid = true;
            formInputs.forEach(input => {
                if (!validateField(input)) isValid = false;
            });
            if (!isValid) return;

            const submitBtn = enquiryForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Sending...';

            try {
                const formData = new FormData(enquiryForm);
                const projectSlug = formData.get('project_slug') || 'general';

                // POST to central handler
                const response = await fetch('/forms/enquiry.php', {
                    method: 'POST',
                    body: formData
                });

                // Push GA4 event
                if (typeof gtag === 'function') {
                    gtag('event', 'enquiry_submit', {
                        project: formData.get('project'),
                        utm_source: formData.get('utm_source'),
                        utm_medium: formData.get('utm_medium'),
                        utm_campaign: formData.get('utm_campaign')
                    });
                }

                // Redirect to thank-you
                window.location.href = `/thank-you.html?project=${encodeURIComponent(projectSlug)}`;

            } catch (error) {
                console.error('Form submission error:', error);
                // Fallback: still redirect (form data logged client-side)
                const projectSlug = enquiryForm.querySelector('input[name="project_slug"]')?.value || 'general';
                window.location.href = `/thank-you.html?project=${encodeURIComponent(projectSlug)}`;
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        });
    }

    // ========== FIELD VALIDATION ==========
    function validateField(input) {
        const fg = input.closest('.form-group');
        if (!fg) return true;
        const value = input.value.trim();

        if (input.hasAttribute('required') && !value) {
            fg.classList.add('error');
            return false;
        }
        if (input.type === 'email' && value) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                fg.classList.add('error');
                return false;
            }
        }
        if (input.type === 'tel' && value) {
            if (!/^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,5}[)]?[-\s\.]?[0-9]{4,6}$/.test(value.replace(/\s/g, ''))) {
                fg.classList.add('error');
                return false;
            }
        }
        fg.classList.remove('error');
        return true;
    }

    // ========== FAQ ACCORDION ==========
    document.querySelectorAll('.faq-question').forEach(btn => {
        btn.addEventListener('click', () => {
            const item = btn.closest('.faq-item');
            const answer = item.querySelector('.faq-answer');
            const isActive = item.classList.contains('active');

            // Close all
            document.querySelectorAll('.faq-item').forEach(fi => {
                fi.classList.remove('active');
                fi.querySelector('.faq-answer').style.maxHeight = '0';
            });

            // Toggle current
            if (!isActive) {
                item.classList.add('active');
                answer.style.maxHeight = answer.scrollHeight + 'px';
            }
        });
    });

    // ========== GALLERY LIGHTBOX ==========
    const lightbox = document.getElementById('galleryLightbox');
    const lightboxImg = lightbox?.querySelector('img');
    const galleryItems = document.querySelectorAll('.gallery-item');
    let currentGalleryIndex = 0;

    function openLightbox(index) {
        if (!lightbox || !lightboxImg) return;
        currentGalleryIndex = index;
        const img = galleryItems[index]?.querySelector('img');
        if (img) {
            lightboxImg.src = img.src;
            lightboxImg.alt = img.alt;
            lightbox.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }

    function closeLightbox() {
        if (!lightbox) return;
        lightbox.classList.remove('active');
        document.body.style.overflow = '';
    }

    galleryItems.forEach((item, i) => {
        item.addEventListener('click', () => openLightbox(i));
    });

    lightbox?.querySelector('.lightbox-close')?.addEventListener('click', closeLightbox);
    lightbox?.querySelector('.lightbox-prev')?.addEventListener('click', () => {
        openLightbox((currentGalleryIndex - 1 + galleryItems.length) % galleryItems.length);
    });
    lightbox?.querySelector('.lightbox-next')?.addEventListener('click', () => {
        openLightbox((currentGalleryIndex + 1) % galleryItems.length);
    });

    // Close on backdrop click
    lightbox?.addEventListener('click', (e) => {
        if (e.target === lightbox) closeLightbox();
    });

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
        if (!lightbox?.classList.contains('active')) return;
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') openLightbox((currentGalleryIndex - 1 + galleryItems.length) % galleryItems.length);
        if (e.key === 'ArrowRight') openLightbox((currentGalleryIndex + 1) % galleryItems.length);
    });

    // ========== LAZY LOAD IMAGES ==========
    if ('IntersectionObserver' in window) {
        const lazyImages = document.querySelectorAll('img[data-src]');
        const imageObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const img = entry.target;
                    img.src = img.dataset.src;
                    img.removeAttribute('data-src');
                    imageObserver.unobserve(img);
                }
            });
        }, { rootMargin: '200px' });
        lazyImages.forEach(img => imageObserver.observe(img));
    }

    // ========== SCROLL REVEAL ==========
    const reveals = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
        const revealObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                    revealObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        reveals.forEach(el => revealObserver.observe(el));
    } else {
        reveals.forEach(el => el.classList.add('active'));
    }
});
