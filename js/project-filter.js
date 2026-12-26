// ============================================
// FINDING HOME - FILTERS JAVASCRIPT
// Project Filtering Logic
// ============================================

document.addEventListener('DOMContentLoaded', function () {

    const projectsGrid = document.getElementById('projectsGrid');
    const projectCards = document.querySelectorAll('.project-card');
    const noResults = document.getElementById('noResults');

    // Filter inputs
    const filterStatus = document.getElementById('filterStatus');
    const filterBudget = document.getElementById('filterBudget');
    const filterBedrooms = document.getElementById('filterBedrooms');
    const filterLocation = document.getElementById('filterLocation');
    const resetFiltersBtn = document.getElementById('resetFilters');

    // Apply filters
    function applyFilters() {
        const statusValue = filterStatus ? filterStatus.value : 'all';
        const budgetValue = filterBudget ? filterBudget.value : 'all';
        const bedroomsValue = filterBedrooms ? filterBedrooms.value : 'all';
        const locationValue = filterLocation ? filterLocation.value : 'all';

        let visibleCount = 0;

        projectCards.forEach(card => {
            let showCard = true;

            // Status filter
            if (statusValue !== 'all') {
                const cardStatus = card.getAttribute('data-status') || '';
                if (cardStatus !== statusValue) {
                    showCard = false;
                }
            }

            // Budget filter
            if (budgetValue !== 'all' && showCard) {
                const cardBudget = card.getAttribute('data-budget') || '';
                if (cardBudget !== budgetValue) {
                    showCard = false;
                }
            }

            // Bedrooms filter — split on comma to avoid partial-string false positives
            if (bedroomsValue !== 'all' && showCard) {
                const cardBedrooms = card.getAttribute('data-bedrooms') || '';
                const bedroomsList = cardBedrooms.split(',').map(b => b.trim());
                if (!bedroomsList.includes(bedroomsValue)) {
                    showCard = false;
                }
            }

            // Location filter
            if (locationValue !== 'all' && showCard) {
                const cardLocation = card.getAttribute('data-location') || '';
                if (cardLocation !== locationValue) {
                    showCard = false;
                }
            }

            // Show/hide card
            if (showCard) {
                card.classList.remove('hidden');
                visibleCount++;
            } else {
                card.classList.add('hidden');
            }
        });

        // Show/hide "no results" message
        if (visibleCount === 0) {
            noResults.style.display = 'block';
            projectsGrid.style.display = 'none';
        } else {
            noResults.style.display = 'none';
            projectsGrid.style.display = 'grid';
        }

        // Stagger animation on visible cards
        let idx = 0;
        document.querySelectorAll('.project-card:not(.hidden)').forEach(card => {
            card.style.animationDelay = `${idx * 0.08}s`;
            idx++;
        });
    }

    // Event listeners for filters
    if (filterStatus) filterStatus.addEventListener('change', applyFilters);
    if (filterBudget) filterBudget.addEventListener('change', applyFilters);
    if (filterBedrooms) filterBedrooms.addEventListener('change', applyFilters);
    if (filterLocation) filterLocation.addEventListener('change', applyFilters);

    // Reset filters
    if (resetFiltersBtn) {
        resetFiltersBtn.addEventListener('click', () => {
            if (filterStatus) filterStatus.value = 'all';
            if (filterBudget) filterBudget.value = 'all';
            if (filterBedrooms) filterBedrooms.value = 'all';
            if (filterLocation) filterLocation.value = 'all';
            applyFilters();
        });
    }

    // Initialize — show all projects
    applyFilters();

});
