// ============================================
// FINDING HOME - ANIMATIONS JAVASCRIPT
// Scroll Reveals, Counters, Parallax
// ============================================

document.addEventListener('DOMContentLoaded', function () {

    // ========== INTERSECTION OBSERVER FOR SCROLL REVEALS ==========
    const observerOptions = {
        threshold: 0.15,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');

                // Trigger counter animation if it's a stat item
                if (entry.target.classList.contains('stat-item')) {
                    const counter = entry.target.querySelector('.stat-number');
                    if (counter && !counter.classList.contains('counted')) {
                        animateCounter(counter);
                        counter.classList.add('counted');
                    }
                }
            }
        });
    }, observerOptions);

    // Observe all elements with 'reveal' class
    document.querySelectorAll('.reveal').forEach(element => {
        observer.observe(element);
    });

    // ========== ANIMATED COUNTER ==========
    function animateCounter(element) {
        const target = parseInt(element.getAttribute('data-target'));
        const duration = 2000; // 2 seconds
        const increment = target / (duration / 16); // 60 FPS
        let current = 0;

        const updateCounter = () => {
            current += increment;

            if (current < target) {
                element.textContent = Math.floor(current);
                requestAnimationFrame(updateCounter);
            } else {
                element.textContent = target;
            }
        };

        updateCounter();
    }

    // ========== PARALLAX EFFECT FOR HERO ==========
    const heroImage = document.querySelector('.hero-image');

    if (heroImage) {
        window.addEventListener('scroll', () => {
            const scrolled = window.pageYOffset;
            const parallaxSpeed = 0.5;

            // Only apply parallax if not on mobile (performance)
            if (window.innerWidth > 768) {
                heroImage.style.transform = `translateY(${scrolled * parallaxSpeed}px)`;
            }
        });
    }

    // ========== STAGGER ANIMATIONS FOR CHILDREN ==========
    document.querySelectorAll('.stagger-children').forEach(container => {
        const children = container.children;
        Array.from(children).forEach((child, index) => {
            child.style.animationDelay = `${index * 0.1}s`;
        });
    });

    // ========== GOLD GLOW EFFECT ON HOVER ==========
    document.querySelectorAll('.btn-primary, .logo').forEach(element => {
        element.addEventListener('mouseenter', function () {
            this.style.filter = 'drop-shadow(0 0 15px rgba(212, 175, 55, 0.5))';
        });

        element.addEventListener('mouseleave', function () {
            this.style.filter = '';
        });
    });

    // ========== REDUCE MOTION FOR ACCESSIBILITY ==========
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    if (prefersReducedMotion.matches) {
        // Disable animations
        document.querySelectorAll('.reveal').forEach(element => {
            element.classList.add('active');
        });

        // Remove parallax
        if (heroImage) {
            heroImage.style.animation = 'none';
        }
    }

});
