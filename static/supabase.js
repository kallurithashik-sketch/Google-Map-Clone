
const SUPABASE_URL = "https://kzgamwoeqjrinbiaujgj.supabase.co"

const SUPABASE_KEY = "sb_publishable_mWXIy8taImczDA41GgBziQ_KysAE0Zu";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// Save search history
async function saveSearch(searchQuery, placeName = null, latitude = null, longitude = null) {
    const { data, error } = await supabaseClient
        .from("search_history")
        .insert([{
            search_query: searchQuery,
            place_name: placeName,
            latitude: latitude,
            longitude: longitude
        }]);

    if (error) {
        console.error("Search save error:", error.message);
        return false;
    }

    console.log("Search saved successfully!");
    return true;
}

// Get search history
async function getSearchHistory() {
    const { data, error } = await supabaseClient
        .from("search_history")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("History error:", error.message);
        return [];
    }

    return data;
}

// Save favourite place
async function savePlace(placeName, address = "", category = "", latitude = null, longitude = null) {
    const { data, error } = await supabaseClient
        .from("saved_places")
        .insert([{
            place_name: placeName,
            address: address,
            category: category,
            latitude: latitude,
            longitude: longitude
        }]);

    if (error) {
        console.error("Save place error:", error.message);
        return false;
    }

    console.log("Place saved successfully!");
    return true;
}

// Get favourite places
async function getSavedPlaces() {
    const { data, error } = await supabaseClient
        .from("saved_places")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Saved places error:", error.message);
        return [];
    }

    return data;
}

console.log("SmartFind Supabase connected!");
