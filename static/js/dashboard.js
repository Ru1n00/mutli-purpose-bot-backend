// Global variables
let allEvents = [];
let currentFilter = 'all';
let lastUpdateTime = null;

// Initialize dashboard when page loads
document.addEventListener('DOMContentLoaded', function() {
    initializeDashboard();
    // Refresh data every 30 seconds
    setInterval(refreshData, 30000);
});

// Initialize dashboard
async function initializeDashboard() {
    showToast('Dashboard initialized', 'success');
    await refreshData();
}

// Refresh all data
async function refreshData() {
    try {
        showLoading(true);
        await Promise.all([
            loadEvents(),
            updateSystemStatus()
        ]);
        updateLastUpdatedTime();
        showToast('Data refreshed successfully', 'success');
    } catch (error) {
        console.error('Error refreshing data:', error);
        showToast('Error refreshing data', 'error');
        updateSystemStatus(false);
    } finally {
        showLoading(false);
    }
}

// Load events from API
async function loadEvents() {
    try {
        const response = await fetch('/events');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        allEvents = await response.json();
        updateDashboardStats();
        updateLatestEvent();
        renderEvents();
    } catch (error) {
        console.error('Error loading events:', error);
        throw error;
    }
}

// Update dashboard statistics
function updateDashboardStats() {
    const totalEvents = allEvents.length;
    const activeEvents = allEvents.filter(event => event.status === 'active').length;
    const extinguishedEvents = allEvents.filter(event => event.status === 'extinguished').length;
    
    // Calculate average response time
    const avgResponseTime = calculateAverageResponseTime();
    
    // Update DOM elements
    document.getElementById('totalEvents').textContent = totalEvents;
    document.getElementById('activeEvents').textContent = activeEvents;
    document.getElementById('extinguishedEvents').textContent = extinguishedEvents;
    document.getElementById('avgResponseTime').textContent = avgResponseTime;
    
    // Update stat card animations based on values
    updateStatCardAnimations(activeEvents, extinguishedEvents);
}

// Calculate average response time
function calculateAverageResponseTime() {
    const extinguishedEvents = allEvents.filter(event => 
        event.status === 'extinguished' && 
        event.fire_alert_time && 
        event.extinguish_time
    );
    
    if (extinguishedEvents.length === 0) {
        return '--';
    }
    
    const totalResponseTime = extinguishedEvents.reduce((sum, event) => {
        const alertTime = new Date(event.fire_alert_time);
        const extinguishTime = new Date(event.extinguish_time);
        const responseTime = (extinguishTime - alertTime) / 1000; // in seconds
        return sum + responseTime;
    }, 0);
    
    const avgSeconds = totalResponseTime / extinguishedEvents.length;
    
    if (avgSeconds < 60) {
        return `${Math.round(avgSeconds)}s`;
    } else if (avgSeconds < 3600) {
        return `${Math.round(avgSeconds / 60)}m`;
    } else {
        return `${Math.round(avgSeconds / 3600)}h`;
    }
}

// Update stat card animations
function updateStatCardAnimations(activeEvents, extinguishedEvents) {
    const activeCard = document.querySelector('.stat-card.active-fires');
    const extinguishedCard = document.querySelector('.stat-card.extinguished');
    
    // Add pulse animation for active fires
    if (activeEvents > 0) {
        activeCard.style.animation = 'pulse 2s infinite';
    } else {
        activeCard.style.animation = 'none';
    }
}

// Update latest event display
function updateLatestEvent() {
    const latestEventSection = document.getElementById('latestEventSection');
    const eventAlert = document.getElementById('eventAlert');
    const latestEventTime = document.getElementById('latestEventTime');
    
    if (allEvents.length === 0) {
        eventAlert.className = 'event-alert';
        eventAlert.querySelector('.event-content h4').textContent = 'No Recent Events';
        eventAlert.querySelector('.event-content p').textContent = 'System is monitoring for fire alerts';
        eventAlert.querySelector('.event-icon i').className = 'fas fa-info-circle';
        latestEventTime.textContent = '--';
        return;
    }
    
    const latestEvent = allEvents[0]; // Events are ordered by ID desc
    const eventIcon = eventAlert.querySelector('.event-icon i');
    const eventTitle = eventAlert.querySelector('.event-content h4');
    const eventDescription = eventAlert.querySelector('.event-content p');
    
    if (latestEvent.status === 'active') {
        eventAlert.className = 'event-alert active';
        eventIcon.className = 'fas fa-fire';
        eventTitle.textContent = `🔥 ACTIVE FIRE - Event #${latestEvent.id}`;
        eventDescription.textContent = 'Fire detected and response initiated';
    } else {
        eventAlert.className = 'event-alert extinguished';
        eventIcon.className = 'fas fa-check-circle';
        eventTitle.textContent = `✅ Fire Extinguished - Event #${latestEvent.id}`;
        eventDescription.textContent = 'Fire successfully extinguished';
    }
    
    latestEventTime.textContent = formatRelativeTime(latestEvent.fire_alert_time);
}

// Render events list
function renderEvents() {
    const eventsContainer = document.getElementById('eventsContainer');
    
    // Filter events based on current filter
    let filteredEvents = allEvents;
    if (currentFilter !== 'all') {
        filteredEvents = allEvents.filter(event => event.status === currentFilter);
    }
    
    if (filteredEvents.length === 0) {
        eventsContainer.innerHTML = `
            <div class="no-events">
                <i class="fas fa-clipboard-list"></i>
                <h3>No Events Found</h3>
                <p>No ${currentFilter === 'all' ? '' : currentFilter + ' '}events to display</p>
            </div>
        `;
        return;
    }
    
    const eventsHTML = filteredEvents.map(event => `
        <div class="event-item ${event.status}" data-event-id="${event.id}">
            <div class="event-info">
                <span class="event-status ${event.status}">${event.status}</span>
                <div class="event-details">
                    <h4>Fire Event #${event.id}</h4>
                    <p>${event.status === 'active' ? 'Fire detected and active' : 'Fire successfully extinguished'}</p>
                </div>
            </div>
            <div class="event-times">
                <div><strong>Alert:</strong> ${formatDateTime(event.fire_alert_time)}</div>
                ${event.extinguish_time ? `<div><strong>Extinguished:</strong> ${formatDateTime(event.extinguish_time)}</div>` : ''}
                ${event.extinguish_time ? `<div><strong>Duration:</strong> ${calculateDuration(event.fire_alert_time, event.extinguish_time)}</div>` : ''}
            </div>
        </div>
    `).join('');
    
    eventsContainer.innerHTML = eventsHTML;
}

// Update system status
function updateSystemStatus(isOnline = true) {
    const statusDot = document.getElementById('systemStatus');
    const statusText = document.getElementById('statusText');
    
    if (isOnline) {
        statusDot.className = 'status-dot';
        statusText.textContent = 'System Online';
        statusText.style.color = '#48bb78';
    } else {
        statusDot.className = 'status-dot offline';
        statusText.textContent = 'System Offline';
        statusText.style.color = '#f56565';
    }
}

// Filter events
function filterEvents() {
    const filterSelect = document.getElementById('statusFilter');
    currentFilter = filterSelect.value;
    renderEvents();
}

// Simulate fire alert
async function simulateFireAlert() {
    try {
        showToast('Simulating fire alert...', 'warning');
        const response = await fetch('/fire_alert');
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const result = await response.json();
        showToast('Fire alert simulated successfully!', 'success');
        
        // Refresh data after a short delay
        setTimeout(refreshData, 1000);
    } catch (error) {
        console.error('Error simulating fire alert:', error);
        showToast('Error simulating fire alert', 'error');
    }
}

// Simulate fire extinguished
async function simulateExtinguish() {
    try {
        showToast('Simulating fire extinguished...', 'warning');
        const response = await fetch('/fire_extinguished');
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
        }
        
        const result = await response.json();
        showToast('Fire extinguished successfully!', 'success');
        
        // Refresh data after a short delay
        setTimeout(refreshData, 1000);
    } catch (error) {
        console.error('Error simulating extinguish:', error);
        showToast(error.message || 'Error simulating extinguish', 'error');
    }
}

// Show/hide loading spinner
function showLoading(show) {
    const loadingSpinner = document.getElementById('loadingSpinner');
    if (loadingSpinner) {
        loadingSpinner.style.display = show ? 'flex' : 'none';
    }
}

// Update last updated time
function updateLastUpdatedTime() {
    const lastUpdatedElement = document.getElementById('lastUpdated');
    lastUpdatedElement.textContent = new Date().toLocaleTimeString();
}

// Show toast notification
function showToast(message, type = 'info') {
    // Remove existing toast if any
    const existingToast = document.querySelector('.toast');
    if (existingToast) {
        existingToast.remove();
    }
    
    // Create new toast
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    
    document.body.appendChild(toast);
    
    // Show toast
    setTimeout(() => toast.classList.add('show'), 100);
    
    // Hide toast after 3 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Utility function to format date and time
function formatDateTime(dateString) {
    if (!dateString) return '--';
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
}

// Utility function to format relative time
function formatRelativeTime(dateString) {
    if (!dateString) return '--';
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now - date) / 1000);
    
    if (diffInSeconds < 60) {
        return `${diffInSeconds}s ago`;
    } else if (diffInSeconds < 3600) {
        return `${Math.floor(diffInSeconds / 60)}m ago`;
    } else if (diffInSeconds < 86400) {
        return `${Math.floor(diffInSeconds / 3600)}h ago`;
    } else {
        return `${Math.floor(diffInSeconds / 86400)}d ago`;
    }
}

// Utility function to calculate duration
function calculateDuration(startTime, endTime) {
    if (!startTime || !endTime) return '--';
    const start = new Date(startTime);
    const end = new Date(endTime);
    const diffInSeconds = Math.floor((end - start) / 1000);
    
    if (diffInSeconds < 60) {
        return `${diffInSeconds}s`;
    } else if (diffInSeconds < 3600) {
        const minutes = Math.floor(diffInSeconds / 60);
        const seconds = diffInSeconds % 60;
        return `${minutes}m ${seconds}s`;
    } else {
        const hours = Math.floor(diffInSeconds / 3600);
        const minutes = Math.floor((diffInSeconds % 3600) / 60);
        return `${hours}h ${minutes}m`;
    }
}

// Add keyboard shortcuts
document.addEventListener('keydown', function(event) {
    // Ctrl/Cmd + R to refresh data
    if ((event.ctrlKey || event.metaKey) && event.key === 'r') {
        event.preventDefault();
        refreshData();
    }
    
    // F5 to refresh data (alternative)
    if (event.key === 'F5') {
        event.preventDefault();
        refreshData();
    }
});

// Add click handlers for event items (for future expansion)
document.addEventListener('click', function(event) {
    const eventItem = event.target.closest('.event-item');
    if (eventItem) {
        const eventId = eventItem.dataset.eventId;
        // Could add modal with detailed event information
        console.log(`Clicked event ${eventId}`);
    }
});

// Handle online/offline status
window.addEventListener('online', function() {
    updateSystemStatus(true);
    refreshData();
});

window.addEventListener('offline', function() {
    updateSystemStatus(false);
    showToast('Connection lost', 'error');
});

// Export functions for testing (if needed)
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        formatDateTime,
        formatRelativeTime,
        calculateDuration,
        calculateAverageResponseTime
    };
}
