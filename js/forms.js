 .// ============================================
// FINDING HOME - FORMS JAVASCRIPT
// Form Validation, Submission, Success Modal
// ============================================

document.addEventListener('DOMContentLoaded', function () {

    // ========== FORM VALIDATION ==========
    const viewingForm = document.getElementById('viewingForm');

    if (viewingForm) {
        // Real-time validation
        const formInputs = viewingForm.querySelectorAll('.form-input, .form-select, .form-textarea');

        formInputs.forEach(input => {
            input.addEventListener('blur', () => {
                validateField(input);
            });

            input.addEventListener('input', () => {
                // Remove error on input
                const formGroup = input.closest('.form-group');
                if (formGroup.classList.contains('error')) {
                    formGroup.classList.remove('error');
                }
            });
        });

        // Form submission
        viewingForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            // Validate all fields
            let isValid = true;
            formInputs.forEach(input => {
                if (!validateField(input)) {
                    isValid = false;
                }
            });

            if (!isValid) {
                return;
            }

            // Get form data
            const formData = {
                name: document.getElementById('name').value,
                phone: document.getElementById('phone').value,
                email: document.getElementById('email').value,
                project: document.getElementById('project').value,
                message: document.getElementById('message').value,
                timestamp: new Date().toISOString(),
                source: 'Finding Home Website',
                page: 'Homepage'
            };

            // Submit button
            const submitBtn = viewingForm.querySelector('button[type="submit"]');
            const originalBtnText = submitBtn.textContent;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Sending...';

            try {
                // Simulate form submission (replace with your backend endpoint)
                await submitFormData(formData);

                // Show success modal
                window.openSuccessModal();

                // Reset form
                viewingForm.reset();

                // Optional: Send to email or CRM
                console.log('Form submitted:', formData);

            } catch (error) {
                console.error('Error submitting form:', error);
                alert('Sorry, there was an error submitting your request. Please call us at +91 98990 11033');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = originalBtnText;
            }
        });
    }

    // ========== FIELD VALIDATION FUNCTION ==========
    function validateField(input) {
        const formGroup = input.closest('.form-group');
        const value = input.value.trim();

        // Required fields
        if (input.hasAttribute('required') && !value) {
            formGroup.classList.add('error');
            return false;
        }

        // Email validation
        if (input.type === 'email' && value) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(value)) {
                formGroup.classList.add('error');
                return false;
            }
        }

        // Phone validation (Indian format)
        if (input.type === 'tel' && value) {
            const phoneRegex = /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,5}[)]?[-\s\.]?[0-9]{4,6}$/;
            if (!phoneRegex.test(value.replace(/\s/g, ''))) {
                formGroup.classList.add('error');
                return false;
            }
        }

        formGroup.classList.remove('error');
        return true;
    }

    // ========== FORM SUBMISSION FUNCTION ==========
    async function submitFormData(data) {
        // Simulate API call
        return new Promise((resolve) => {
            setTimeout(() => {
                // Here you would normally send to your backend
                // Example:
                // fetch('/api/contact', {
                //     method: 'POST',
                //     headers: { 'Content-Type': 'application/json' },
                //     body: JSON.stringify(data)
                // })

                // For now, just log and resolve
                console.log('Submitting form data:', data);
                resolve();
            }, 1000);
        });
    }

    // ========== PHONE NUMBER FORMATTING ==========
    const phoneInput = document.getElementById('phone');

    if (phoneInput) {
        phoneInput.addEventListener('input', (e) => {
            let value = e.target.value.replace(/\D/g, ''); // Remove non-digits

            // Auto-format Indian phone number
            if (value.length > 0 && !value.startsWith('91')) {
                // Don't auto-add +91, let user type freely
            }

            // Limit to 15 digits (international format)
            if (value.length > 15) {
                value = value.substring(0, 15);
            }

            // Format display (optional - commented out for flexibility)
            // e.target.value = value;
        });
    }

    // ========== AUTO-CLOSE SUCCESS MODAL ==========
    window.addEventListener('load', () => {
        // Auto-close modal after 10 seconds
        const modal = document.getElementById('successModal');
        if (modal && modal.classList.contains('active')) {
            setTimeout(() => {
                window.closeSuccessModal();
            }, 10000);
        }
    });

});

// ========== GLOBAL FORM SUBMISSION HELPERS ==========
// These can be called from other pages

function submitBrochureRequest(projectName) {
    const formData = {
        type: 'brochure_request',
        project: projectName,
        timestamp: new Date().toISOString(),
        source: 'Finding Home Website'
    };

    console.log('Brochure request:', formData);

    // Show a simple alert or modal
    alert(`Thank you for your interest in ${projectName}! Our team will send you the brochure shortly and call you at +91 98990 11033 to discuss details.`);

    // TODO: Send to backend
}

function quickScheduleViewing(projectName) {
    // Scroll to contact form and pre-fill project
    const contactForm = document.getElementById('contact-form');
    const projectSelect = document.getElementById('project');

    if (contactForm && projectSelect) {
        // Pre-select project
        const options = projectSelect.options;
        for (let i = 0; i < options.length; i++) {
            if (options[i].textContent.includes(projectName)) {
                projectSelect.selectedIndex = i;
                break;
            }
        }

        // Scroll to form
        contactForm.scrollIntoView({ behavior: 'smooth', block: 'start' });

        // Focus on name field
        setTimeout(() => {
            document.getElementById('name').focus();
        }, 500);
    }
}
