(function () {
  'use strict';

  function initMobileMenu() {
    var toggle = document.getElementById('mobileMenuToggle');
    var menu = document.getElementById('navMenu');

    if (!toggle || !menu || toggle.dataset.menuInitialized === 'true') {
      return;
    }

    toggle.dataset.menuInitialized = 'true';

    function setMenuState(isOpen) {
      menu.classList.toggle('active', isOpen);
      toggle.classList.toggle('active', isOpen);
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      document.body.style.overflow = isOpen ? 'hidden' : '';
    }

    function closeMenu() {
      setMenuState(false);
    }

    toggle.setAttribute('aria-expanded', menu.classList.contains('active') ? 'true' : 'false');

    toggle.addEventListener('click', function (event) {
      event.preventDefault();
      setMenuState(!menu.classList.contains('active'));
    });

    menu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });

    var dropdownLinks = menu.querySelectorAll('.nav-dropdown .dropdown-menu a');
    dropdownLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        var dropdown = link.closest('.nav-dropdown');
        if (dropdown) {
          dropdown.open = false;
        }
      });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeMenu();
      }
    });

  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMobileMenu);
  } else {
    initMobileMenu();
  }
})();
