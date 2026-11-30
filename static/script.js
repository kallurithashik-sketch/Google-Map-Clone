
/* ==========================================================
   SMARTFIND - SMART LOCATION FINDER
   Map: Leaflet + OpenStreetMap
   Search: Nominatim
   Nearby places: Overpass API
   Database: Supabase
========================================================== */

// -------------------- MAP INITIALIZATION --------------------

const map = L.map("map").setView([13.0827, 80.2707], 12);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

const markerLayer = L.layerGroup().addTo(map);


// -------------------- DOM ELEMENTS --------------------

const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");
const resultsList = document.getElementById("resultsList");
const resultsTitle = document.getElementById("resultsTitle");
const resultsSubtitle = document.getElementById("resultsSubtitle");
const resultCount = document.getElementById("resultCount");
const pageTitle = document.getElementById("pageTitle");
const pageDescription = document.getElementById("pageDescription");
const locateBtn = document.getElementById("locateBtn");
const refreshBtn = document.getElementById("refreshBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");


// -------------------- APP STATE --------------------

const FAVORITES_KEY = "smartfind_favorites";
const HISTORY_KEY = "smartfind_history";

let currentPlaces = [];
let currentView = "map";
let toastTimeout;


// -------------------- STORAGE --------------------

function readStorage(key) {
    try {
        return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
        return [];
    }
}

function writeStorage(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
}

function getFavorites() {
    return readStorage(FAVORITES_KEY);
}

function getHistory() {
    return readStorage(HISTORY_KEY);
}


// Save search locally and in Supabase
function addHistory(query, placeName = null, latitude = null, longitude = null) {
    let history = getHistory();

    history = history.filter(item =>
        item.query.toLowerCase() !== query.toLowerCase()
    );

    history.unshift({
        query: query,
        date: new Date().toLocaleString()
    });

    writeStorage(HISTORY_KEY, history.slice(0, 30));

    if (typeof saveSearch === "function") {
        saveSearch(query, placeName, latitude, longitude)
            .catch(error => console.error("Supabase search save failed:", error));
    }
}


// -------------------- SAFE HTML --------------------

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[char]));
}


// -------------------- TOAST MESSAGE --------------------

function showToast(message) {
    let toast = document.getElementById("toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast";
        toast.className = "toast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}


// -------------------- LOADING / EMPTY --------------------

function showLoading(message) {
    resultsList.innerHTML = `
        <div class="loading-state">
            <i class="fa-solid fa-spinner fa-spin"></i>
            <p>${escapeHTML(message)}</p>
        </div>
    `;

    resultCount.textContent = "Loading...";
}

function showEmpty(message) {
    resultsList.innerHTML = `
        <div class="empty-state">
            <i class="fa-solid fa-map-location-dot"></i>
            <p>${escapeHTML(message)}</p>
        </div>
    `;

    resultCount.textContent = "0 Places";
}


// -------------------- MAP HELPERS --------------------

function clearMarkers() {
    markerLayer.clearLayers();
}

function addMarker(place) {
    if (!Number.isFinite(Number(place.lat)) ||
        !Number.isFinite(Number(place.lon))) {
        return;
    }

    const marker = L.marker([
        Number(place.lat),
        Number(place.lon)
    ]).addTo(markerLayer);

    marker.bindPopup(`
        <strong>${escapeHTML(place.name)}</strong>
        <br>
        ${escapeHTML(place.type || "Location")}
    `);

    place.marker = marker;
}

function focusPlace(place) {
    map.setView([Number(place.lat), Number(place.lon)], 16);

    if (place.marker) {
        place.marker.openPopup();
    }
}


// -------------------- LOCATION SEARCH --------------------

async function searchLocation(query) {
    query = query.trim();

    if (!query) {
        showToast("Please enter a place to search.");
        searchInput.focus();
        return;
    }

    currentView = "map";
    showLoading("Searching for " + query + "...");

    try {
        const url =
            "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=" +
            encodeURIComponent(query);

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Search service error");
        }

        const data = await response.json();

        if (!data.length) {
            showEmpty("Location not found. Try a different search.");
            showToast("No location found.");
            return;
        }

        const result = data[0];

        const place = {
            id: "search-" + Date.now(),
            name: result.name || query,
            type: "Searched Location",
            address: result.display_name || "",
            lat: Number(result.lat),
            lon: Number(result.lon)
        };

        clearMarkers();
        addMarker(place);

        map.setView([place.lat, place.lon], 14);

        currentPlaces = [place];

        addHistory(query, place.name, place.lat, place.lon);

        resultsTitle.textContent = "Location Result";
        resultsSubtitle.textContent = place.address;

        renderPlaces(currentPlaces);

        showToast("Location found successfully!");

    } catch (error) {
        console.error(error);

        showEmpty("Search failed. Check your internet connection.");
        showToast("Search service temporarily unavailable.");
    }
}


// -------------------- CATEGORY SEARCH --------------------

const categoryQueries = {
    restaurant: [
        'node["amenity"="restaurant"]',
        'way["amenity"="restaurant"]'
    ],

    hospital: [
        'node["amenity"="hospital"]',
        'way["amenity"="hospital"]',
        'node["amenity"="clinic"]'
    ],

    atm: [
        'node["amenity"="atm"]'
    ],

    hotel: [
        'node["tourism"="hotel"]',
        'way["tourism"="hotel"]',
        'node["tourism"="guest_house"]'
    ],

    gas_station: [
        'node["amenity"="fuel"]',
        'way["amenity"="fuel"]'
    ],

    cafe: [
        'node["amenity"="cafe"]',
        'way["amenity"="cafe"]'
    ],

    pharmacy: [
        'node["amenity"="pharmacy"]',
        'way["amenity"="pharmacy"]'
    ],

    shopping: [
        'node["shop"]',
        'way["shop"]'
    ]
};

const categoryNames = {
    restaurant: "Restaurants",
    hospital: "Hospitals",
    atm: "ATMs",
    hotel: "Hotels",
    gas_station: "Petrol Pumps",
    cafe: "Cafes",
    pharmacy: "Pharmacies",
    shopping: "Shopping"
};


async function searchNearby(category) {
    const categoryName = categoryNames[category];

    if (!categoryQueries[category]) {
        showToast("Category not supported");
        return;
    }

    const center = map.getCenter();

    resultsTitle.textContent = "Nearby " + categoryName;
    resultsSubtitle.textContent = "Searching around the map...";
    showLoading("Loading " + categoryName + "...");

    const selectors = categoryQueries[category];

    const query = `
        [out:json][timeout:30];
        (
            ${selectors.map(selector =>
                selector +
                `(around:10000,${center.lat},${center.lng});`
            ).join("\n")}
        );
        out center 50;
    `;

    const servers = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter"
    ];

    let data = null;
    let lastError = null;

    for (const server of servers) {
        try {
            const response = await fetch(server, {
                method: "POST",
                body: query
            });

            if (!response.ok) {
                throw new Error("Server returned " + response.status);
            }

            data = await response.json();
            break;

        } catch (error) {
            console.warn("Overpass server failed:", server, error);
            lastError = error;
        }
    }

    if (!data) {
        console.error(lastError);
        showEmpty("Nearby search is temporarily unavailable. Try again.");
        showToast("Places service unavailable. Retry in a moment.");
        return;
    }

    const places = (data.elements || [])
        .map(element => {
            const tags = element.tags || {};

            const lat = element.lat ?? element.center?.lat;
            const lon = element.lon ?? element.center?.lon;

            return {
                id: String(element.id),
                name: tags.name || tags.brand || "Unnamed place",
                type: tags.amenity || tags.shop || tags.tourism || category,
                address: [
                    tags["addr:street"],
                    tags["addr:city"],
                    tags["addr:postcode"]
                ].filter(Boolean).join(", ") || "Address not available",
                lat: Number(lat),
                lon: Number(lon)
            };
        })
        .filter(place =>
            Number.isFinite(place.lat) &&
            Number.isFinite(place.lon)
        );

    currentPlaces = places;

    clearMarkers();
    places.forEach(addMarker);

    resultsSubtitle.textContent =
        "Places found within 10 km of map center";

    renderPlaces(places);

    if (places.length > 0) {
        showToast(places.length + " " + categoryName + " found!");
    } else {
        showToast("No places found. Try another area.");
    }
}


// -------------------- RENDER PLACE CARDS --------------------

function renderPlaces(places) {
    resultCount.textContent = places.length + " Places";

    if (!places.length) {
        showEmpty("No places to display.");
        return;
    }

    resultsList.innerHTML = places.map(place => {
        const isFavorite = getFavorites().some(item =>
            String(item.id) === String(place.id)
        );

        const favoriteIcon = isFavorite
            ? "fa-solid"
            : "fa-regular";

        const directionURL =
            "https://www.google.com/maps/dir/?api=1&destination=" +
            encodeURIComponent(place.lat + "," + place.lon);

        return `
            <article class="place-card">

                <div class="place-type">
                    <i class="fa-solid fa-location-dot"></i>
                    ${escapeHTML(place.type)}
                </div>

                <h4>${escapeHTML(place.name)}</h4>

                <p>${escapeHTML(place.address)}</p>

                <div class="place-actions">

                    <button
                        type="button"
                        data-action="view"
                        data-id="${escapeHTML(place.id)}">

                        <i class="fa-solid fa-map-pin"></i>
                        View
                    </button>

                    <button
                        type="button"
                        data-action="favorite"
                        data-id="${escapeHTML(place.id)}">

                        <i class="${favoriteIcon} fa-heart"></i>
                        ${isFavorite ? "Saved" : "Favorite"}
                    </button>

                    <a
                        class="direction-btn"
                        href="${directionURL}"
                        target="_blank"
                        rel="noopener noreferrer">

                        <i class="fa-solid fa-route"></i>
                        Get Directions
                    </a>

                </div>

            </article>
        `;
    }).join("");
}


// -------------------- VIEW BUTTON --------------------

function viewPlace(id) {
    const place = currentPlaces.find(item =>
        String(item.id) === String(id)
    );

    if (!place) return;

    focusPlace(place);
    showToast("Showing " + place.name);
}


// -------------------- FAVORITES --------------------

function toggleFavorite(id) {
    const place = currentPlaces.find(item =>
        String(item.id) === String(id)
    );

    if (!place) return;

    let favorites = getFavorites();

    const index = favorites.findIndex(item =>
        String(item.id) === String(place.id)
    );

    if (index >= 0) {
        favorites.splice(index, 1);
        showToast("Removed from favorites.");
    } else {
        favorites.unshift({
            id: place.id,
            name: place.name,
            type: place.type,
            address: place.address,
            lat: place.lat,
            lon: place.lon
        });

        if (typeof savePlace === "function") {
            savePlace(
                place.name,
                place.address,
                place.type,
                place.lat,
                place.lon
            ).catch(error =>
                console.error("Supabase favorite save failed:", error)
            );
        }

        showToast("Added to favorites!");
    }

    writeStorage(FAVORITES_KEY, favorites);

    if (currentView === "favorites") {
        renderFavorites();
    } else {
        renderPlaces(currentPlaces);
    }
}


function renderFavorites() {
    const favorites = getFavorites();

    currentPlaces = favorites;

    resultsTitle.textContent = "My Favorites";
    resultsSubtitle.textContent = "Your saved places";

    clearMarkers();

    favorites.forEach(addMarker);

    renderPlaces(favorites);
}


// -------------------- SEARCH HISTORY --------------------

async function renderHistory() {
    let history = getHistory();

    if (typeof getSearchHistory === "function") {
        try {
            const onlineHistory = await getSearchHistory();

            const converted = (onlineHistory || []).map(item => ({
                query: item.search_query,
                date: item.created_at
                    ? new Date(item.created_at).toLocaleString()
                    : ""
            }));

            const combined = [...converted, ...history];
            const seen = new Set();

            history = combined.filter(item => {
                const key = String(item.query || "").toLowerCase();

                if (!key || seen.has(key)) return false;

                seen.add(key);
                return true;
            }).slice(0, 50);

        } catch (error) {
            console.error("Could not load Supabase history:", error);
        }
    }

    resultsTitle.textContent = "Search History";
    resultsSubtitle.textContent = "Your recent searches";
    resultCount.textContent = history.length + " Searches";

    if (!history.length) {
        showEmpty("Your search history is empty.");
        return;
    }

    resultsList.innerHTML = history.map(item => `
        <article class="place-card">

            <div class="place-type">
                <i class="fa-solid fa-clock"></i>
                Recent Search
            </div>

            <h4>${escapeHTML(item.query)}</h4>

            <p>${escapeHTML(item.date)}</p>

            <div class="place-actions">

                <button
                    type="button"
                    data-action="history-search"
                    data-query="${escapeHTML(item.query)}">

                    <i class="fa-solid fa-magnifying-glass"></i>
                    Search Again
                </button>

            </div>

        </article>
    `).join("");
}


// -------------------- DIRECTIONS --------------------

function openDirections(lat, lon) {
    if (!Number.isFinite(Number(lat)) ||
        !Number.isFinite(Number(lon))) {
        showToast("Destination coordinates are unavailable.");
        return;
    }

    const url =
        "https://www.google.com/maps/dir/?api=1&destination=" +
        encodeURIComponent(lat + "," + lon);

    window.open(url, "_blank", "noopener,noreferrer");
}


// -------------------- MY LOCATION --------------------

function locateUser() {
    if (!navigator.geolocation) {
        showToast("Geolocation is not supported.");
        return;
    }

    showToast("Getting your location...");

    navigator.geolocation.getCurrentPosition(
        position => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;

            const place = {
                id: "my-location",
                name: "My Current Location",
                type: "Your Location",
                address: "Current device location",
                lat,
                lon
            };

            clearMarkers();
            addMarker(place);

            currentPlaces = [place];

            map.setView([lat, lon], 15);

            resultsTitle.textContent = "My Location";
            resultsSubtitle.textContent = "Current device location";

            renderPlaces(currentPlaces);

            showToast("Your location found!");
        },

        error => {
            console.error(error);

            if (error.code === 1) {
                showToast("Please allow location permission.");
            } else {
                showToast("Unable to get location.");
            }
        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 30000
        }
    );
}


// -------------------- VIEW NAVIGATION --------------------

function switchView(view) {
    currentView = view;

    document.querySelectorAll("[data-view]").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.view === view
        );
    });

    if (view === "map") {
        pageTitle.textContent = "Explore Map";
        pageDescription.textContent = "Discover places around you";

        resultsTitle.textContent = "Discover Nearby";
        resultsSubtitle.textContent = "Search for locations or categories";

        if (currentPlaces.length) {
            renderPlaces(currentPlaces);
        } else {
            showEmpty("Search for a location to get started.");
        }

        setTimeout(() => map.invalidateSize(), 150);
    }

    if (view === "favorites") {
        pageTitle.textContent = "Favorites";
        pageDescription.textContent = "Your saved places";

        renderFavorites();

        setTimeout(() => map.invalidateSize(), 150);
    }

    if (view === "history") {
        pageTitle.textContent = "Search History";
        pageDescription.textContent = "Your recent location searches";

        renderHistory();
    }
}


// -------------------- EVENT LISTENERS --------------------

searchBtn.addEventListener("click", () => {
    searchLocation(searchInput.value);
});

searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        searchLocation(searchInput.value);
    }
});


// Category buttons
document.querySelectorAll(".category-btn").forEach(button => {
    button.addEventListener("click", () => {

        document.querySelectorAll(".category-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        searchNearby(button.dataset.type);
    });
});


// Sidebar navigation
document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
        switchView(button.dataset.view);
    });
});


// Results action buttons
resultsList.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (action === "view") {
        viewPlace(id);
    }

    if (action === "favorite") {
        toggleFavorite(id);
    }

    if (action === "history-search") {
        const query = button.dataset.query;

        if (query) {
            searchInput.value = query;
            switchView("map");
            searchLocation(query);
        }
    }
});


// Current location
locateBtn.addEventListener("click", locateUser);


// Refresh map
refreshBtn.addEventListener("click", () => {
    map.invalidateSize();
    showToast("Map refreshed.");
});


// Clear search history
clearHistoryBtn.addEventListener("click", () => {
    if (!confirm("Are you sure you want to clear your search history?")) {
        return;
    }

    writeStorage(HISTORY_KEY, []);

    showToast("Search history cleared.");

    if (currentView === "history") {
        renderHistory();
    }
});


// -------------------- STARTUP --------------------

setTimeout(() => {
    map.invalidateSize();
}, 300);

console.log("SmartFind is ready!");
