const BASE_URL = "https://api.openweathermap.org/data/2.5";
const API_KEY = CONFIG.API_KEY;

const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const errorBox = document.getElementById("error");
const loader = document.getElementById("loader");
const currentEl = document.getElementById("current");
const forecastEl = document.getElementById("forecast");
const searchButton = form.querySelector("button");

// ---------- Event listeners ----------

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const city = input.value.trim();
  const validationError = validateCity(city);

  if (validationError) {
    showError(validationError);
    return;
  }

  await loadWeather(city);
});

// ---------- Validation ----------

function validateCity(city) {
  if (!city) return "Please enter a city name.";
  if (city.length < 2) return "City name must be at least 2 characters.";
  if (city.length > 60) return "City name is too long.";
  if (!/^[\p{L}\s\-'.,]+$/u.test(city)) {
    return "City names can only contain letters, spaces, hyphens, apostrophes, periods, and commas.";
  }
  return null;
}

// ---------- Data fetching (async/await) ----------

async function loadWeather(city) {
  setLoading(true);
  clearError();

  try {
    const query = `q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`;

    // Fetch current weather and forecast in parallel
    const [current, forecast] = await Promise.all([
      fetchJSON(`${BASE_URL}/weather?${query}`),
      fetchJSON(`${BASE_URL}/forecast?${query}`),
    ]);

    renderCurrent(current);
    renderForecast(forecast.list);
  } catch (error) {
    clearWeather();
    showError(error.message);
  } finally {
    setLoading(false);
  }
}

async function fetchJSON(url) {
  let response;

  try {
    response = await fetch(url);
  } catch {
    throw new Error("Network error. Please check your internet connection.");
  }

  if (!response.ok) {
    const messages = {
      401: "Invalid API key. Check js/config.js.",
      404: "City not found. Try another name.",
      429: "Too many requests. Please wait a moment and try again.",
    };
    throw new Error(messages[response.status] || `Request failed (status ${response.status}).`);
  }

  return response.json();
}

// ---------- Data processing ----------

// The free forecast API returns 3-hour steps. Group them by day,
// take the min/max temperatures, and use the entry closest to noon as the icon.
function pickDailyForecasts(list) {
  const today = new Date().toDateString();
  const groups = new Map();

  for (const item of list) {
    const key = new Date(item.dt * 1000).toDateString();
    if (key === today) continue;

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  return [...groups.values()].map((items) => {
    const noon = items.reduce((best, item) => {
      const hour = new Date(item.dt * 1000).getHours();
      const bestHour = new Date(best.dt * 1000).getHours();
      return Math.abs(hour - 12) < Math.abs(bestHour - 12) ? item : best;
    });

    return {
      dt: noon.dt,
      weather: noon.weather,
      temp_max: Math.max(...items.map((i) => i.main.temp_max)),
      temp_min: Math.min(...items.map((i) => i.main.temp_min)),
    };
  });
}

// ---------- DOM rendering ----------

function createEl(tag, className = "", text = "") {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function createIcon(code, altText) {
  const img = createEl("img", "icon");
  img.src = `https://openweathermap.org/img/wn/${code}@2x.png`;
  img.alt = altText;
  return img;
}

function renderCurrent(data) {
  const weather = data.weather[0];

  const info = createEl("div");
  info.append(
    createEl("h2", "", `${data.name}, ${data.sys.country}`),
    createEl("p", "temp", `${Math.round(data.main.temp)}°C`),
    createEl("p", "description", weather.description),
    createEl(
      "p",
      "details",
      `Feels like ${Math.round(data.main.feels_like)}°C · Humidity ${data.main.humidity}% · Wind ${data.wind.speed} m/s`
    )
  );

  const card = createEl("div", "card current-card");
  card.append(createIcon(weather.icon, weather.description), info);

  currentEl.replaceChildren(card);
}

function renderForecast(list) {
  const days = pickDailyForecasts(list).slice(0, 5);

  const cards = days.map((day) => {
    const card = createEl("div", "card forecast-card");
    card.append(
      createEl("p", "day", formatDay(day.dt)),
      createIcon(day.weather[0].icon, day.weather[0].description),
      createEl("p", "temp", `${Math.round(day.temp_max)}° / ${Math.round(day.temp_min)}°`),
      createEl("p", "description", day.weather[0].main)
    );
    return card;
  });

  forecastEl.replaceChildren(...cards);
}

function formatDay(unixSeconds) {
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// ---------- UI state helpers ----------

function setLoading(isLoading) {
  loader.hidden = !isLoading;
  searchButton.disabled = isLoading;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.textContent = "";
  errorBox.hidden = true;
}

function clearWeather() {
  currentEl.replaceChildren();
  forecastEl.replaceChildren();
}