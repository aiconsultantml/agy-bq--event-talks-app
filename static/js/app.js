/**
 * BigQuery Release Notes Navigator - Frontend Application Logic
 * Implements real-time filtering, search, interactive card selection,
 * precise Twitter length estimation, circular progress indicators, and custom toasts.
 */

// Application State
const state = {
    releaseNotes: [],
    selectedUpdate: null,
    filters: {
        type: 'all',
        query: ''
    },
    lastFetched: null
};

// DOM References
const DOM = {
    refreshBtn: document.getElementById('refresh-btn'),
    refreshIcon: document.getElementById('refresh-icon'),
    connectionStatus: document.getElementById('connection-status'),
    
    // Stats
    valLatestDate: document.getElementById('val-latest-date'),
    valTotalItems: document.getElementById('val-total-items'),
    valCacheStatus: document.getElementById('val-cache-status'),
    
    // Search & Filter
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search-btn'),
    filterChips: document.querySelectorAll('.filter-chip'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    
    // States
    skeletonLoader: document.getElementById('skeleton-loader'),
    emptyState: document.getElementById('empty-state'),
    errorState: document.getElementById('error-state'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    
    // Main Container
    container: document.getElementById('release-notes-container'),
    
    // Floating Bar
    floatingBar: document.getElementById('floating-action-bar'),
    selectedCountText: document.getElementById('selected-count'),
    clearSelectionBtn: document.getElementById('clear-selection-btn'),
    composeTweetBtn: document.getElementById('compose-tweet-btn'),
    
    // Modal
    modalOverlay: document.getElementById('tweet-composer-modal'),
    modalCloseBtn: document.getElementById('close-modal-btn'),
    modalCancelBtn: document.getElementById('cancel-tweet-btn'),
    publishTweetBtn: document.getElementById('publish-tweet-btn'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    tweetCharCount: document.getElementById('tweet-char-count'),
    progressCircle: document.getElementById('progress-circle'),
    
    // Toast Container
    toastContainer: document.getElementById('toast-container')
};

// SVG Progress Ring Configurations
const CIRCLE_RADIUS = 10;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS; // ~62.83

// Category metadata helper
const categoryMeta = {
    'Feature': {
        color: 'var(--color-feature)',
        bg: 'rgba(16, 185, 129, 0.08)',
        border: 'rgba(16, 185, 129, 0.2)',
        icon: 'fa-solid fa-rocket',
        emoji: '🚀'
    },
    'Announcement': {
        color: 'var(--color-announcement)',
        bg: 'rgba(59, 130, 246, 0.08)',
        border: 'rgba(59, 130, 246, 0.2)',
        icon: 'fa-solid fa-bullhorn',
        emoji: '📢'
    },
    'Issue': {
        color: 'var(--color-issue)',
        bg: 'rgba(245, 158, 11, 0.08)',
        border: 'rgba(245, 158, 11, 0.2)',
        icon: 'fa-solid fa-circle-exclamation',
        emoji: '⚠️'
    },
    'Deprecation': {
        color: 'var(--color-deprecation)',
        bg: 'rgba(239, 68, 68, 0.08)',
        border: 'rgba(239, 68, 68, 0.2)',
        icon: 'fa-solid fa-ban',
        emoji: '🛑'
    },
    'default': {
        color: 'var(--color-default)',
        bg: 'rgba(139, 92, 246, 0.08)',
        border: 'rgba(139, 92, 246, 0.2)',
        icon: 'fa-solid fa-circle-info',
        emoji: '🔔'
    }
};

/**
 * Initialize application events
 */
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Progress Ring style
    DOM.progressCircle.style.strokeDasharray = `${CIRCLE_CIRCUMFERENCE} ${CIRCLE_CIRCUMFERENCE}`;
    DOM.progressCircle.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE;
    
    // Attach Event Listeners
    DOM.refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    DOM.retryBtn.addEventListener('click', () => fetchReleaseNotes(true));
    DOM.resetFiltersBtn.addEventListener('click', resetFilters);
    
    // Search input handlers
    DOM.searchInput.addEventListener('input', handleSearchInput);
    DOM.clearSearchBtn.addEventListener('click', clearSearch);
    
    // Filter chip click handlers
    DOM.filterChips.forEach(chip => {
        chip.addEventListener('click', () => handleFilterChange(chip));
    });
    
    // Selection action handlers
    DOM.clearSelectionBtn.addEventListener('click', clearSelection);
    DOM.composeTweetBtn.addEventListener('click', () => openTweetModal(state.selectedUpdate));
    
    // Modal action handlers
    DOM.modalCloseBtn.addEventListener('click', closeTweetModal);
    DOM.modalCancelBtn.addEventListener('click', closeTweetModal);
    DOM.publishTweetBtn.addEventListener('click', publishTweet);
    DOM.tweetTextarea.addEventListener('input', updateCharCountProgress);
    
    // Load initial feed data
    fetchReleaseNotes(false);
});

/**
 * Show a toast notification
 * @param {string} message Toast content
 * @param {'success'|'warning'|'error'} type Notification type
 */
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-solid fa-circle-check';
    if (type === 'warning') iconClass = 'fa-solid fa-triangle-exclamation';
    if (type === 'error') iconClass = 'fa-solid fa-circle-xmark';
    
    toast.innerHTML = `
        <i class="${iconClass} toast-icon"></i>
        <span class="toast-message">${message}</span>
    `;
    
    DOM.toastContainer.appendChild(toast);
    
    // Force reflow
    toast.offsetHeight;
    
    toast.classList.add('show');
    
    // Remove after 3.5s
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

/**
 * Format timestamp into relative display text
 * @param {string} isoString Date ISO string
 */
function getRelativeTimeString(isoString) {
    if (!isoString) return 'Never';
    const now = new Date();
    const date = new Date(isoString);
    const diffMs = now - date;
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    
    if (diffSecs < 10) return 'Just now';
    if (diffSecs < 60) return `${diffSecs}s ago`;
    if (diffMins < 60) return `${diffMins}m ago`;
    
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Update cache status text periodically
 */
let cacheTimer = null;
function startCacheStatusTimer(isoString) {
    if (cacheTimer) clearInterval(cacheTimer);
    
    const updateText = () => {
        DOM.valCacheStatus.innerText = getRelativeTimeString(isoString);
    };
    
    updateText();
    cacheTimer = setInterval(updateText, 15000); // update every 15 seconds
}

/**
 * Fetch release notes from backend API
 * @param {boolean} force Force refresh bypasses backend cache
 */
async function fetchReleaseNotes(force = false) {
    // Show spinner and change connection status UI
    DOM.refreshIcon.classList.add('spinning');
    DOM.refreshBtn.disabled = true;
    DOM.connectionStatus.classList.add('syncing');
    DOM.connectionStatus.querySelector('.status-text').innerText = 'Syncing...';
    
    // Show skeleton if it's the first load
    const isFirstLoad = state.releaseNotes.length === 0;
    if (isFirstLoad) {
        DOM.skeletonLoader.style.display = 'block';
        DOM.container.style.display = 'none';
        DOM.emptyState.style.display = 'none';
        DOM.errorState.style.display = 'none';
    }
    
    try {
        const response = await fetch(`/api/release-notes?force=${force}`);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const resJson = await response.json();
        
        if (resJson.status === 'success' || resJson.status === 'warning') {
            state.releaseNotes = resJson.data;
            state.lastFetched = resJson.last_fetched;
            
            // Show toast if warning (e.g. backend failed and used fallback cache)
            if (resJson.status === 'warning') {
                showToast(resJson.message, 'warning');
            } else if (force) {
                showToast('Release notes synced successfully!', 'success');
            }
            
            // Render updates
            renderNotes();
            updateStatistics();
            startCacheStatusTimer(state.lastFetched);
        } else {
            throw new Error(resJson.message || 'Unknown backend error');
        }
        
    } catch (error) {
        console.error("Error fetching release notes:", error);
        showToast('Sync failed. Please check network.', 'error');
        
        if (isFirstLoad) {
            DOM.errorMessage.innerText = error.message || 'An error occurred while connecting to the backend.';
            DOM.errorState.style.display = 'flex';
        }
    } finally {
        DOM.refreshIcon.classList.remove('spinning');
        DOM.refreshBtn.disabled = false;
        DOM.connectionStatus.classList.remove('syncing');
        DOM.connectionStatus.querySelector('.status-text').innerText = 'Connected';
        
        if (isFirstLoad) {
            DOM.skeletonLoader.style.display = 'none';
        }
    }
}

/**
 * Filter change event handler
 * @param {HTMLElement} activeChip Selected filter button element
 */
function handleFilterChange(activeChip) {
    DOM.filterChips.forEach(chip => chip.classList.remove('active'));
    activeChip.classList.add('active');
    
    state.filters.type = activeChip.getAttribute('data-type');
    renderNotes();
}

/**
 * Search input event handler
 */
function handleSearchInput(e) {
    const val = e.target.value;
    state.filters.query = val.trim().toLowerCase();
    
    if (val.length > 0) {
        DOM.clearSearchBtn.style.display = 'flex';
    } else {
        DOM.clearSearchBtn.style.display = 'none';
    }
    
    renderNotes();
}

/**
 * Clear search input
 */
function clearSearch() {
    DOM.searchInput.value = '';
    state.filters.query = '';
    DOM.clearSearchBtn.style.display = 'none';
    renderNotes();
}

/**
 * Reset all filter states
 */
function resetFilters() {
    clearSearch();
    DOM.filterChips.forEach(chip => chip.classList.remove('active'));
    document.getElementById('filter-all').classList.add('active');
    state.filters.type = 'all';
    renderNotes();
}

/**
 * Update UI Dashboard statistics cards
 */
function updateStatistics() {
    // Total count of individual updates
    let totalUpdatesCount = 0;
    state.releaseNotes.forEach(entry => {
        totalUpdatesCount += entry.updates.length;
    });
    DOM.valTotalItems.innerText = totalUpdatesCount;
    
    // Latest release date
    if (state.releaseNotes.length > 0) {
        DOM.valLatestDate.innerText = state.releaseNotes[0].date;
    } else {
        DOM.valLatestDate.innerText = 'N/A';
    }
}

/**
 * Clears card selection state
 */
function clearSelection() {
    state.selectedUpdate = null;
    DOM.floatingBar.classList.remove('visible');
    
    document.querySelectorAll('.update-card').forEach(card => {
        card.classList.remove('selected');
    });
}

/**
 * Handles selecting an update card
 * @param {Object} update Update object
 * @param {string} date Release date of the update
 * @param {string} link Read more link for the update
 * @param {HTMLElement} cardElement Card DOM node
 */
function handleCardSelection(update, date, link, cardElement) {
    const isAlreadySelected = cardElement.classList.contains('selected');
    
    // Reset all selection states
    clearSelection();
    
    if (!isAlreadySelected) {
        state.selectedUpdate = {
            ...update,
            date: date,
            link: link
        };
        
        cardElement.classList.add('selected');
        DOM.selectedCountText.innerText = `1 update selected`;
        DOM.floatingBar.classList.add('visible');
    }
}

/**
 * Renders parsed notes into container, applying search and filter state
 */
function renderNotes() {
    DOM.container.innerHTML = '';
    DOM.container.style.display = 'flex';
    DOM.emptyState.style.display = 'none';
    DOM.errorState.style.display = 'none';
    
    let renderedGroupsCount = 0;
    let totalRenderedUpdates = 0;
    
    state.releaseNotes.forEach(entry => {
        // Filter updates inside the entry
        const filteredUpdates = entry.updates.filter(update => {
            // Type filter
            const matchesType = state.filters.type === 'all' || 
                                update.type.toLowerCase() === state.filters.type.toLowerCase();
            
            // Search query filter
            const matchesQuery = !state.filters.query || 
                                 update.description.toLowerCase().includes(state.filters.query) ||
                                 update.type.toLowerCase().includes(state.filters.query) ||
                                 entry.date.toLowerCase().includes(state.filters.query);
                                 
            return matchesType && matchesQuery;
        });
        
        if (filteredUpdates.length === 0) return;
        
        // Create Day Group Header
        const dayGroup = document.createElement('div');
        dayGroup.className = 'day-group';
        
        const dayHeader = document.createElement('div');
        dayHeader.className = 'day-header';
        dayHeader.innerHTML = `
            <div class="day-title">${entry.date}</div>
            <div class="day-line"></div>
        `;
        dayGroup.appendChild(dayHeader);
        
        // Render updates for this day
        filteredUpdates.forEach(update => {
            totalRenderedUpdates++;
            const meta = categoryMeta[update.type] || categoryMeta['default'];
            
            const card = document.createElement('div');
            card.className = 'update-card';
            card.setAttribute('data-id', `${entry.date}-${update.type}-${totalRenderedUpdates}`);
            
            // Inject theme color custom property
            card.style.setProperty('--badge-color', meta.color);
            card.style.setProperty('--badge-bg', meta.bg);
            card.style.setProperty('--badge-border', meta.border);
            
            // Highlight if selected
            if (state.selectedUpdate && 
                state.selectedUpdate.description === update.description && 
                state.selectedUpdate.date === entry.date) {
                card.classList.add('selected');
            }
            
            card.innerHTML = `
                <div class="card-select-indicator" title="Select update">
                    <i class="fa-solid fa-check"></i>
                </div>
                <div class="card-meta">
                    <span class="badge-type">
                        <i class="${meta.icon}"></i> ${update.type}
                    </span>
                    <span class="card-date">${entry.date}</span>
                </div>
                <div class="card-content">
                    ${update.html}
                </div>
                <div class="card-actions">
                    <button class="btn btn-card-tweet" title="Tweet about this specific update">
                        <i class="fa-brands fa-x-twitter"></i> Tweet Update
                    </button>
                </div>
            `;
            
            // Handle card select clicking
            card.addEventListener('click', (e) => {
                // Prevent trigger if clicking on link
                if (e.target.tagName.toLowerCase() === 'a') return;
                
                // If clicked direct Tweet button, handle it separately
                const tweetBtn = e.target.closest('.btn-card-tweet');
                if (tweetBtn) {
                    e.stopPropagation();
                    const itemData = { ...update, date: entry.date, link: entry.link };
                    openTweetModal(itemData);
                    return;
                }
                
                handleCardSelection(update, entry.date, entry.link, card);
            });
            
            dayGroup.appendChild(card);
        });
        
        DOM.container.appendChild(dayGroup);
        renderedGroupsCount++;
    });
    
    // Check if nothing was rendered
    if (totalRenderedUpdates === 0) {
        DOM.container.style.display = 'none';
        DOM.emptyState.style.display = 'flex';
    }
}

/**
 * Calculates X/Twitter length count including automatic URL mapping to 23 chars
 * @param {string} text Raw text inside composition box
 * @returns {number} Estimated Twitter length (max 280)
 */
function calculateTwitterLength(text) {
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    
    let processedText = text;
    urls.forEach(url => {
        // Twitter replaces all URLs with t.co links which are exactly 23 characters
        processedText = processedText.replace(url, "12345678901234567890123");
    });
    
    return processedText.length;
}

/**
 * Formats a default Tweet text block for an update item
 * @param {Object} item Update item info
 */
function formatDefaultTweet(item) {
    const meta = categoryMeta[item.type] || categoryMeta['default'];
    
    const prefix = `${meta.emoji} BigQuery ${item.type} (${item.date}):\n`;
    const suffix = `\n\nDocs: ${item.link}\n#BigQuery #GoogleCloud`;
    
    // Twitter lengths: URL counts as 23, emojis count as 2.
    // Calculate total overhead to see how much update text fits
    const prefixLen = calculateTwitterLength(prefix);
    const suffixLen = calculateTwitterLength(suffix);
    const overhead = prefixLen + suffixLen;
    
    const maxTextSpace = 280 - overhead - 3; // reserve 3 chars for ellipsis
    
    let desc = item.description;
    if (calculateTwitterLength(desc) > maxTextSpace) {
        // Simple slicing approximation
        desc = desc.substring(0, maxTextSpace).trim() + "...";
    }
    
    return `${prefix}${desc}${suffix}`;
}

/**
 * Opens the compose modal with pre-composed tweet
 * @param {Object} item Target update details
 */
function openTweetModal(item) {
    if (!item) return;
    
    const defaultText = formatDefaultTweet(item);
    DOM.tweetTextarea.value = defaultText;
    
    updateCharCountProgress();
    
    DOM.modalOverlay.classList.add('open');
    DOM.tweetTextarea.focus();
    
    // Set caret to beginning/end
    DOM.tweetTextarea.selectionStart = DOM.tweetTextarea.value.length;
}

/**
 * Closes compose modal
 */
function closeTweetModal() {
    DOM.modalOverlay.classList.remove('open');
}

/**
 * Real-time character counter and progress indicator update
 */
function updateCharCountProgress() {
    const text = DOM.tweetTextarea.value;
    const totalLength = calculateTwitterLength(text);
    const remaining = 280 - totalLength;
    
    DOM.tweetCharCount.innerText = remaining;
    
    // Color warnings
    DOM.tweetCharCount.className = '';
    if (remaining <= 20 && remaining >= 0) {
        DOM.tweetCharCount.classList.add('warning');
    } else if (remaining < 0) {
        DOM.tweetCharCount.classList.add('danger');
    }
    
    // Calculate Progress Ring Circle
    const percentage = Math.min(Math.max((totalLength / 280) * 100, 0), 100);
    const offset = CIRCLE_CIRCUMFERENCE - (percentage / 100) * CIRCLE_CIRCUMFERENCE;
    
    DOM.progressCircle.style.strokeDashoffset = offset;
    
    // Update circle color based on state
    if (remaining < 0) {
        DOM.progressCircle.style.stroke = '#e0245e'; // Red danger
    } else if (remaining <= 20) {
        DOM.progressCircle.style.stroke = '#ffad1f'; // Orange warning
    } else {
        DOM.progressCircle.style.stroke = '#1d9bf0'; // Twitter blue
    }
    
    // Disable post button if length is 0 or exceeds 280 limit
    DOM.publishTweetBtn.disabled = totalLength === 0 || remaining < 0;
}

/**
 * Open Twitter Intent page in a new window with composed tweet content
 */
function publishTweet() {
    const text = DOM.tweetTextarea.value;
    const totalLength = calculateTwitterLength(text);
    
    if (totalLength === 0 || totalLength > 280) {
        showToast('Tweet content exceeds the 280 character limit!', 'error');
        return;
    }
    
    const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterIntentUrl, '_blank', 'width=550,height=420,referrerpolicy=no-referrer');
    
    closeTweetModal();
    showToast('Redirected to post on X!', 'success');
}
