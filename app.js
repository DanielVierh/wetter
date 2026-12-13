const ak = "253hee991ed415gi809d9978e3885h7h";
let temp = 0;
let cityList = [];
let ky = "";
let address = "";
let timezoneName = "UTC";
let iconVal;
let iconValRaw;
let isCurrentLocation = false;
let open_current_Location_requested = false;
let uvIndexisCritical = false;
let uvIndexIsCriticalUntil = "";
let weatherType = "opt_weather";
let mainData = [];
let currentWeatherSummary = null;
let meineKarte = L.map("karte").setView([51.16229, 6.462739], 2);
let airQualityInfoboxIsVisible = false;
let alertInfoboxIsVisible = false;
let showAlert = 0;
let settingsAreVisible = false;
let windDeg = 0;
let sunrise;
let next_sunrise;
let sunset;
let sunEvent = "";
let sunriseRaw;
let sunsetRaw;

let weatherSettings = {
  appeareanceMode: "",
};

// Letzte Forecast-Daten für erneute Berechnung der Druck-Tendenz
let lastForecastDataForPressure = null;
// Letzte Forecast-Daten für Sichtweiten-Auswertung
let lastForecastDataForVisibility = null;

function renderPressureFromData(data) {
  try {
    const pressure =
      data.current && data.current.pressure ? data.current.pressure : null; // hPa
    const outpPressureElem = document.getElementById("outpPressure");
    const outpPressureTrendElem = document.getElementById("outpPressureTrend");
    if (outpPressureElem && pressure !== null) {
      outpPressureElem.innerHTML = `${pressure} hPa`;
    }

    const sel = document.getElementById("pressureWindowSelect");
    let trendHours = 3;
    if (sel) {
      const v = parseInt(sel.value, 10);
      if (Number.isFinite(v) && v > 0) trendHours = v;
    }

    const pressures = (data.hourly || [])
      .map((h) => h.pressure)
      .filter(Boolean);
    let pressureTrendText = "Keine Tendenz";
    if (pressures.length >= 2) {
      const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
      const lastN = pressures.slice(0, trendHours);
      let prevN = [];
      if (pressures.length >= trendHours * 2) {
        prevN = pressures.slice(trendHours, trendHours * 2);
      } else {
        prevN = pressures.slice(trendHours);
      }
      const latestAvg = lastN.length > 0 ? avg(lastN) : null;
      const prevAvg = prevN.length > 0 ? avg(prevN) : null;
      if (latestAvg !== null && prevAvg !== null) {
        const delta = latestAvg - prevAvg; // hPa over trendHours
        const deltaRounded = delta.toFixed(1);
        let trendLabel = "stabil";
        if (delta <= -2) trendLabel = "stark fallend";
        else if (delta > -2 && delta <= -0.5) trendLabel = "fallend";
        else if (delta > -0.5 && delta < 0.5) trendLabel = "stabil";
        else if (delta >= 0.5 && delta < 2) trendLabel = "steigend";
        else if (delta >= 2) trendLabel = "stark steigend";
        const arrow = delta > 0 ? "↑" : delta < 0 ? "↓" : "→";
        pressureTrendText = `Tendenz: ${trendLabel} ${arrow} (Δ ${deltaRounded} hPa / ${trendHours}h)`;
      }
    }
    if (outpPressureTrendElem) {
      outpPressureTrendElem.innerHTML = pressureTrendText;
    }
  } catch (err) {
    console.error("Druck-Auswertung Fehler:", err);
  }
}

function renderVisibilityFromData(data) {
  try {
    const visCurrent =
      data.current && data.current.visibility ? data.current.visibility : null; // in meters
    const outpVisElem = document.getElementById("outpVisibility");
    const outpVisTrendElem = document.getElementById("outpVisibilityTrend");
    if (outpVisElem && visCurrent !== null) {
      // display in km if >=1000m
      if (visCurrent >= 1000) {
        outpVisElem.innerHTML = `${(visCurrent / 1000).toFixed(1)} km`;
      } else {
        outpVisElem.innerHTML = `${visCurrent} m`;
      }
    }

    const sel = document.getElementById("visibilityWindowSelect");
    let trendHours = 3;
    if (sel) {
      const v = parseInt(sel.value, 10);
      if (Number.isFinite(v) && v > 0) trendHours = v;
    }

    const visValues = (data.hourly || [])
      .map((h) => (h.visibility !== undefined ? h.visibility : null))
      .filter((v) => v !== null);

    let visTrendText = "Keine Tendenz";
    if (visValues.length >= 2) {
      const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
      const lastN = visValues.slice(0, trendHours);
      let prevN = [];
      if (visValues.length >= trendHours * 2) {
        prevN = visValues.slice(trendHours, trendHours * 2);
      } else {
        prevN = visValues.slice(trendHours);
      }
      const latestAvg = lastN.length > 0 ? avg(lastN) : null;
      const prevAvg = prevN.length > 0 ? avg(prevN) : null;
      if (latestAvg !== null && prevAvg !== null) {
        const delta = latestAvg - prevAvg; // meters over trendHours
        const deltaRounded =
          delta >= 1000 || delta <= -1000
            ? (delta / 1000).toFixed(2) + " km"
            : Math.round(delta) + " m";
        let trendLabel = "stabil";
        // thresholds in meters
        if (delta <= -500) trendLabel = "stark abnehmend";
        else if (delta > -500 && delta <= -100) trendLabel = "abnehmend";
        else if (delta > -100 && delta < 100) trendLabel = "stabil";
        else if (delta >= 100 && delta < 500) trendLabel = "zunehmend";
        else if (delta >= 500) trendLabel = "stark zunehmend";
        const arrow = delta > 0 ? "↑" : delta < 0 ? "↓" : "→";
        visTrendText = `Tendenz: ${trendLabel} ${arrow} (Δ ${deltaRounded} / ${trendHours}h)`;
      }
    }
    if (outpVisTrendElem) {
      outpVisTrendElem.innerHTML = visTrendText;
    }
  } catch (err) {
    console.error("Sichtweiten-Auswertung Fehler:", err);
  }
}

// Recompute pressure trend when the user changes the window
document.addEventListener("DOMContentLoaded", () => {
  const sel = document.getElementById("pressureWindowSelect");
  if (sel) {
    sel.addEventListener("change", () => {
      if (lastForecastDataForPressure)
        renderPressureFromData(lastForecastDataForPressure);
    });
  }
  const visSel = document.getElementById("visibilityWindowSelect");
  if (visSel) {
    visSel.addEventListener("change", () => {
      if (lastForecastDataForVisibility)
        renderVisibilityFromData(lastForecastDataForVisibility);
    });
  }
});

class Address {
  constructor(name, display_name, lon, lat) {
    this.name = name;
    this.display_name = display_name;
    this.lon = lon;
    this.lat = lat;
  }
}

function getWeatherIconSrc(iconCode) {
  if (!iconCode) {
    return "";
  }

  return `assets/wetter_icons/${iconCode}.png`;
}

function getCityEntryName(cityEntry) {
  if (typeof cityEntry === "string") {
    return cityEntry;
  }

  if (cityEntry && typeof cityEntry === "object") {
    return cityEntry.name || cityEntry.city || cityEntry.address || "";
  }

  return "";
}

function normalizeCityEntry(cityEntry) {
  const cityName = getCityEntryName(cityEntry).trim();

  if (!cityName) {
    return null;
  }

  if (typeof cityEntry === "string") {
    return {
      name: cityName,
      lat: null,
      lon: null,
      preview: null,
    };
  }

  return {
    name: cityName,
    lat:
      cityEntry.lat === undefined || cityEntry.lat === null
        ? null
        : cityEntry.lat,
    lon:
      cityEntry.lon === undefined || cityEntry.lon === null
        ? null
        : cityEntry.lon,
    preview: cityEntry.preview ? { ...cityEntry.preview } : null,
  };
}

function normalizeCityList() {
  cityList = cityList
    .map((cityEntry) => normalizeCityEntry(cityEntry))
    .filter((cityEntry) => cityEntry !== null);
}

function findCityIndex(cityName) {
  return cityList.findIndex(
    (cityEntry) => getCityEntryName(cityEntry) === cityName,
  );
}

function getCoordinatesForCity(cityName) {
  return fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      cityName,
    )}`,
  )
    .then((response) => response.json())
    .then((data) => {
      if (!data || data.length === 0) {
        return null;
      }

      return {
        lat: parseFloat(data[0].lat),
        lon: parseFloat(data[0].lon),
        display_name: data[0].display_name,
        name: data[0].name || cityName,
      };
    });
}

function setCityPreview(cityName, previewData) {
  const cityIndex = findCityIndex(cityName);

  if (cityIndex === -1) {
    return;
  }

  cityList[cityIndex] = {
    ...cityList[cityIndex],
    preview: previewData,
    lat: previewData.lat ?? cityList[cityIndex].lat ?? null,
    lon: previewData.lon ?? cityList[cityIndex].lon ?? null,
  };
}

async function refreshSavedCityPreviews() {
  const previewCities = cityList.slice(0, 10);

  if (previewCities.length === 0) {
    return;
  }

  let hasUpdates = false;

  for (const cityEntry of previewCities) {
    try {
      const cityName = getCityEntryName(cityEntry);
      if (!cityName) {
        continue;
      }

      let lat = cityEntry.lat;
      let lon = cityEntry.lon;

      if (lat === null || lon === null) {
        const coordinates = await getCoordinatesForCity(cityName);
        if (!coordinates) {
          continue;
        }

        lat = coordinates.lat;
        lon = coordinates.lon;
      }

      const response = await fetch(
        `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&appid=${ky}&lang=de&units=metric`,
      );
      const data = await response.json();
      const previewData = {
        current: Math.round(data.current.temp),
        min: Math.round(data.daily[0].temp.min),
        max: Math.round(data.daily[0].temp.max),
        icon: data.current.weather[0].icon,
        description: data.current.weather[0].description,
        lat,
        lon,
        updatedAt: Date.now(),
      };

      setCityPreview(cityName, previewData);
      hasUpdates = true;
    } catch (error) {
      console.error(
        `Fehler beim Laden der Wettervorschau für ${getCityEntryName(cityEntry)}:`,
        error,
      );
    }
  }

  if (hasUpdates) {
    saveCity();
    showSavedCitys();
  }
}

//?####################################################################################################
//* ANCHOR - Button etc.
const currentLocationButton = document.getElementById("btnCurrLoc");
const weatherContainer = document.getElementById("weatherCard");
const cityContainer = document.getElementById("cityContainer");
const searchButton = document.getElementById("searchButton");
const searchField = document.getElementById("inpCityname");
const toasts = document.getElementById("toasts");
const progressValue_Temp = document.getElementById("progress_Temp");
const ortLabel = document.getElementById("outpOrt");
const typeSelect = document.getElementById("weatherForecastType");
const tempLabel = document.getElementById("outpTemp");
const outSun = document.getElementById("outSun");
const infoBtn = document.getElementById("infoBtn");
const detailContainer = document.getElementById("detailContainer");
const outpSmallCurrentTemp = document.getElementById("outpSmallTemp");
const alertContainer = document.getElementById("alertContainer");
const alertDetailContainer = document.getElementById("alertDetailContainer");
const btnAlert = document.getElementById("btnAlert");
const btnShowMoreAlerts = document.getElementById("btnShowMoreAlerts");
const outpAlertHeadline = document.getElementById("outpAlertHeadline");
const btnSettings = document.getElementById("btnSettings");
const settingWindow = document.getElementById("settingWindow");
const theBody = document.getElementById("theBody");
const settingsAppearance = document.getElementById("settingsAppearance");
const btnSaveSettings = document.getElementById("btnSaveSettings");
const btn_scroll_up = document.getElementById("btn_scroll_up");
const sun_event = document.getElementById("sun_event");
const btn_show_cityModal = document.getElementById("btn_show_cityModal");
const outputUVMaxIndex = document.getElementById("outputUVMaxIndex");
const outputDewPoint = document.getElementById("outputDewPoint");
const opt_dewPoint = document.getElementById("opt_dewPoint");
const lbl_outp_rain_sum = document.getElementById("lbl_outp_rain_sum");
const lbl_outp_average_temp_day = document.getElementById(
  "lbl_outp_average_temp_day",
);
const lbl_outp_average_temp_night = document.getElementById(
  "lbl_outp_average_temp_night",
);

const forecastCanvas = document.getElementById("forecastCanvas");
const forecastCanvasTooltip = document.getElementById("forecastCanvasTooltip");

const hourlyForecastCanvas = document.getElementById("hourlyForecastCanvas");
const hourlyForecastTooltip = document.getElementById("hourlyForecastTooltip");
const hourlyForecastChartScroll = document.getElementById(
  "hourlyForecastChartScroll",
);
const hourForecastContainer = document.querySelector(".hourForecastContainer");
const lbl_small_uv = document.getElementById("lbl_small_uv");

let lastWeeklyForecastSeries = null;
let lastWeeklyForecastLayout = null;

let lastHourlyForecastSeries = null;
let lastHourlyForecastLayout = null;

//?####################################################################################################
//* ANCHOR -  Load
window.onload = loadData();

window.addEventListener("resize", () => {
  if (lastWeeklyForecastSeries) {
    drawWeeklyForecastChart(lastWeeklyForecastSeries);
  }

  if (lastHourlyForecastSeries) {
    drawHourlyForecastChart(lastHourlyForecastSeries);
  }
});

//?####################################################################################################
//* ANCHOR -  Eingegebene Stadt suchen
function showWeather() {
  if (searchField.value.length > 1) {
    // Reset weatherForecastType to temp
    weatherForecastType.selectedIndex = 0;
    address = searchField.value;
    getAddressCoordinates(address);
    if (address.slice(-1) === " ") {
      address = address.trimEnd();
    }
    searchField.value = "";
  }
}

//?####################################################################################################
//* ANCHOR -  Wenn mit Enter gesucht wird
window.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    showWeather();
  }
});

//* ANCHOR -  Func to decode address in lat and lon -- call load map and requestWeatherForecast
//TODO - Suchvorschläge bei Suche anzeigen
//TODO - Allgemein soll es zukünfrig ein Objekt geben, welches aus Name, Lat, Lon besteht

async function getAddressCoordinates(address) {
  remove_all_forecast_details();
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        address,
      )}`,
    );
    const data = await response.json();
    if (data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);
      const display_name = data[0].display_name;
      console.log(data);
      address = data[0].name;
      ortLabel.innerHTML = address;

      const new_address = new Address(address, display_name, lon, lat);
      console.log(new_address);

      loadMap(lat, lon);
      requestWeatherForecast(lat, lon);

      setTimeout(() => {
        getAirPollutionInfo(lat, lon);
      }, 1500);
    } else {
      weatherContainer.style.display = "none";
      createNotification(
        "Der Ort konnte nicht gefunden werden :(",
        "alert",
        2000,
      );
      deleteSpinner();
      address = "";
      let index;
      for (let i = 0; i <= 7; i++) {
        index = `forecastBlock${i}`;
        document.getElementById(index).hidden = true;
      }
      for (let i = 0; i <= 24; i++) {
        index = `hourForecastBlock${i}`;
        document.getElementById(index).hidden = true;
      }
    }
  } catch (error) {
    console.error("Fehler beim Abrufen der Daten:", error);
  }
}

//* ANCHOR - Defined Windspeed
function set_wind_definition(windspeed) {
  if (windspeed <= 5) {
    document.getElementById("wind_title").innerHTML = "1 - leichter Luftzug";
  }

  if (windspeed >= 6 && windspeed <= 11) {
    document.getElementById("wind_title").innerHTML = "2 - leichte Brise";
  }

  if (windspeed >= 12 && windspeed <= 19) {
    document.getElementById("wind_title").innerHTML = "3 - schwacher Wind";
  }

  if (windspeed >= 20 && windspeed <= 28) {
    document.getElementById("wind_title").innerHTML = "4 - mäßiger Wind";
  }

  if (windspeed >= 29 && windspeed <= 38) {
    document.getElementById("wind_title").innerHTML = "5 - frischer Wind";
  }

  if (windspeed >= 39 && windspeed <= 49) {
    document.getElementById("wind_title").innerHTML = "6 - starker Wind";
  }

  if (windspeed >= 50 && windspeed <= 61) {
    document.getElementById("wind_title").innerHTML = "7 - steifer Wind";
  }

  if (windspeed >= 62 && windspeed <= 74) {
    document.getElementById("wind_title").innerHTML = "8 - stürmischer Wind";
    document.getElementById("wind_container").style.background =
      "linear-gradient(to bottom, transparent,yellow)";
  }

  if (windspeed >= 75 && windspeed <= 88) {
    document.getElementById("wind_title").innerHTML = "9 - Sturm";
    document.getElementById("wind_container").style.background =
      "linear-gradient(to top, transparent,orange)";
  }

  if (windspeed >= 89 && windspeed <= 102) {
    document.getElementById("wind_title").innerHTML = "10 - schwerer Sturm";
    document.getElementById("wind_container").style.background =
      "linear-gradient(to top, transparent,orange)";
  }

  if (windspeed >= 103 && windspeed <= 117) {
    document.getElementById("wind_title").innerHTML = "11 - orkanartiger Sturm";
    document.getElementById("wind_container").style.background =
      "linear-gradient(to top, transparent,red)";
  }

  if (windspeed >= 118) {
    document.getElementById("wind_title").innerHTML = "12 - Orkan";
    document.getElementById("wind_container").style.background =
      "linear-gradient(to top, transparent,red)";
  }
}

//?####################################################################################################
//* ANCHOR -  Open Streetmap

function loadMap(lat, lon) {
  // Initialisierung der Karte
  let mapPlace = {
    type: "Point",
    coordinates: [],
  };

  let mapOverViewCoord = [];
  mapPlace.coordinates.push(lon);
  mapPlace.coordinates.push(lat);
  mapOverViewCoord.push(lat);
  mapOverViewCoord.push(lon);

  try {
    meineKarte.remove(); // Bestehende Karte entfernen
  } catch {
    // ignore
  }
  meineKarte = L.map("karte").setView(mapOverViewCoord, 3); // Neue Karte erstellen

  // Basis-Karte
  const baseLayer = L.tileLayer(
    "https://{s}.tile.openstreetmap.de/tiles/osmde/{z}/{x}/{y}.png",
    {
      maxZoom: 19,
      attribution:
        '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  ).addTo(meineKarte);

  // Regenradar / Niederschlags-Overlay (OpenWeather Tile Layer)
  // Hinweis: Das ist ein Niederschlags-Layer (kein animiertes Radar).
  let precipitationLayer = null;
  if (ky && typeof ky === "string" && ky.length > 5) {
    precipitationLayer = L.tileLayer(
      `https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${ky}`,
      {
        maxZoom: 19,
        opacity: 1,
        attribution:
          'Weather data &copy; <a href="https://openweathermap.org/" target="_blank" rel="noopener noreferrer">OpenWeather</a>',
      },
    );

    // Default: an
    precipitationLayer.addTo(meineKarte);
  }

  // Layer Toggle
  const overlays = {};
  if (precipitationLayer) {
    overlays["Regenradar"] = precipitationLayer;
  }
  L.control
    .layers({ Karte: baseLayer }, overlays, { collapsed: true })
    .addTo(meineKarte);

  // Marker hinzufügen und Popup binden
  const city = document.getElementById("outpOrt").innerHTML;
  L.geoJSON(mapPlace).addTo(meineKarte).bindPopup(`${city}`);
}

function dcrK(val, offs) {
  let dcrStrng = "";
  for (const char of val) {
    if (char.match(/[a-zA-Z]/)) {
      const shiftedChar = String.fromCharCode(
        ((char.toLowerCase().charCodeAt(0) - "a".charCodeAt(0) - offs + 26) %
          26) +
          "a".charCodeAt(0),
      );
      if (char === char.toUpperCase()) {
        dcrStrng += shiftedChar.toUpperCase();
      } else {
        dcrStrng += shiftedChar;
      }
    } else {
      dcrStrng += char;
    }
  }
  return dcrStrng;
}

//?####################################################################################################
//* ANCHOR -  Forecast
//?####################################################################################################
function setWeatherEffect(weather) {
  const card = document.getElementById("weatherCard");
  const id = weather.id;
  let effect;

  if (id >= 200 && id <= 232) effect = "storm";
  else if (id >= 300 && id <= 321) effect = "rain";
  else if (id >= 500 && id <= 531) effect = "rain";
  else if (id >= 600 && id <= 622) effect = "snow";
  else if (id >= 700 && id <= 781) effect = "mist";
  else if (id === 800) effect = "clear";
  else if (id >= 801 && id <= 804) effect = "clouds";
  else {
    delete card.dataset.weather;
    delete card.dataset.timeOfDay;
    console.warn("Unbekannter Wettercode für Wettereffekt:", id);
    return;
  }

  card.dataset.weather = effect;
  card.dataset.timeOfDay = weather.icon.endsWith("n") ? "night" : "day";
}

function requestWeatherForecast(lat, lon) {
  loadSpinner();
  const apiLink = `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&appid=${ky}&lang=de&units=metric`;

  //* init

  fetch(apiLink)
    .then((response) => response.json())
    .then((data) => {
      console.log("ForecastData", data);
      let tempMin;
      let tempMax;
      let weatherIcon;
      let index;
      let hour;
      let weekDay;
      timezoneName = data.timezone || "UTC";
      const windgesch = data.current.wind_speed * 3.6;
      let imgSrc = getWeatherIconSrc(data.current.weather[0].icon);

      // * Stuff from weather request func
      deleteSpinner();
      temp = parseInt(data.current.temp);
      const currTEMP = parseInt(data.current.temp);
      initUpcountingTemp(temp);
      weatherContainer.style.display = "flex";
      document.getElementById("errorLeiste").hidden = true;
      document.getElementById("btnAddCity").hidden = false;

      document.getElementById("outpTemp").innerHTML = `🌡`;

      iconValRaw = data.current.weather[0].icon;
      iconVal = iconValRaw.slice(-1);
      setWeatherEffect(data.current.weather[0]);

      currentWeatherSummary = {
        current: currTEMP,
        min: Math.round(data.daily[0].temp.min),
        max: Math.round(data.daily[0].temp.max),
        icon: data.current.weather[0].icon,
        description: data.current.weather[0].description,
        lat,
        lon,
        updatedAt: Date.now(),
      };

      document.getElementById("weatherimg").src = imgSrc;
      document.getElementById("outpWeather").innerHTML =
        data.current.weather[0].description;
      document.getElementById("outpWind").innerHTML = `${windgesch.toFixed(
        0,
      )} Km/h`;
      set_wind_definition(windgesch.toFixed(0));

      //document.getElementById("outpAirQuali").innerHTML = 'Lade Werte ...';
      ausw(currTEMP);
      /////////////////////////////////////////
      //* Normal Stuff
      try {
        mainData = JSON.stringify(data);
      } catch (error) {
        console.log(error);
      }

      //?####################################################################################################
      //* ANCHOR -  Wetteralarm
      if (data.alerts) {
        showAlert = 0;
        let alertBody = data.alerts[showAlert].description;
        let alertEvent = data.alerts[showAlert].event;
        let alertStart = formatUnixDateTime(data.alerts[showAlert].start);
        let alertEnd = formatUnixDateTime(data.alerts[showAlert].end);
        let alertSender = data.alerts[showAlert].sender_name;

        const alertAmount = data.alerts.length;
        if (alertAmount > 1) {
          btnShowMoreAlerts.classList.add("active");
          outpAlertHeadline.innerHTML = "Wetterwarnung " + "1/" + alertAmount;
        } else {
          btnShowMoreAlerts.classList.remove("active");
          outpAlertHeadline.innerHTML = "Wetterwarnung " + "1/" + alertAmount;
        }

        //* Weiter Button
        btnShowMoreAlerts.addEventListener("click", () => {
          if (showAlert < alertAmount - 1) {
            showAlert++;
          } else {
            showAlert = 0;
          }
          alertBody = data.alerts[showAlert].description;
          alertEvent = data.alerts[showAlert].event;
          alertStart = formatUnixDateTime(data.alerts[showAlert].start);
          alertEnd = formatUnixDateTime(data.alerts[showAlert].end);
          alertSender = data.alerts[showAlert].sender_name;

          outpAlertHeadline.innerHTML =
            "Wetterwarnung " + (showAlert + 1) + "/" + alertAmount;
          document.getElementById("outpAlertTitle").innerHTML = alertEvent;
          document.getElementById("outpAlertMessage").innerHTML = alertBody;
          document.getElementById("outpAlertStart").innerHTML =
            "Start: " + alertStart;
          document.getElementById("outpAlertEnd").innerHTML =
            "Ende: " + alertEnd;
          document.getElementById("outpAlertSource").innerHTML =
            "Quelle: " + alertSender;
        });

        alertContainer.classList.add("active");
        alertDetailContainer.classList.remove("active");
        alertInfoboxIsVisible = false;

        document.getElementById("outpAlertTitle").innerHTML = alertEvent;
        document.getElementById("outpAlertMessage").innerHTML = alertBody;
        document.getElementById("outpAlertStart").innerHTML =
          "Start: " + alertStart;
        document.getElementById("outpAlertEnd").innerHTML = "Ende: " + alertEnd;
        document.getElementById("outpAlertSource").innerHTML =
          "Quelle: " + alertSender;
      } else {
        alertContainer.classList.remove("active");
      }

      //?####################################################################################################
      //* ANCHOR -  UV Index
      let uvIndex = data.current.uvi;
      let nextUVIndex = 0;
      let maxUvIndex = data.daily[0].uvi;

      //?####################################################################################################
      //* ANCHOR -  Windgeschwidigkeit und Richtung
      windDeg = data.current.wind_deg;
      document.getElementById("windDirect").style.transform =
        `rotate(${windDeg}deg)`;

      //?####################################################################################################
      //* ANCHOR -  Taupunkt und Feuchtigkeit
      const dewPoint = data.current.dew_point;
      const humidity = data.current.humidity;
      let sultry = "";

      if (temp > 20 && dewPoint > 16) {
        sultry = "Feuchtwarme Luft";
      } else {
        sultry = "";
      }

      document.getElementById("outpHumidity").innerHTML =
        `${humidity}% <br/><br/> <hr> <span class="mini-headline">Taupunkt</span> <br/> <br/>${dewPoint}°C<br/><span class="sultry">${sultry}</span>`;

      // ################################################################
      // Luftdruck: aktuellen Wert anzeigen und 3-Stunden-Tendenz auswerten
      // ################################################################
      // store data and render pressure + visibility trends via helper (reads selected window)
      lastForecastDataForPressure = data;
      lastForecastDataForVisibility = data;
      renderPressureFromData(data);
      renderVisibilityFromData(data);

      //?####################################################################################################
      //* ANCHOR -  Sonnen auf - untergang
      //* Sonnenaufgang roh für Sonnenstand
      sunriseRaw = intTimeConvert(data.current.sunrise);
      next_sunrise = intTimeConvert(data.daily[1].sunrise);
      sunsetRaw = intTimeConvert(data.current.sunset);
      // Für Anzeige Auf-Untergang
      sunrise = rawDatetime_in_Time(data.current.sunrise);
      sunset = rawDatetime_in_Time(data.current.sunset);
      outSun.innerHTML =
        `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="yellow" class="bi bi-sunrise-fill" viewBox="0 0 16 16">
            <path d="M7.646 1.146a.5.5 0 0 1 .708 0l1.5 1.5a.5.5 0 0 1-.708.708L8.5 2.707V4.5a.5.5 0 0 1-1 0V2.707l-.646.647a.5.5 0 1 1-.708-.708zM2.343 4.343a.5.5 0 0 1 .707 0l1.414 1.414a.5.5 0 0 1-.707.707L2.343 5.05a.5.5 0 0 1 0-.707m11.314 0a.5.5 0 0 1 0 .707l-1.414 1.414a.5.5 0 1 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0M11.709 11.5a4 4 0 1 0-7.418 0H.5a.5.5 0 0 0 0 1h15a.5.5 0 0 0 0-1h-3.79zM0 10a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2A.5.5 0 0 1 0 10m13 0a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5"/>
          </svg>` +
        sunrise +
        ` | <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="orange" class="bi bi-sunset-fill" viewBox="0 0 16 16">
          <path d="M7.646 4.854a.5.5 0 0 0 .708 0l1.5-1.5a.5.5 0 0 0-.708-.708l-.646.647V1.5a.5.5 0 0 0-1 0v1.793l-.646-.647a.5.5 0 1 0-.708.708zm-5.303-.51a.5.5 0 0 1 .707 0l1.414 1.413a.5.5 0 0 1-.707.707L2.343 5.05a.5.5 0 0 1 0-.707zm11.314 0a.5.5 0 0 1 0 .706l-1.414 1.414a.5.5 0 1 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0zM11.709 11.5a4 4 0 1 0-7.418 0H.5a.5.5 0 0 0 0 1h15a.5.5 0 0 0 0-1h-3.79zM0 10a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2A.5.5 0 0 1 0 10m13 0a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5"/>
        </svg> ` +
        sunset;

      //* ANCHOR -  Akt. Ortsdatum & Zeit
      const dateTimeNowRaw = intTimeConvert(data.current.dt);
      const dateTimeNow_Day = formatUnixInTimezone(data.current.dt, {
        day: "2-digit",
      });
      const dateTimeNow_Month = formatUnixInTimezone(data.current.dt, {
        month: "2-digit",
      });
      const dateTimeNow_TIME = formatUnixInTimezone(data.current.dt, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      const dateTimeNow_Hour = splitVal(dateTimeNow_TIME + "", ":", 0);
      const dateTimeNow_Minute = splitVal(dateTimeNow_TIME + "", ":", 1);
      document.getElementById("outCurrDatetime").innerHTML =
        `${dateTimeNow_Day}.${dateTimeNow_Month} | ${dateTimeNow_Hour}:${dateTimeNow_Minute}`;

      //?####################################################################################################
      //* ANCHOR -  Sonnenstand ermitteln
      let isAfterSunset = false;
      let isAfterSunrise = false;
      let isBeforeSunrise = false;
      let isBeforeSunset = false; // Wird noch nicht benutzt. Mal gucken...

      if (dateTimeNowRaw > sunsetRaw) {
        isAfterSunset = true;
      }
      if (dateTimeNowRaw > sunriseRaw) {
        isAfterSunrise = true;
      }
      if (dateTimeNowRaw < sunriseRaw) {
        isBeforeSunrise = true;
      }
      if (dateTimeNowRaw < sunsetRaw) {
        isBeforeSunset = true;
      }
      if (
        isAfterSunrise === true &&
        isAfterSunset === true &&
        isBeforeSunrise == false
      ) {
        // ? Abends vor Mitternacht
        sunEvent = "evening"; //* For func calc_time_to_next_sunevent
        const styleElem = document.head.appendChild(
          document.createElement("style"),
        );
        styleElem.innerHTML =
          "#sunstand:after {left: 95px; top: 0px; background-Color: transparent;}";
      } else if (
        isAfterSunrise === false &&
        isAfterSunset === false &&
        isBeforeSunrise == true
      ) {
        // ? Nachts nach Mitternacht
        sunEvent = "night"; //* For func calc_time_to_next_sunevent
        const styleElem = document.head.appendChild(
          document.createElement("style"),
        );
        styleElem.innerHTML =
          "#sunstand:after {left: -15px; top: -3px; background-Color: transparent;}";
      } else {
        // ? Tagsüber
        sunEvent = "day"; //* For func calc_time_to_next_sunevent
        const todayTimeDiff = sunsetRaw - sunriseRaw;
        const currentTimeDiff = sunsetRaw - dateTimeNowRaw;
        const currentTimeProzentDiff = (currentTimeDiff * 100) / todayTimeDiff;
        const currentTimeProzent = parseInt(100 - currentTimeProzentDiff);
        const styleElem = document.head.appendChild(
          document.createElement("style"),
        );
        styleElem.innerHTML = `#sunstand:after {left: ${
          currentTimeProzent - 5
        }px; top: -8px; background-Color: yellow;}`;
      }

      get_MoonData(data);

      get_RainData(data);

      //?####################################################################################################
      //* ANCHOR -  Von heute Min und Max Temp eintragen

      tempMin = parseInt(data.daily[0].temp.min);
      tempMax = parseInt(data.daily[0].temp.max);
      progressValue_Temp.max = 100;

      const todayTempDiff = parseInt(tempMax - tempMin);
      const currentTemp = parseInt(data.current.temp);
      const currentDiff = tempMax - currentTemp;
      let currentTempProzentdiff = (currentDiff * 100) / todayTempDiff;
      const currentTempProcent = 100 - currentTempProzentdiff;

      try {
        progressValue_Temp.value = currentTempProcent;
      } catch (error) {
        console.log(error);
      }
      let tempFeelsLike = parseInt(data.current.feels_like);
      document.getElementById("outp_MinTemp").innerHTML = `Min: ${tempMin}°C`;
      document.getElementById("outp_MaxTemp").innerHTML = `Max: ${tempMax}°C`;
      document.getElementById("outp_feltTemp").innerHTML =
        `Gefühlt: ${tempFeelsLike}°C`;
      outpSmallCurrentTemp.innerHTML = `${currentTemp}°C`;

      //?####################################################################################################
      //* ANCHOR -  Current UV Index
      document.getElementById("outUvIndx").innerHTML =
        `${inerpreteUvIndex(uvIndex)}`;
      lbl_small_uv.innerHTML = uvIndex;
      document.getElementById("outpMaxUvIndex").innerHTML =
        `Heute Max: ${maxUvIndex}`;

      //?####################################################################################################
      //* ANCHOR -  Forecast Stunden Felder einblenden
      for (let i = 0; i <= 24; i++) {
        index = `hourForecastBlock${i}`;
        document.getElementById(index).hidden = false;

        temp = parseInt(data.hourly[i].temp);
        weatherIcon = data.hourly[i].weather[0].icon;
        hour = formatHourLabel(data.hourly[i].dt);

        nextUVIndex = data.hourly[i].uvi;

        if (uvIndexisCritical === true && nextUVIndex < 3) {
          uvIndexisCritical = false;
          uvIndexIsCriticalUntil = hour;
          document.getElementById("outUvIndx").innerHTML =
            document.getElementById("outUvIndx").innerHTML +
            ` bis ${uvIndexIsCriticalUntil}`;
        }

        index = `hourOutp${i}`;
        document.getElementById(index).innerHTML = hour;
        index = `hourOutpPlus${i}`;
        document.getElementById(index).innerHTML = `${temp}°C`;
        document.getElementById(index).style.color = "white";
        imgSrc = getWeatherIconSrc(weatherIcon);
        index = `hourForecastImg${i}`;
        document.getElementById(index).src = imgSrc;
      }

      renderHourlyForecastChartFromForecast(data);

      //?####################################################################################################
      //* ANCHOR -  Vorausgestellte For Schleife um die absolute tiefst und höchst temp der kommenden 5 Tage zu ermitteln
      const real_temp = Math.round(data.current.temp, 0);
      let deepestTemp = real_temp - 50;
      let highestTemp = real_temp;

      for (let i = 0; i <= 6; i++) {
        const compareDeepestTemp = parseInt(data.daily[i + 1].temp.min);
        const compareHighestTemp = parseInt(data.daily[i + 1].temp.max);
        if (compareDeepestTemp > deepestTemp) {
          deepestTemp = compareDeepestTemp;
        }
        if (compareHighestTemp < highestTemp) {
          highestTemp = compareHighestTemp;
        }
      }

      //?####################################################################################################
      //* ANCHOR -  Forecast Tage Felder mit Inhalt befüllen
      let average_temp_day = 0;
      let average_temp_night = 0;
      let rain_sum = 0;

      for (let i = 0; i <= 6; i++) {
        index = `forecastBlock${i}`;
        //* ANCHOR -  Checkt, ob es morgen wärmer oder kühler wird
        if (i === 0) {
          const tempDiffToday_Tomorrow = (
            data.daily[i + 1].temp.max - data.daily[i].temp.max
          ).toFixed(1);
          const lblTempDiff = document.getElementById("outpTempDiff");
          const maxTomorrow = data.daily[i + 1].temp.max;
          //* accumulate rain
          if (data.daily[i + 1].rain !== undefined) {
            rain_sum += data.daily[i + 1].rain;
          }
          //* accumulate temp day
          average_temp_day += data.daily[i + 1].temp.max;
          //* accumulate temp night
          average_temp_night += parseFloat(data.daily[i + 1].temp.night);
          //const tomorrowWeatherTrend = data.daily[i + 1].weather[0].description;
          let tomorrowWeatherTrend = "";
          if (tempDiffToday_Tomorrow >= 1) {
            lblTempDiff.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-thermometer-half" viewBox="0 0 16 16">
  <path d="M9.5 12.5a1.5 1.5 0 1 1-2-1.415V6.5a.5.5 0 0 1 1 0v4.585a1.5 1.5 0 0 1 1 1.415"/>
  <path d="M5.5 2.5a2.5 2.5 0 0 1 5 0v7.55a3.5 3.5 0 1 1-5 0zM8 1a1.5 1.5 0 0 0-1.5 1.5v7.987l-.167.15a2.5 2.5 0 1 0 3.333 0l-.166-.15V2.5A1.5 1.5 0 0 0 8 1"/>
</svg> Morgen wird es ca. ${parseInt(
              tempDiffToday_Tomorrow,
            )}°C wärmer, mit einer maximalen Temperatur von ${parseInt(
              maxTomorrow,
            )}°C`;
          } else if (tempDiffToday_Tomorrow <= -1) {
            lblTempDiff.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-thermometer-half" viewBox="0 0 16 16">
  <path d="M9.5 12.5a1.5 1.5 0 1 1-2-1.415V6.5a.5.5 0 0 1 1 0v4.585a1.5 1.5 0 0 1 1 1.415"/>
  <path d="M5.5 2.5a2.5 2.5 0 0 1 5 0v7.55a3.5 3.5 0 1 1-5 0zM8 1a1.5 1.5 0 0 0-1.5 1.5v7.987l-.167.15a2.5 2.5 0 1 0 3.333 0l-.166-.15V2.5A1.5 1.5 0 0 0 8 1"/>
</svg> Morgen kühlt es um ${parseInt(
              tempDiffToday_Tomorrow,
            )}°C, auf eine maximale Temperatur von ${parseInt(
              maxTomorrow,
            )}°C ab.`;
          } else {
            lblTempDiff.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-thermometer-half" viewBox="0 0 16 16">
  <path d="M9.5 12.5a1.5 1.5 0 1 1-2-1.415V6.5a.5.5 0 0 1 1 0v4.585a1.5 1.5 0 0 1 1 1.415"/>
  <path d="M5.5 2.5a2.5 2.5 0 0 1 5 0v7.55a3.5 3.5 0 1 1-5 0zM8 1a1.5 1.5 0 0 0-1.5 1.5v7.987l-.167.15a2.5 2.5 0 1 0 3.333 0l-.166-.15V2.5A1.5 1.5 0 0 0 8 1"/>
</svg> Die Temperatur bleibt morgen stabil. Die maximale Temperatur wird in etwa ${parseInt(
              maxTomorrow,
            )}°C betragen.`;
          }
        } else {
          //* accumulate rain
          if (data.daily[i + 1].rain !== undefined) {
            rain_sum += data.daily[i + 1].rain;
          }
          //* accumulate temp day
          average_temp_day += data.daily[i + 1].temp.max;
          //* accumulate temp night
          average_temp_night += parseFloat(data.daily[i + 1].temp.night);
        }

        document.getElementById(index).hidden = false;

        tempMin = parseInt(data.daily[i + 1].temp.min);
        tempMax = parseInt(data.daily[i + 1].temp.max);

        const margin_Bottom = deepestTemp + tempMin;
        const margin_Top = highestTemp - tempMax;

        //?####################################################################################################
        //* ANCHOR -  erzeugt Balken für Temperatur
        const balken = document.getElementById(`tempDay${i}`);
        balken.style.height = `${tempMax + 20}px`;
        balken.style.marginBottom = `${margin_Bottom}px`;
        balken.style.marginTop = `${margin_Top}px`;

        weatherIcon = data.daily[i + 1].weather[0].icon;
        weekDay = formatUnixInTimezone(data.daily[i + 1].dt, {
          weekday: "short",
        });

        const date_day = formatUnixInTimezone(data.daily[i + 1].dt, {
          day: "2-digit",
        });

        index = `outDayDate${i}`;
        document.getElementById(index).innerHTML = `${date_day}.`;
        index = `outpDay${i}`;
        document.getElementById(index).innerHTML = weekDay;
        index = `outpDayPlus${i}`;
        const viewport_width = window.innerWidth;
        if (viewport_width > 600) {
          document.getElementById(index).innerHTML =
            `${tempMin}°C / ${tempMax}°C`;
        } else {
          document.getElementById(index).innerHTML =
            `${tempMin}°C-${tempMax}°C`;
        }
        imgSrc = getWeatherIconSrc(weatherIcon);
        index = `foreCastImg${i}`;
        document.getElementById(index).src = imgSrc;
      }

      lbl_outp_rain_sum.innerHTML = parseFloat(rain_sum).toFixed(2);
      lbl_outp_average_temp_day.innerHTML = Math.floor(average_temp_day / 7);
      lbl_outp_average_temp_night.innerHTML = Math.floor(
        average_temp_night / 7,
      );

      renderWeeklyForecastChartFromForecast(data);

      //?####################################################################################################
      //* ANCHOR -  Bei Geolocation
      //* Um mehrfachen Request zu vermeiden setTimeout
      if (isCurrentLocation === true) {
        isCurrentLocation = false;
        setTimeout(() => {
          open_current_Location_requested = false;
        }, 5000);
      }

      setTimeout(() => {
        loadMap(lat, lon);
      }, 2000);
    })
    .catch((error) => {
      console.log(`Forecast Err: ${error}`);
    });
}

//?####################################################################################################
// Weather Data functions
//?####################################################################################################
//* ANCHOR -  Mondphase
function get_MoonData(data) {
  const moonphaseToday = data.daily[0].moon_phase;
  const moonphaseTomorrow = data.daily[1].moon_phase;
  let moonPhaseTrend = "";
  if (moonphaseToday < moonphaseTomorrow) {
    moonPhaseTrend = "zunehmend";
  } else {
    moonPhaseTrend = "abnehmend";
  }

  // document.getElementById("outpMoonPhase").innerHTML = `${moonPhaseTrend}`
  document.getElementById("outpMoonRise").innerHTML = `${rawDatetime_in_Time(
    data.daily[0].moonrise,
  )}`;
  document.getElementById("outpMoonSet").innerHTML = `${rawDatetime_in_Time(
    data.daily[0].moonset,
  )}`;
}

//?####################################################################################################
// Rain
function get_RainData(data) {
  //###################################
  //* ANCHOR -  Regen
  let rain = 0;
  let snow = 0;
  let tomorrowRain = 0;
  let tomorrowSnow = 0;
  let today_uv_index = 0.0;
  let tomorrow_uv_index = 0.0;
  let tomorrow_dewPoint = 0;
  let tomorrow_temp = 0;

  try {
    today_uv_index = data.daily[0].uvi;
    tomorrow_uv_index = data.daily[1].uvi;

    if (today_uv_index < tomorrow_uv_index) {
      outputUVMaxIndex.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-brightness-high-fill" viewBox="0 0 16 16">
            <path d="M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M8 0a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 0m0 13a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 13m8-5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2a.5.5 0 0 1 .5.5M3 8a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2A.5.5 0 0 1 3 8m10.657-5.657a.5.5 0 0 1 0 .707l-1.414 1.415a.5.5 0 1 1-.707-.708l1.414-1.414a.5.5 0 0 1 .707 0m-9.193 9.193a.5.5 0 0 1 0 .707L3.05 13.657a.5.5 0 0 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0m9.193 2.121a.5.5 0 0 1-.707 0l-1.414-1.414a.5.5 0 0 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .707M4.464 4.465a.5.5 0 0 1-.707 0L2.343 3.05a.5.5 0 1 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .708"/>
          </svg> Der UV Index wird morgen stärker sein als heute. Maximalwert: ${tomorrow_uv_index}.`;
    } else {
      outputUVMaxIndex.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-brightness-high-fill" viewBox="0 0 16 16">
            <path d="M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M8 0a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 0m0 13a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 13m8-5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2a.5.5 0 0 1 .5.5M3 8a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2A.5.5 0 0 1 3 8m10.657-5.657a.5.5 0 0 1 0 .707l-1.414 1.415a.5.5 0 1 1-.707-.708l1.414-1.414a.5.5 0 0 1 .707 0m-9.193 9.193a.5.5 0 0 1 0 .707L3.05 13.657a.5.5 0 0 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0m9.193 2.121a.5.5 0 0 1-.707 0l-1.414-1.414a.5.5 0 0 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .707M4.464 4.465a.5.5 0 0 1-.707 0L2.343 3.05a.5.5 0 1 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .708"/>
          </svg> Morgen wird der UV Wert schwächer. Maximal: ${tomorrow_uv_index}.`;
    }
  } catch (error) {
    console.log(error);
  }
  try {
    tomorrow_dewPoint = data.daily[1].dew_point.toFixed(0);
    tomorrow_temp = data.daily[1].temp.eve.toFixed(0);
    if (tomorrow_dewPoint > 16 && tomorrow_temp > 20) {
      outputDewPoint.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-moisture" viewBox="0 0 16 16">
                    <path d="M13.5 0a.5.5 0 0 0 0 1H15v2.75h-.5a.5.5 0 0 0 0 1h.5V7.5h-1.5a.5.5 0 0 0 0 1H15v2.75h-.5a.5.5 0 0 0 0 1h.5V15h-1.5a.5.5 0 0 0 0 1h2a.5.5 0 0 0 .5-.5V.5a.5.5 0 0 0-.5-.5zM7 1.5l.364-.343a.5.5 0 0 0-.728 0l-.002.002-.006.007-.022.023-.08.088a29 29 0 0 0-1.274 1.517c-.769.983-1.714 2.325-2.385 3.727C2.368 7.564 2 8.682 2 9.733 2 12.614 4.212 15 7 15s5-2.386 5-5.267c0-1.05-.368-2.169-.867-3.212-.671-1.402-1.616-2.744-2.385-3.727a29 29 0 0 0-1.354-1.605l-.022-.023-.006-.007-.002-.001zm0 0-.364-.343zm-.016.766L7 2.247l.016.019c.24.274.572.667.944 1.144.611.781 1.32 1.776 1.901 2.827H4.14c.58-1.051 1.29-2.046 1.9-2.827.373-.477.706-.87.945-1.144zM3 9.733c0-.755.244-1.612.638-2.496h6.724c.395.884.638 1.741.638 2.496C11 12.117 9.182 14 7 14s-4-1.883-4-4.267"/>
                  </svg>  Morgen liegt der Taupunkt bei ${tomorrow_dewPoint}°C. </br> Die Luft wird morgen feucht warm sein (Drückend).`;
    } else {
      outputDewPoint.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-moisture" viewBox="0 0 16 16">
                    <path d="M13.5 0a.5.5 0 0 0 0 1H15v2.75h-.5a.5.5 0 0 0 0 1h.5V7.5h-1.5a.5.5 0 0 0 0 1H15v2.75h-.5a.5.5 0 0 0 0 1h.5V15h-1.5a.5.5 0 0 0 0 1h2a.5.5 0 0 0 .5-.5V.5a.5.5 0 0 0-.5-.5zM7 1.5l.364-.343a.5.5 0 0 0-.728 0l-.002.002-.006.007-.022.023-.08.088a29 29 0 0 0-1.274 1.517c-.769.983-1.714 2.325-2.385 3.727C2.368 7.564 2 8.682 2 9.733 2 12.614 4.212 15 7 15s5-2.386 5-5.267c0-1.05-.368-2.169-.867-3.212-.671-1.402-1.616-2.744-2.385-3.727a29 29 0 0 0-1.354-1.605l-.022-.023-.006-.007-.002-.001zm0 0-.364-.343zm-.016.766L7 2.247l.016.019c.24.274.572.667.944 1.144.611.781 1.32 1.776 1.901 2.827H4.14c.58-1.051 1.29-2.046 1.9-2.827.373-.477.706-.87.945-1.144zM3 9.733c0-.755.244-1.612.638-2.496h6.724c.395.884.638 1.741.638 2.496C11 12.117 9.182 14 7 14s-4-1.883-4-4.267"/>
                  </svg>  Morgen liegt der Taupunkt bei ${tomorrow_dewPoint}°C.`;
    }
  } catch (error) {}
  try {
    rain = data.daily[0].rain;
    tomorrowRain = data.daily[1].rain;
    if (rain === undefined) {
      rain = 0;
    }
    if (tomorrowRain === undefined) {
      tomorrowRain = 0;
    }
  } catch (error) {
    console.log("RainError", error);
  }
  try {
    snow = data.daily[0].snow;
    tomorrowSnow = data.daily[1].snow;
    if (snow === undefined) {
      snow = 0;
    }
    if (tomorrowSnow === undefined) {
      tomorrowSnow = 0;
    }
  } catch (error) {
    console.log("SnowError", error);
  }
  // compute remaining precipitation for today from hourly data and next rain start
  try {
    let rainRemaining = 0;
    let nextRainDt = null;
    const nowUnix = data.current.dt;
    const currentDay = formatUnixInTimezone(nowUnix, { day: "2-digit" });
    if (Array.isArray(data.hourly)) {
      for (const h of data.hourly) {
        if (!h || !h.dt) continue;
        if (h.dt <= nowUnix) continue;
        const hDay = formatUnixInTimezone(h.dt, { day: "2-digit" });
        if (hDay !== currentDay) continue; // only today
        let p = 0;
        if (h.rain) {
          if (typeof h.rain === "object") p = h.rain["1h"] ?? 0;
          else p = h.rain;
        }
        if (p === 0 && h.snow) {
          if (typeof h.snow === "object") p = h.snow["1h"] ?? 0;
          else p = h.snow;
        }
        if (p > 0) {
          rainRemaining += p;
          if (!nextRainDt) nextRainDt = h.dt;
        }
      }
    }

    if (rainRemaining > 0) {
      document.getElementById("outpRain").innerHTML =
        `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-umbrella" viewBox="0 0 16 16">
          <path d="M8 0a.5.5 0 0 1 .5.5v.514C12.625 1.238 16 4.22 16 8c0 0 0 .5-.5.5-.149 0-.352-.145-.352-.145l-.004-.004-.025-.023a3.5 3.5 0 0 0-.555-.394A3.17 3.17 0 0 0 13 7.5c-.638 0-1.178.213-1.564.434a3.5 3.5 0 0 0-.555.394l-.025.023-.003.003s-.204.146-.353.146-.352-.145-.352-.145l-.004-.004-.025-.023a3.5 3.5 0 0 0-.555-.394 3.3 3.3 0 0 0-1.064-.39V13.5H8h.5v.039l-.005.083a3 3 0 0 1-.298 1.102 2.26 2.26 0 0 1-.763.88C7.06 15.851 6.587 16 6 16s-1.061-.148-1.434-.396a2.26 2.26 0 0 1-.763-.88 3 3 0 0 1-.302-1.185v-.025l-.001-.009v-.003s0-.002.5-.002h-.5V13a.5.5 0 0 1 1 0v.506l.003.044a2 2 0 0 0 .195.726c.095.191.23.367.423.495.19.127.466.229.879.229s.689-.102.879-.229c.193-.128.328-.304.424-.495a2 2 0 0 0 .197-.77V7.544a3.3 3.3 0 0 0-1.064.39 3.5 3.5 0 0 0-.58.417l-.004.004S5.65 8.5 5.5 8.5s-.352-.145-.352-.145l-.004-.004a3.5 3.5 0 0 0-.58-.417A3.17 3.17 0 0 0 3 7.5c-.638 0-1.177.213-1.564.434a3.5 3.5 0 0 0-.58.417l-.004.004S.65 8.5.5 8.5C0 8.5 0 8 0 8c0-3.78 3.375-6.762 7.5-6.986V.5A.5.5 0 0 1 8 0M6.577 2.123c-2.833.5-4.99 2.458-5.474 4.854A4.1 4.1 0 0 1 3 6.5c.806 0 1.48.25 1.962.511a9.7 9.7 0 0 1 .344-2.358c.242-.868.64-1.765 1.271-2.53m-.615 4.93A4.16 4.16 0 0 1 8 6.5a4.16 4.16 0 0 1 2.038.553 8.7 8.7 0 0 0-.307-2.13C9.434 3.858 8.898 2.83 8 2.117c-.898.712-1.434 1.74-1.731 2.804a8.7 8.7 0 0 0-.307 2.131zm3.46-4.93c.631.765 1.03 1.662 1.272 2.53.233.833.328 1.66.344 2.358A4.14 4.14 0 0 1 13 6.5c.77 0 1.42.23 1.897.477-.484-2.396-2.641-4.355-5.474-4.854z"/>
        </svg> ${rainRemaining.toFixed(1)} mm`;
      if (nextRainDt) {
        const nextRainTime = formatUnixInTimezone(nextRainDt, {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        });
        document.getElementById("outpRain").innerHTML +=
          `<br><br><small>Nächster Regen: ${nextRainTime}</small>`;
      }
      document.getElementById("niedrschl").innerHTML = "<strong>Regen</strong>";
    } else {
      // fallback to daily summary when no hourly rain remains today
      document.getElementById("outpRain").innerHTML =
        `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-umbrella" viewBox="0 0 16 16">
          <path d="M8 0a.5.5 0 0 1 .5.5v.514C12.625 1.238 16 4.22 16 8c0 0 0 .5-.5.5-.149 0-.352-.145-.352-.145l-.004-.004-.025-.023a3.5 3.5 0 0 0-.555-.394A3.17 3.17 0 0 0 13 7.5c-.638 0-1.178.213-1.564.434a3.5 3.5 0 0 0-.555.394l-.025.023-.003.003s-.204.146-.353.146-.352-.145-.352-.145l-.004-.004-.025-.023a3.5 3.5 0 0 0-.555-.394 3.3 3.3 0 0 0-1.064-.39V13.5H8h.5v.039l-.005.083a3 3 0 0 1-.298 1.102 2.26 2.26 0 0 1-.763.88C7.06 15.851 6.587 16 6 16s-1.061-.148-1.434-.396a2.26 2.26 0 0 1-.763-.88 3 3 0 0 1-.302-1.185v-.025l-.001-.009v-.003s0-.002.5-.002h-.5V13a.5.5 0 0 1 1 0v.506l.003.044a2 2 0 0 0 .195.726c.095.191.23.367.423.495.19.127.466.229.879.229s.689-.102.879-.229c.193-.128.328-.304.424-.495a2 2 0 0 0 .197-.77V7.544a3.3 3.3 0 0 0-1.064.39 3.5 3.5 0 0 0-.58.417l-.004.004S5.65 8.5 5.5 8.5s-.352-.145-.352-.145l-.004-.004a3.5 3.5 0 0 0-.58-.417A3.17 3.17 0 0 0 3 7.5c-.638 0-1.177.213-1.564.434a3.5 3.5 0 0 0-.58.417l-.004.004S.65 8.5.5 8.5C0 8.5 0 8 0 8c0-3.78 3.375-6.762 7.5-6.986V.5A.5.5 0 0 1 8 0M6.577 2.123c-2.833.5-4.99 2.458-5.474 4.854A4.1 4.1 0 0 1 3 6.5c.806 0 1.48.25 1.962.511a9.7 9.7 0 0 1 .344-2.358c.242-.868.64-1.765 1.271-2.53m-.615 4.93A4.16 4.16 0 0 1 8 6.5a4.16 4.16 0 0 1 2.038.553 8.7 8.7 0 0 0-.307-2.13C9.434 3.858 8.898 2.83 8 2.117c-.898.712-1.434 1.74-1.731 2.804a8.7 8.7 0 0 0-.307 2.131zm3.46-4.93c.631.765 1.03 1.662 1.272 2.53.233.833.328 1.66.344 2.358A4.14 4.14 0 0 1 13 6.5c.77 0 1.42.23 1.897.477-.484-2.396-2.641-4.355-5.474-4.854z"/>
        </svg> ${rain} mm`;
      document.getElementById("niedrschl").innerHTML = "<strong>Regen</strong>";
    }
  } catch (error) {
    console.log("Rain hourly calc error", error);
    document.getElementById("outpRain").innerHTML = `${rain} mm`;
    document.getElementById("niedrschl").innerHTML = "<strong>Regen</strong>";
  }
  if (snow > 0) {
    document.getElementById("niedrschl").innerHTML = "<strong>Schnee</strong>";
    document.getElementById("outpRain").innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-snow" viewBox="0 0 16 16">
        <path d="M8 16a.5.5 0 0 1-.5-.5v-1.293l-.646.647a.5.5 0 0 1-.707-.708L7.5 12.793V8.866l-3.4 1.963-.496 1.85a.5.5 0 1 1-.966-.26l.237-.882-1.12.646a.5.5 0 0 1-.5-.866l1.12-.646-.884-.237a.5.5 0 1 1 .26-.966l1.848.495L7 8 3.6 6.037l-1.85.495a.5.5 0 0 1-.258-.966l.883-.237-1.12-.646a.5.5 0 1 1 .5-.866l1.12.646-.237-.883a.5.5 0 1 1 .966-.258l.495 1.849L7.5 7.134V3.207L6.147 1.854a.5.5 0 1 1 .707-.708l.646.647V.5a.5.5 0 1 1 1 0v1.293l.647-.647a.5.5 0 1 1 .707.708L8.5 3.207v3.927l3.4-1.963.496-1.85a.5.5 0 1 1 .966.26l-.236.882 1.12-.646a.5.5 0 0 1 .5.866l-1.12.646.883.237a.5.5 0 1 1-.26.966l-1.848-.495L9 8l3.4 1.963 1.849-.495a.5.5 0 0 1 .259.966l-.883.237 1.12.646a.5.5 0 0 1-.5.866l-1.12-.646.236.883a.5.5 0 1 1-.966.258l-.495-1.849-3.4-1.963v3.927l1.353 1.353a.5.5 0 0 1-.707.708l-.647-.647V15.5a.5.5 0 0 1-.5.5z"/>
      </svg> ${snow} mm`;
  }

  if (tomorrowRain === 0 && tomorrowSnow === 0) {
    document.getElementById("outputRainTomorrow").innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-brightness-high-fill" viewBox="0 0 16 16">
        <path d="M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M8 0a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 0m0 13a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 13m8-5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2a.5.5 0 0 1 .5.5M3 8a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2A.5.5 0 0 1 3 8m10.657-5.657a.5.5 0 0 1 0 .707l-1.414 1.415a.5.5 0 1 1-.707-.708l1.414-1.414a.5.5 0 0 1 .707 0m-9.193 9.193a.5.5 0 0 1 0 .707L3.05 13.657a.5.5 0 0 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0m9.193 2.121a.5.5 0 0 1-.707 0l-1.414-1.414a.5.5 0 0 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .707M4.464 4.465a.5.5 0 0 1-.707 0L2.343 3.05a.5.5 0 1 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .708"/>
      </svg> Es bleibt morgen trocken.`;
  } else if (tomorrowRain > 0) {
    document.getElementById("outputRainTomorrow").innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-umbrella" viewBox="0 0 16 16">
        <path d="M8 0a.5.5 0 0 1 .5.5v.514C12.625 1.238 16 4.22 16 8c0 0 0 .5-.5.5-.149 0-.352-.145-.352-.145l-.004-.004-.025-.023a3.5 3.5 0 0 0-.555-.394A3.17 3.17 0 0 0 13 7.5c-.638 0-1.178.213-1.564.434a3.5 3.5 0 0 0-.555.394l-.025.023-.003.003s-.204.146-.353.146-.352-.145-.352-.145l-.004-.004-.025-.023a3.5 3.5 0 0 0-.555-.394 3.3 3.3 0 0 0-1.064-.39V13.5H8h.5v.039l-.005.083a3 3 0 0 1-.298 1.102 2.26 2.26 0 0 1-.763.88C7.06 15.851 6.587 16 6 16s-1.061-.148-1.434-.396a2.26 2.26 0 0 1-.763-.88 3 3 0 0 1-.302-1.185v-.025l-.001-.009v-.003s0-.002.5-.002h-.5V13a.5.5 0 0 1 1 0v.506l.003.044a2 2 0 0 0 .195.726c.095.191.23.367.423.495.19.127.466.229.879.229s.689-.102.879-.229c.193-.128.328-.304.424-.495a2 2 0 0 0 .197-.77V7.544a3.3 3.3 0 0 0-1.064.39 3.5 3.5 0 0 0-.58.417l-.004.004S5.65 8.5 5.5 8.5s-.352-.145-.352-.145l-.004-.004a3.5 3.5 0 0 0-.58-.417A3.17 3.17 0 0 0 3 7.5c-.638 0-1.177.213-1.564.434a3.5 3.5 0 0 0-.58.417l-.004.004S.65 8.5.5 8.5C0 8.5 0 8 0 8c0-3.78 3.375-6.762 7.5-6.986V.5A.5.5 0 0 1 8 0M6.577 2.123c-2.833.5-4.99 2.458-5.474 4.854A4.1 4.1 0 0 1 3 6.5c.806 0 1.48.25 1.962.511a9.7 9.7 0 0 1 .344-2.358c.242-.868.64-1.765 1.271-2.53m-.615 4.93A4.16 4.16 0 0 1 8 6.5a4.16 4.16 0 0 1 2.038.553 8.7 8.7 0 0 0-.307-2.13C9.434 3.858 8.898 2.83 8 2.117c-.898.712-1.434 1.74-1.731 2.804a8.7 8.7 0 0 0-.307 2.131zm3.46-4.93c.631.765 1.03 1.662 1.272 2.53.233.833.328 1.66.344 2.358A4.14 4.14 0 0 1 13 6.5c.77 0 1.42.23 1.897.477-.484-2.396-2.641-4.355-5.474-4.854z"/>
      </svg> Im laufe des Tages werden ${tomorrowRain} mm Regen erwartet.`;
  } else if (tomorrowSnow > 0) {
    document.getElementById("outputRainTomorrow").innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-snow" viewBox="0 0 16 16">
        <path d="M8 16a.5.5 0 0 1-.5-.5v-1.293l-.646.647a.5.5 0 0 1-.707-.708L7.5 12.793V8.866l-3.4 1.963-.496 1.85a.5.5 0 1 1-.966-.26l.237-.882-1.12.646a.5.5 0 0 1-.5-.866l1.12-.646-.884-.237a.5.5 0 1 1 .26-.966l1.848.495L7 8 3.6 6.037l-1.85.495a.5.5 0 0 1-.258-.966l.883-.237-1.12-.646a.5.5 0 1 1 .5-.866l1.12.646-.237-.883a.5.5 0 1 1 .966-.258l.495 1.849L7.5 7.134V3.207L6.147 1.854a.5.5 0 1 1 .707-.708l.646.647V.5a.5.5 0 1 1 1 0v1.293l.647-.647a.5.5 0 1 1 .707.708L8.5 3.207v3.927l3.4-1.963.496-1.85a.5.5 0 1 1 .966.26l-.236.882 1.12-.646a.5.5 0 0 1 .5.866l-1.12.646.883.237a.5.5 0 1 1-.26.966l-1.848-.495L9 8l3.4 1.963 1.849-.495a.5.5 0 0 1 .259.966l-.883.237 1.12.646a.5.5 0 0 1-.5.866l-1.12-.646.236.883a.5.5 0 1 1-.966.258l-.495-1.849-3.4-1.963v3.927l1.353 1.353a.5.5 0 0 1-.707.708l-.647-.647V15.5a.5.5 0 0 1-.5.5z"/>
      </svg> Im laufe des Tages werden ${tomorrowSnow} mm Schnee erwartet.`;
  }
}

//?####################################################################################################
//* ANCHOR -  UV Index Interpretation
function inerpreteUvIndex(uvindex) {
  let instruction = "";
  const lbl_UvIndex = document.getElementById("outUvIndx");
  const max_UV = 12;
  const uv_in_percent = (uvindex * 100) / max_UV;
  const progressValue_UV = document.getElementById("progress_UV");

  //progressValue_UV.value = uvindex;
  progressValue_UV.value = uv_in_percent;

  if (uvindex > 11) {
    instruction = "EXTREM - Sonne meiden";
    uvIndexisCritical = true;
    lbl_UvIndex.style.color = "red";
  } else if (uvindex >= 8 && uvindex < 11) {
    instruction = "SEHR HOCH - Schutz absolut notwendig";
    uvIndexisCritical = true;
    lbl_UvIndex.style.color = "red";
  } else if (uvindex >= 6 && uvindex < 8) {
    instruction = "HOCH - Schutz erforderlich";
    uvIndexisCritical = true;
    lbl_UvIndex.style.color = "orange";
  } else if (uvindex >= 3 && uvindex < 6) {
    instruction = "MITTEL - Schutz erforderlich";
    uvIndexisCritical = true;
    lbl_UvIndex.style.color = "yellow";
  } else if (uvindex >= 0 && uvindex < 3) {
    instruction = "NIEDRIG - Kein Schutz erforderlich";
    lbl_UvIndex.style.color = "white";
  }
  return instruction;
}

//?####################################################################################################

// Wandelt die Zeit um
function intTimeConvert(num) {
  let dte = new Date(num * 1000);
  return dte;
}

function formatUnixInTimezone(unixSeconds, options, locale = "de-DE") {
  const numericUnix = Number(unixSeconds);
  if (!Number.isFinite(numericUnix)) {
    return "";
  }

  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timezoneName || "UTC",
      ...options,
    }).format(new Date(numericUnix * 1000));
  } catch (error) {
    return new Intl.DateTimeFormat(locale, options).format(
      new Date(numericUnix * 1000),
    );
  }
}

function formatUnixDateTime(unixSeconds) {
  const weekday = formatUnixInTimezone(unixSeconds, {
    weekday: "short",
  }).replace(".", "");
  const day = formatUnixInTimezone(unixSeconds, {
    day: "2-digit",
  });
  const month = formatUnixInTimezone(unixSeconds, {
    month: "2-digit",
  });
  const time = formatUnixInTimezone(unixSeconds, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return `${weekday}, ${day}.${month} ${time} Uhr`;
}

//?####################################################################################################
//* ANCHOR -  Auswertung z.B farbliche Änderung bei Temperaturen und Tag / Nacht anzeige
function ausw(param_current_Temp) {
  //?####################################################################################################
  // Temperatur
  if (param_current_Temp >= 32) {
    document.getElementById("outpTemp").style.textShadow = "0px 0px 15px red";
  } else if (param_current_Temp >= 30) {
    document.getElementById("outpTemp").style.textShadow =
      "0px 0px 15px orange";
  } else if (param_current_Temp >= 25) {
    document.getElementById("outpTemp").style.textShadow =
      "0px 0px 15px yellow";
  } else if (param_current_Temp > 10) {
    document.getElementById("outpTemp").style.textShadow = "0px 0px 4px white";
  } else {
    document.getElementById("outpTemp").style.textShadow = "0px 0px 15px aqua";
  }
  //?####################################################################################################
  //* ANCHOR -  Tag / Nacht
  if (iconVal === "n") {
    document.getElementById("weatherCard").style.backgroundColor =
      "rgba(0,0,100,0.600";
    // document.getElementById("weatherimg").style.boxShadow = '0px 0px 10px rgba(255,255,255,0.4)';
    // weatherContainer.style.backgroundImage = "url('img/night.jpeg')";
  } else {
    document.getElementById("weatherCard").style.backgroundColor =
      "rgba(29, 28, 28, 0.247)";
    // document.getElementById("weatherimg").style.boxShadow = '0px 0px 20px rgba(255,255,255,1), inset 0 0 15px white';
    // weatherContainer.style.backgroundImage = "url('img/Sun.jpg')";
  }

  //?####################################################################################################
  //* ANCHOR -  Wetter Hintergrundbild
  //? Klarer Himmel
  // if (iconValRaw === "01d" || iconValRaw === "01n") {
  //   // weatherContainer.style.backgroundImage = "url('img/Sun.jpg')";
  //   document.getElementById("weatherimg").style.width = "170px";
  //   document.getElementById("weatherimg").style.top = "125px";
  // }
  // if (iconValRaw === '01n') {
  //     // weatherContainer.style.backgroundImage = "url('img/night.jpeg')";
  // }

  // //? Regen
  // if (iconValRaw === '10d' || iconValRaw === '09d') {
  //     weatherContainer.style.backgroundImage = "url('img/Rain.jpeg')";
  // }
  // if (iconValRaw === '10n' || iconValRaw === '09n') {
  //     weatherContainer.style.backgroundImage = "url('img/Rain.jpeg')";
  // }

  // //? Schnee
  // if (iconValRaw === '13d') {
  //     weatherContainer.style.backgroundImage = "url('img/Snow.jpeg')";
  // }
  // if (iconValRaw === '13n') {
  //     weatherContainer.style.backgroundImage = "url('img/Snow.jpeg')";
  // }

  //     //? Gewitter
  // if (iconValRaw === '11d') {
  //     weatherContainer.style.backgroundImage = "url('img/Lightning.jpeg')";
  // }
  // if (iconValRaw === '11n') {
  //     weatherContainer.style.backgroundImage = "url('img/Lightning.jpeg')";
  // }

  // //? Bewölkt
  // if (iconValRaw === '04d' || iconValRaw === '03d') {
  //     weatherContainer.style.backgroundImage = "url('img/Clouds.jpeg')";
  // }
  // if (iconValRaw === '04n' || iconValRaw === '03n') {
  //     weatherContainer.style.backgroundImage = "url('img/Clouds.jpeg')";
  // }
}

//?####################################################################################################
//* ANCHOR -  Lädt die zuerst abgespeicherte Stadt
function loadData() {
  ky = dcrK(ak, 3);
  setAppearance("opt_normalmode");
  reset_Col();
  loadSpinner();
  setTimeout(() => {
    if (localStorage.getItem("stored_CityList") != null) {
      cityList = JSON.parse(localStorage.getItem("stored_CityList"));
      normalizeCityList();
      saveCity();

      if (cityList.length === 0) {
        document.getElementById("btn_show_cityModal").style.display = "none";
        weatherContainer.style.display = "none";
        cityContainer.style.display = "none";
        loadMap(51.16229, -20.462739);
        document.getElementById("karte").innerHTML =
          `<h3>Willkommen in meiner Wetterapp</h3>
            <ul>
                <li>Gib oben in der Suche einen Stadtnemen ein</li>
                <li>Manchmal muss man mit einem Komma getrennt den Ländernamen ergänzen. Z.B. Vik, Island</li>
                <li>Drücke Enter oder auf den Button mit der Lupe</li>
                <li>Sobald das Wetter angezeigt wird, kannst du mit dem + Button, den Ort abspeichern.</li>
            </ul>
            `;
        return;
      }
      address = getCityEntryName(cityList[0]);
      getAddressCoordinates(address);
      showSavedCitys();
      currentLocationButton.hidden = false;
    } else {
      // Keine Einträge vorhanden
      weatherContainer.style.display = "none";
      cityContainer.style.display = "none";
      loadMap(51.16229, -20.462739);
      document.getElementById("karte").innerHTML =
        `<h3>Willkommen in meiner Wetterapp</h3>
            <ul>
                <li>Gib oben in der Suche einen Stadtnemen ein</li>
                <li>Manchmal muss man mit einem Komma getrennt den Ländernamen ergänzen. Z.B. Vik, Island</li>
                <li>Drücke Enter oder auf den Button mit der Lupe</li>
                <li>Sobald das Wetter angezeigt wird, kannst du mit dem + Button, den Ort abspeichern.</li>
            </ul>
            `;
      document.getElementById("btn_show_cityModal").style.display = "none";
    }
  }, 1500);

  if (localStorage.getItem("stored_WeatherSettings") != null) {
    weatherSettings = JSON.parse(
      localStorage.getItem("stored_WeatherSettings"),
    );
    try {
      setAppearance(`${weatherSettings.appeareanceMode}`);
      document.getElementById("settingsAppearance").value =
        weatherSettings.appeareanceMode;
    } catch (error) {
      setAppearance("opt_normalmode");
    }
  } else {
    setAppearance("opt_normalmode");
  }
}

//?####################################################################################################
// Zeigt abgespeicherte Städte an
function showSavedCitys() {
  const outCitys = document.getElementById("outCitys");
  outCitys.innerHTML = "";

  for (let i = 0; i < cityList.length; i++) {
    const cty = cityList[i];
    const cityName = getCityEntryName(cty);
    const cityItem = document.createElement("li");
    cityItem.className = "city-item";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "city-entry-button";
    btn.addEventListener("click", () => getCity(cityName));

    const cityTitle = document.createElement("span");
    cityTitle.className = "city-name";
    cityTitle.textContent = cityName;
    btn.appendChild(cityTitle);

    const previewRow = document.createElement("span");
    previewRow.className = "city-preview";

    if (i < 7) {
      if (cty.preview) {
        const previewIcon = document.createElement("img");
        previewIcon.className = "city-preview-icon";
        previewIcon.alt = cty.preview.description || "Wettericon";
        previewIcon.src = getWeatherIconSrc(cty.preview.icon);

        const previewText = document.createElement("span");
        previewText.className = "city-preview-values";

        const currentLine = document.createElement("span");
        currentLine.className = "city-preview-value";
        currentLine.textContent = `Aktuell: ${cty.preview.current}°`;

        const minMaxLine = document.createElement("span");
        minMaxLine.className = "city-preview-value";
        minMaxLine.textContent = `H: ${cty.preview.max}° | T: ${cty.preview.min}°`;

        previewText.appendChild(currentLine);
        previewText.appendChild(minMaxLine);
        previewRow.appendChild(previewIcon);
        previewRow.appendChild(previewText);
      } else {
        previewRow.classList.add("city-preview-loading");
        previewRow.textContent = "Wetterdaten werden geladen...";
      }
    } else {
      previewRow.hidden = true;
    }

    btn.appendChild(previewRow);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "city-delete-button";
    deleteButton.setAttribute("aria-label", `${cityName} löschen`);
    deleteButton.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor" viewBox="0 0 16 16"><path d="M11 1.5v1h3.5a.5.5 0 0 1 0 1h-.538l-.853 10.66A2 2 0 0 1 11.115 16h-6.23a2 2 0 0 1-1.994-1.84L2.038 3.5H1.5a.5.5 0 0 1 0-1H5v-1A1.5 1.5 0 0 1 6.5 0h3A1.5 1.5 0 0 1 11 1.5m-5 0v1h4v-1a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5M4.5 5.029l.5 8.5a.5.5 0 1 0 .998-.06l-.5-8.5a.5.5 0 1 0-.998.06m6.53-.528a.5.5 0 0 0-.528.47l-.5 8.5a.5.5 0 0 0 .998.058l.5-8.5a.5.5 0 0 0-.47-.528M8 4.5a.5.5 0 0 0-.5.5v8.5a.5.5 0 0 0 1 0V5a.5.5 0 0 0-.5-.5"/></svg>';
    deleteButton.addEventListener("click", (event) => {
      event.stopPropagation();
      delCity(cityName);
    });

    cityItem.appendChild(btn);
    cityItem.appendChild(deleteButton);
    outCitys.appendChild(cityItem);
  }
}

//?####################################################################################################
//* Speichert eine Stadt in den localStorage
function saveCity() {
  localStorage.setItem("stored_CityList", JSON.stringify(cityList));
}

function saveSettings() {
  localStorage.setItem(
    "stored_WeatherSettings",
    JSON.stringify(weatherSettings),
  );
}

//?####################################################################################################
// Fügt die Stadt in die Liste der Städte hinzu, nach Überprüfung, ob diese bereits vorhanden ist
function addCity() {
  if (address != "") {
    if (findCityIndex(address) !== -1) {
      createNotification(
        `"${address}" hast du bereits abgespeichert!`,
        "warning",
        3000,
      );
    } else {
      if (address != "") {
        cityList.push({
          name: address,
          lat: currentWeatherSummary?.lat ?? null,
          lon: currentWeatherSummary?.lon ?? null,
          preview: currentWeatherSummary ? { ...currentWeatherSummary } : null,
        });
        saveCity();
        createNotification(`${address} wurde gespeichert`, "success", 3000);
        showSavedCitys();
      }
    }
  }
}

//?####################################################################################################
// Ausgewählte Stadt anzeigen
function getCity(cityName) {
  weatherContainer.style.display = "flex";
  typeSelect.value = "opt_temp";
  window.scrollTo(0, 0);
  address = cityName || address;
  getAddressCoordinates(address);
  cityContainer.classList.remove("active");
}

//?####################################################################################################
// Lösche die Stadt, falls in der Liste vorhanden
function delCity(cityName = address) {
  const targetCityName = cityName || address;
  if (targetCityName === "") {
    return;
  }

  const cityIndex = findCityIndex(targetCityName);
  if (cityIndex === -1) {
    return;
  }

  const confirm = window.confirm(
    `Möchtest du die Stadt "${targetCityName}" wirklich aus Deiner Liste entfernen?`,
  );
  if (confirm) {
    cityList.splice(cityIndex, 1);
    saveCity();
    showSavedCitys();

    if (targetCityName === address) {
      location.reload();
    }
  }
}

function getDate(weekDay) {
  let day = "";
  switch (weekDay) {
    case "Sun":
      day = "So";
      break;
    case "Mon":
      day = "Mo";
      break;
    case "Tue":
      day = "Di";
      break;
    case "Wed":
      day = "Mi";
      break;
    case "Thu":
      day = "Do";
      break;
    case "Fri":
      day = "Fr";
      break;
    case "Sat":
      day = "Sa";
      break;
    default:
      day = "-";
      break;
  }
  return day;
}

function renderWeeklyForecastChartFromForecast(data) {
  if (!forecastCanvas) {
    return;
  }
  if (!data || !data.daily || data.daily.length < 8) {
    return;
  }

  const series = [];
  for (let i = 0; i <= 6; i++) {
    const daily = data.daily[i + 1];
    const minTemp = Number.isFinite(daily?.temp?.min)
      ? Math.round(daily.temp.min)
      : 0;
    const maxTemp = Number.isFinite(daily?.temp?.max)
      ? Math.round(daily.temp.max)
      : 0;

    const rain = Number.isFinite(daily?.rain) ? daily.rain : 0;
    const snow = Number.isFinite(daily?.snow) ? daily.snow : 0;
    const precip = rain + snow;

    const weekdayDe = formatUnixInTimezone(daily.dt, {
      weekday: "short",
    });
    const dateDay = formatUnixInTimezone(daily.dt, {
      day: "2-digit",
    });

    series.push({
      i,
      label: `${weekdayDe} ${dateDay}.`,
      weekday: weekdayDe,
      dateDay: `${dateDay}.`,
      minTemp,
      maxTemp,
      precip,
    });
  }

  lastWeeklyForecastSeries = series;
  drawWeeklyForecastChart(series);
}

function renderHourlyForecastChartFromForecast(data) {
  if (!hourlyForecastCanvas || !hourlyForecastChartScroll) {
    return;
  }
  if (!data || !Array.isArray(data.hourly) || data.hourly.length < 25) {
    return;
  }

  const series = [];
  for (let i = 0; i <= 24; i++) {
    const h = data.hourly[i];
    const tempVal = Number.isFinite(h?.temp) ? h.temp : 0;
    const rain = Number.isFinite(h?.rain?.["1h"]) ? h.rain["1h"] : 0;
    const snow = Number.isFinite(h?.snow?.["1h"]) ? h.snow["1h"] : 0;
    const precip = rain + snow;
    const uvi = Number.isFinite(h?.uvi) ? h.uvi : 0;

    const hourLabelEl = document.getElementById(`hourOutp${i}`);
    const hourLabel = hourLabelEl?.innerText?.trim() || `${i} Uhr`;

    series.push({
      i,
      label: hourLabel,
      temp: tempVal,
      precip,
      uvi,
    });
  }

  lastHourlyForecastSeries = series;
  // Layout erst nach DOM-Update berechnen
  requestAnimationFrame(() => {
    drawHourlyForecastChart(series);
  });
}

function drawHourlyForecastChart(series) {
  if (!hourlyForecastCanvas || !hourlyForecastChartScroll) {
    return;
  }
  if (!Array.isArray(series) || series.length === 0) {
    return;
  }

  const cssHeight = hourlyForecastCanvas.clientHeight || 180;

  const paddingLeft = 15;
  const paddingRight = 15;

  let stdWidth = 64;
  let stdGap = 15;
  if (hourForecastContainer) {
    const firstStd = hourForecastContainer.querySelector(".std:not([hidden])");
    if (firstStd) {
      stdWidth = Math.max(48, firstStd.offsetWidth || stdWidth);
      const cs = window.getComputedStyle(firstStd);
      const mr = parseFloat(cs.marginRight);
      if (Number.isFinite(mr)) {
        stdGap = mr;
      }
      const parentCs = window.getComputedStyle(hourForecastContainer);
      const pl = parseFloat(parentCs.paddingLeft);
      const pr = parseFloat(parentCs.paddingRight);
      if (Number.isFinite(pl)) {
        // eslint-disable-next-line no-unused-vars
        // kept for clarity; we use constants unless DOM says otherwise
      }
      if (Number.isFinite(pr)) {
        // eslint-disable-next-line no-unused-vars
      }
    }
  }

  const n = series.length;
  const contentWidth =
    paddingLeft + paddingRight + n * stdWidth + Math.max(0, n - 1) * stdGap;

  hourlyForecastCanvas.style.width = `${contentWidth}px`;
  hourlyForecastCanvas.style.height = `${cssHeight}px`;

  // Scroll-Viewport optisch an Slider koppeln
  if (hourForecastContainer && hourlyForecastChartScroll.clientWidth) {
    // kein Zwang, aber hilfreich bei Layout-Änderungen
  }

  const dpr = window.devicePixelRatio || 1;
  hourlyForecastCanvas.width = Math.floor(contentWidth * dpr);
  hourlyForecastCanvas.height = Math.floor(cssHeight * dpr);

  const ctx = hourlyForecastCanvas.getContext("2d");
  if (!ctx) {
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, contentWidth, cssHeight);

  const plot = {
    left: paddingLeft,
    right: contentWidth - paddingRight,
    top: 12,
    bottom: cssHeight - 26,
  };
  const plotW = plot.right - plot.left;
  const plotH = plot.bottom - plot.top;

  const xCenters = [];
  for (let i = 0; i < n; i++) {
    const x = plot.left + stdWidth / 2 + i * (stdWidth + stdGap);
    xCenters.push(x);
  }

  lastHourlyForecastLayout = {
    cssHeight,
    cssWidth: contentWidth,
    plot,
    xCenters,
  };

  const temps = series.map((d) => (Number.isFinite(d.temp) ? d.temp : 0));
  const precips = series.map((d) => (Number.isFinite(d.precip) ? d.precip : 0));
  const uvis = series.map((d) => (Number.isFinite(d.uvi) ? d.uvi : 0));

  let tMin = Math.min(...temps);
  let tMax = Math.max(...temps);
  if (!Number.isFinite(tMin)) tMin = 0;
  if (!Number.isFinite(tMax)) tMax = 1;
  if (tMin === tMax) {
    tMin -= 1;
    tMax += 1;
  }
  const yMin = Math.floor(tMin - 1);
  const yMax = Math.ceil(tMax + 1);
  const yRange = Math.max(1, yMax - yMin);

  const maxPrecip = Math.max(0, ...precips);
  const maxUvi = Math.max(0.5, ...uvis);

  const yForTemp = (tempVal) => {
    const t = (yMax - tempVal) / yRange;
    return plot.top + t * plotH;
  };

  // Background
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(plot.left, plot.top, plotW, plotH, 12);
  } else {
    ctx.rect(plot.left, plot.top, plotW, plotH);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Grid (leicht)
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  for (let g = 0; g <= 4; g++) {
    const y = plot.top + (plotH * g) / 4;
    ctx.beginPath();
    ctx.moveTo(plot.left, y);
    ctx.lineTo(plot.right, y);
    ctx.stroke();
  }
  ctx.restore();

  // Sonne (UV) als Fläche im unteren Bereich
  ctx.save();
  const sunHeight = plotH * 0.45;
  const sunBase = plot.bottom;
  const sunGrad = ctx.createLinearGradient(0, sunBase - sunHeight, 0, sunBase);
  sunGrad.addColorStop(0, "rgba(255, 193, 7, 0.35)");
  sunGrad.addColorStop(1, "rgba(255, 193, 7, 0.02)");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.moveTo(plot.left, sunBase);
  for (let i = 0; i < n; i++) {
    const val = Number.isFinite(series[i].uvi) ? series[i].uvi : 0;
    const h = (val / maxUvi) * sunHeight;
    ctx.lineTo(xCenters[i], sunBase - h);
  }
  ctx.lineTo(plot.right, sunBase);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Niederschlag als Balken
  if (maxPrecip > 0) {
    ctx.save();
    const barMaxH = plotH * 0.45;
    const barW = Math.min(22, stdWidth * 0.55);
    ctx.fillStyle = "rgba(70, 160, 255, 0.35)";
    ctx.strokeStyle = "rgba(70, 160, 255, 0.85)";
    ctx.lineWidth = 1;

    for (let i = 0; i < n; i++) {
      const p = Number.isFinite(series[i].precip) ? series[i].precip : 0;
      const h = (p / maxPrecip) * barMaxH;
      if (h <= 0) continue;
      const x0 = xCenters[i] - barW / 2;
      const y0 = plot.bottom - h;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(x0, y0, barW, h, 6);
      } else {
        ctx.rect(x0, y0, barW, h);
      }
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Temperatur-Linie
  ctx.save();
  const grad = ctx.createLinearGradient(plot.left, 0, plot.right, 0);
  grad.addColorStop(0, "#ffb74d");
  grad.addColorStop(1, "#ff5252");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const y = yForTemp(series[i].temp);
    const x = xCenters[i];
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.restore();

  // X Labels (alle 3 Stunden)
  ctx.save();
  ctx.font = "11px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let i = 0; i < n; i++) {
    if (i % 3 !== 0 && i !== n - 1) continue;
    const raw = series[i].label;
    const hourNumber = (raw.match(/\d{1,2}/)?.[0] ?? "").toString();
    const label = hourNumber ? `${hourNumber}h` : raw;
    ctx.fillText(label, xCenters[i], plot.bottom + 8);
  }
  ctx.restore();

  initHourlyForecastInteractions();
}

function initHourlyForecastInteractions() {
  if (!hourlyForecastCanvas || !hourlyForecastTooltip) {
    return;
  }

  // Scroll-Sync zwischen Slider (Stunden-Kacheln) und Chart
  if (hourForecastContainer && hourlyForecastChartScroll) {
    if (!hourForecastContainer.__hasHourlyScrollSync) {
      hourForecastContainer.__hasHourlyScrollSync = true;
      let isSyncing = false;
      const sync = (src, dst) => {
        if (isSyncing) return;
        isSyncing = true;
        dst.scrollLeft = src.scrollLeft;
        requestAnimationFrame(() => {
          isSyncing = false;
        });
      };

      hourForecastContainer.addEventListener(
        "scroll",
        () => sync(hourForecastContainer, hourlyForecastChartScroll),
        { passive: true },
      );
      hourlyForecastChartScroll.addEventListener(
        "scroll",
        () => sync(hourlyForecastChartScroll, hourForecastContainer),
        { passive: true },
      );
    }
  }

  // Tooltip (einmalig)
  if (hourlyForecastCanvas.__hasHourlyTooltipHandlers) {
    return;
  }
  hourlyForecastCanvas.__hasHourlyTooltipHandlers = true;

  const hideTooltip = () => {
    hourlyForecastTooltip.hidden = true;
  };

  hourlyForecastCanvas.addEventListener("mouseleave", hideTooltip);
  hourlyForecastCanvas.addEventListener("touchend", hideTooltip, {
    passive: true,
  });

  const showAt = (clientX, clientY) => {
    if (!lastHourlyForecastSeries || !lastHourlyForecastLayout) {
      return;
    }
    const parent = hourlyForecastCanvas.closest(
      ".hourlyForecastChartContainer",
    );
    if (!parent) {
      return;
    }

    const rect = hourlyForecastCanvas.getBoundingClientRect();
    const x = clientX - rect.left;

    const { xCenters } = lastHourlyForecastLayout;
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < xCenters.length; i++) {
      const dist = Math.abs(xCenters[i] - x);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }

    const d = lastHourlyForecastSeries[closestIdx];
    const tempText = `${Math.round(d.temp)}°C`;
    const precipText = `${(Number.isFinite(d.precip) ? d.precip : 0).toFixed(
      1,
    )} mm`;
    const sunText = `${(Number.isFinite(d.uvi) ? d.uvi : 0).toFixed(1)} UV`;

    hourlyForecastTooltip.innerHTML = `
      <div style="font-weight:700; margin-bottom:6px;">${d.label}</div>
      <div>Temperatur: <strong>${tempText}</strong></div>
      <div>Niederschlag: <strong>${precipText}</strong></div>
      <div>Sonne: <strong>${sunText}</strong></div>
    `;

    const parentRect = parent.getBoundingClientRect();
    const relX = clientX - parentRect.left;
    const relY = clientY - parentRect.top;

    const pad = 10;
    const tooltipW = 240;
    const tooltipH = 110;
    const left = Math.min(
      Math.max(relX + 12, pad),
      parentRect.width - tooltipW - pad,
    );
    const top = Math.min(
      Math.max(relY - tooltipH - 12, pad),
      parentRect.height - tooltipH - pad,
    );

    hourlyForecastTooltip.style.left = `${left}px`;
    hourlyForecastTooltip.style.top = `${top}px`;
    hourlyForecastTooltip.hidden = false;
  };

  hourlyForecastCanvas.addEventListener("mousemove", (e) => {
    showAt(e.clientX, e.clientY);
  });

  hourlyForecastCanvas.addEventListener(
    "touchmove",
    (e) => {
      const t = e.touches?.[0];
      if (!t) return;
      showAt(t.clientX, t.clientY);
    },
    { passive: true },
  );
}

function drawWeeklyForecastChart(series) {
  if (!forecastCanvas) {
    return;
  }
  if (!Array.isArray(series) || series.length === 0) {
    return;
  }

  const cssWidth = forecastCanvas.clientWidth;
  const cssHeight = forecastCanvas.clientHeight || 220;
  if (!cssWidth || cssWidth < 50) {
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  forecastCanvas.width = Math.floor(cssWidth * dpr);
  forecastCanvas.height = Math.floor(cssHeight * dpr);

  const ctx = forecastCanvas.getContext("2d");
  if (!ctx) {
    return;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  const padding = { left: 44, right: 14, top: 14, bottom: 34 };
  const plotLeft = padding.left;
  const plotTop = padding.top;
  const plotRight = cssWidth - padding.right;
  const plotBottom = cssHeight - padding.bottom;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  lastWeeklyForecastLayout = {
    cssWidth,
    cssHeight,
    plotLeft,
    plotTop,
    plotRight,
    plotBottom,
  };

  const roundRectPath = (x, y, w, h, r) => {
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
  };

  const maxTemps = series.map((d) => d.maxTemp);
  const minTemps = series.map((d) => d.minTemp);
  const precipVals = series.map((d) => d.precip);

  let tMin = Math.min(...minTemps);
  let tMax = Math.max(...maxTemps);
  if (!Number.isFinite(tMin)) tMin = 0;
  if (!Number.isFinite(tMax)) tMax = 1;
  if (tMin === tMax) {
    tMin -= 1;
    tMax += 1;
  }

  const yMin = Math.floor(tMin - 2);
  const yMax = Math.ceil(tMax + 2);
  const yRange = Math.max(1, yMax - yMin);

  const maxPrecip = Math.max(
    0,
    ...precipVals.filter((v) => Number.isFinite(v)),
  );
  const precipMaxHeight = plotH * 0.33;

  const n = series.length;
  const xForIndex = (idx) => {
    if (n === 1) return plotLeft + plotW / 2;
    return plotLeft + (plotW * idx) / (n - 1);
  };
  const yForTemp = (tempVal) => {
    const t = (yMax - tempVal) / yRange;
    return plotTop + t * plotH;
  };

  const niceStep = (rawStep) => {
    if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
    const exponent = Math.floor(Math.log10(rawStep));
    const fraction = rawStep / Math.pow(10, exponent);
    let niceFraction = 1;
    if (fraction <= 1) niceFraction = 1;
    else if (fraction <= 2) niceFraction = 2;
    else if (fraction <= 5) niceFraction = 5;
    else niceFraction = 10;
    return niceFraction * Math.pow(10, exponent);
  };

  const tickStep = niceStep(yRange / 4);
  const tickStart = Math.floor(yMin / tickStep) * tickStep;
  const tickEnd = Math.ceil(yMax / tickStep) * tickStep;

  // Background plot area
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  roundRectPath(plotLeft, plotTop, plotW, plotH, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Grid + Y labels
  ctx.save();
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.80)";
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;

  for (let t = tickStart; t <= tickEnd; t += tickStep) {
    const y = yForTemp(t);
    ctx.beginPath();
    ctx.moveTo(plotLeft, y);
    ctx.lineTo(plotRight, y);
    ctx.stroke();

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`${t}°`, plotLeft - 8, y);
  }

  // Vertical grid lines per day
  for (let i = 0; i < n; i++) {
    const x = xForIndex(i);
    ctx.beginPath();
    ctx.moveTo(x, plotTop);
    ctx.lineTo(x, plotBottom);
    ctx.stroke();
  }
  ctx.restore();

  // Precip bars
  if (maxPrecip > 0) {
    ctx.save();
    const barW = Math.min(26, (plotW / n) * 0.55);
    ctx.fillStyle = "rgba(70, 160, 255, 0.35)";
    ctx.strokeStyle = "rgba(70, 160, 255, 0.85)";
    ctx.lineWidth = 1;

    for (let i = 0; i < n; i++) {
      const p = Number.isFinite(series[i].precip) ? series[i].precip : 0;
      const h = (p / maxPrecip) * precipMaxHeight;
      if (h <= 0) continue;

      const x = xForIndex(i);
      const x0 = x - barW / 2;
      const y0 = plotBottom - h;
      ctx.beginPath();
      roundRectPath(x0, y0, barW, h, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Build points
  const maxPoints = series.map((d, idx) => ({
    x: xForIndex(idx),
    y: yForTemp(d.maxTemp),
  }));
  const minPoints = series.map((d, idx) => ({
    x: xForIndex(idx),
    y: yForTemp(d.minTemp),
  }));

  // Fill band between min/max
  ctx.save();
  ctx.fillStyle = "rgba(255, 183, 77, 0.12)";
  ctx.beginPath();
  maxPoints.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  for (let idx = minPoints.length - 1; idx >= 0; idx--) {
    const p = minPoints[idx];
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Max temp line
  ctx.save();
  const grad = ctx.createLinearGradient(plotLeft, 0, plotRight, 0);
  grad.addColorStop(0, "#ffb74d");
  grad.addColorStop(1, "#ff5252");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  maxPoints.forEach((p, idx) => {
    if (idx === 0) {
      ctx.moveTo(p.x, p.y);
      return;
    }
    const prev = maxPoints[idx - 1];
    const cx = (prev.x + p.x) / 2;
    ctx.quadraticCurveTo(prev.x, prev.y, cx, (prev.y + p.y) / 2);
    if (idx === maxPoints.length - 1) {
      ctx.quadraticCurveTo(cx, (prev.y + p.y) / 2, p.x, p.y);
    }
  });
  ctx.stroke();
  ctx.restore();

  // Min temp dashed line
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  minPoints.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.restore();

  // Points
  const drawPoint = (x, y, stroke, fill) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < n; i++) {
    drawPoint(maxPoints[i].x, maxPoints[i].y, "rgba(0,0,0,0.35)", "#fff");
    drawPoint(
      minPoints[i].x,
      minPoints[i].y,
      "rgba(0,0,0,0.35)",
      "rgba(255,255,255,0.85)",
    );
  }

  // X labels
  ctx.save();
  ctx.font = "12px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (let i = 0; i < n; i++) {
    const x = xForIndex(i);
    ctx.fillText(series[i].label, x, plotBottom + 10);
  }
  ctx.restore();

  // Tooltip handlers (einmalig)
  if (!forecastCanvas.__hasForecastTooltipHandlers) {
    forecastCanvas.__hasForecastTooltipHandlers = true;

    const hideTooltip = () => {
      if (!forecastCanvasTooltip) return;
      forecastCanvasTooltip.hidden = true;
    };

    forecastCanvas.addEventListener("mouseleave", hideTooltip);
    forecastCanvas.addEventListener("touchend", hideTooltip, {
      passive: true,
    });

    const showAt = (clientX, clientY) => {
      if (!forecastCanvasTooltip) return;
      if (!lastWeeklyForecastSeries) return;
      if (!lastWeeklyForecastLayout) return;

      const { plotLeft, plotRight } = lastWeeklyForecastLayout;
      const n = lastWeeklyForecastSeries.length;
      const xForIndex = (idx) => {
        const plotW = plotRight - plotLeft;
        if (n === 1) return plotLeft + plotW / 2;
        return plotLeft + (plotW * idx) / (n - 1);
      };

      const rect = forecastCanvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const plotX = Math.min(Math.max(x, plotLeft), plotRight);

      let closestIdx = 0;
      let closestDist = Infinity;
      for (let i = 0; i < lastWeeklyForecastSeries.length; i++) {
        const px = xForIndex(i);
        const dist = Math.abs(px - plotX);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = i;
        }
      }

      const d = lastWeeklyForecastSeries[closestIdx];
      const precipText = `${d.precip.toFixed(1)} mm`;
      forecastCanvasTooltip.innerHTML = `
        <div style="font-weight:700; margin-bottom:6px;">${d.label}</div>
        <div>Temp. Max: <strong>${d.maxTemp}°C</strong></div>
        <div>Temp. Min: <strong>${d.minTemp}°C</strong></div>
        <div>Niederschlag: <strong>${precipText}</strong></div>
      `;

      const parentRect = forecastCanvas.parentElement.getBoundingClientRect();
      const relX = clientX - parentRect.left;
      const relY = clientY - parentRect.top;

      const pad = 10;
      const tooltipW = 240;
      const tooltipH = 110;
      const left = Math.min(
        Math.max(relX + 12, pad),
        parentRect.width - tooltipW - pad,
      );
      const top = Math.min(
        Math.max(relY - tooltipH - 12, pad),
        parentRect.height - tooltipH - pad,
      );

      forecastCanvasTooltip.style.left = `${left}px`;
      forecastCanvasTooltip.style.top = `${top}px`;
      forecastCanvasTooltip.hidden = false;
    };

    forecastCanvas.addEventListener("mousemove", (e) => {
      showAt(e.clientX, e.clientY);
    });

    forecastCanvas.addEventListener(
      "touchmove",
      (e) => {
        const t = e.touches?.[0];
        if (!t) return;
        showAt(t.clientX, t.clientY);
      },
      { passive: true },
    );
  }
}

//?####################################################################################################
// Funktion, welche ein Uhrzeit extrahiert. In Berücksichtigung der Zeitzohne
function rawDatetime_in_Time(rawDatetime) {
  return formatUnixInTimezone(rawDatetime, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatHourLabel(rawDatetime) {
  const hourRaw = formatUnixInTimezone(rawDatetime, {
    hour: "2-digit",
    hour12: false,
  });
  const hour = String(hourRaw)
    .replace(/\s*uhr$/i, "")
    .trim();
  return `${hour} Uhr`;
}

function splitVal(val, marker, pos) {
  const elem = val.split(marker);
  const retVal = elem[pos];
  return retVal;
}

//?####################################################################################################
//* Geolocation
function getCurrentLocation() {
  if (open_current_Location_requested === false) {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(showPosition);
      open_current_Location_requested = true;
      createNotification(`Mein Standort wird geladen`, "info", 3000);
    } else {
      createNotification("Geolocation ist nicht verfügbar", "alert", 3000);
      isCurrentLocation = false;
      open_current_Location_requested = false;
    }
  } else {
    createNotification("Lokales Wetter wird bereits angefragt", "alert", 5000);
  }
}

function showPosition(position) {
  const lat = position.coords.latitude.toFixed(1);
  const lon = position.coords.longitude.toFixed(1);
  isCurrentLocation = true;
  ortLabel.innerHTML = "Mein Standort";
  requestWeatherForecast(lat, lon);
}

//?####################################################################################################
// Toast Notification
function createNotification(message, messageType, showTime) {
  // Erstelle Div
  const notifi = document.createElement("div");
  // Füge Klasse hinzu
  notifi.classList.add("toast"); // Messagebox
  notifi.classList.add(messageType); // Messagetypes: alert, info, modal, warning, success
  // Textmessage hinzufügen
  notifi.innerText = message;
  // Dem Toastcontainer das erstelle Toast hinzufügen
  toasts.appendChild(notifi);

  // Nachricht nach festgelegter Zeit wieder entfernen
  setTimeout(() => {
    notifi.remove();
  }, showTime);
}

//?####################################################################################################
// Stadt markieren, diese wird bei Neustart zuerst geladen
function startCity() {
  const cityName = address;
  const arrIndex = findCityIndex(address);
  if (arrIndex === -1) {
    cityList.splice(0, 0, {
      name: cityName,
      lat: currentWeatherSummary?.lat ?? null,
      lon: currentWeatherSummary?.lon ?? null,
      preview: currentWeatherSummary ? { ...currentWeatherSummary } : null,
    });
  } else {
    const cityEntry = cityList[arrIndex];
    cityList.splice(arrIndex, 1);
    cityList.splice(0, 0, cityEntry);
  }
  createNotification(
    `"${cityName}" wird nun immer beim Start angezeigt`,
    "success",
    2000,
  );
  saveCity();
  showSavedCitys();
}

//?####################################################################################################
// sticky-top
window.addEventListener("scroll", () => {
  let scrollHeigth = Math.floor(window.pageYOffset);
  if (scrollHeigth > 100) {
    ortLabel.classList.add("sticky-top");
  } else {
    ortLabel.classList.remove("sticky-top");
  }
});

//?####################################################################################################
// Bei 24 Stunden Anzeige die Werte auf UV, Wind, Wetter etc ändern
function getWeathertype(selectObject) {
  const value = selectObject.value;
  changeWeatherType(value);
}

function changeWeatherType(type) {
  const savedData = JSON.parse(mainData);
  for (let i = 0; i <= 24; i++) {
    index = `hourForecastBlock${i}`;
    document.getElementById(index).hidden = false;
    document.getElementById(index).style.color = "white";
    temp = parseInt(savedData.hourly[i].temp);
    weatherIcon = savedData.hourly[i].weather[0].icon;
    nextUVIndex = savedData.hourly[i].uvi;
    const nextHumidity = savedData.hourly[i].humidity;
    const nextDewPoint = savedData.hourly[i].dew_point.toFixed(0);
    const nextWind = savedData.hourly[i].wind_speed;
    const nextClouds = savedData.hourly[i].clouds;
    let nextRain = 0;

    //* for Rain
    if (savedData.hourly[i].rain) {
      nextRain = savedData.hourly[i].rain;
      nextRain = JSON.stringify(nextRain);
      nextRain = splitVal(nextRain + " ", ":", 1);
      nextRain = splitVal(nextRain + " ", "}", 0);
    }
    //* for Snow
    if (savedData.hourly[i].snow) {
      nextRain = savedData.hourly[i].snow;
      nextRain = JSON.stringify(nextRain);
      nextRain = splitVal(nextRain + " ", ":", 1);
      nextRain = splitVal(nextRain + " ", "}", 0);
    }

    const windgesch = nextWind * 3.6;

    hour = formatHourLabel(savedData.hourly[i].dt);

    index = `hourOutp${i}`;
    document.getElementById(index).innerHTML = hour;
    index = `hourOutpPlus${i}`;
    document.getElementById(index).style.color = "white";

    if (type === "opt_uvindex") {
      document.getElementById(index).innerHTML = `${nextUVIndex}`;
      document.getElementById(index).classList.remove("active");
    }
    if (type === "opt_temp") {
      document.getElementById(index).innerHTML = `${temp}°C`;
      document.getElementById(index).classList.remove("active");
    }
    if (type === "opt_humidity") {
      document.getElementById(index).innerHTML = `${nextHumidity} %`;
      document.getElementById(index).classList.remove("active");
    }
    if (type === "opt_dewPoint") {
      document.getElementById(index).innerHTML = `${nextDewPoint}°C`;
      if (nextDewPoint > 16 && temp > 20) {
        document.getElementById(index).style.color = "orange";
      } else {
        document.getElementById(index).style.color = "white";
      }
      document.getElementById(index).classList.remove("active");
    }

    if (type === "opt_wind") {
      document.getElementById(index).innerHTML = `${windgesch.toFixed(0)}`;
      document.getElementById(index).classList.add("active");
    }
    if (type === "opt_rain") {
      document.getElementById(index).innerHTML = `${nextRain}`;
      document.getElementById(index).classList.add("active");
    }
    if (type === "opt_clouds") {
      document.getElementById(index).innerHTML = `${nextClouds}%`;
      document.getElementById(index).classList.add("active");
    }
    imgSrc = getWeatherIconSrc(weatherIcon);
    document.getElementById(index).src = imgSrc;
    index = `hourForecastImg${i}`;
  }
}

//?####################################################################################################
//?   Animation von Temp
let load = -60;
let intv = undefined;
let is_counting_up = false;

function initUpcountingTemp(temperature) {
  load = -60;
  is_counting_up = false;
  intv = setInterval(function () {
    countingUp(temperature);
  }, 17);
}

function countingUp(temperature) {
  if (is_counting_up === false) {
    is_counting_up = true;
    load = temperature - 50;
  }
  load++;
  if (load === temperature) {
    clearInterval(intv);
    load = temperature;
  }
  tempLabel.innerText = `${load}°C`;
}

//?####################################################################################################
// Air Pollution
function getAirPollutionInfo(latitude, longitude) {
  const pollutionLink = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${latitude}&lon=${longitude}&appid=${ky}`;
  fetch(pollutionLink)
    .then((response) => response.json())
    .then((data) => {
      console.log("air pol", data);

      const airQualiBox = document.getElementById("airQualiBox");
      const airQualityList = [
        "/",
        "SEHR GUT",
        "GUT",
        "MODERAT",
        "SCHLECHT",
        "SEHR SCHLECHT",
      ];
      const airQualityColor = [
        "transparent",
        "green",
        "rgba(144, 238, 144, 0.678)",
        "rgba(255, 196, 0, 0.669)",
        "rgba(180, 89, 9, 0.938)",
        "red",
      ];
      const airQuality = data.list[0].main.aqi;
      document.getElementById("outpAirQuali").innerHTML =
        `${airQuality} - ${airQualityList[airQuality]}`;
      airQualiBox.style.backgroundColor = `${airQualityColor[airQuality]}`;

      infoBtn.classList.remove("active");
      airQualityInfoboxIsVisible = false;
      detailContainer.classList.remove("active");
      const no2 = data.list[0].components.no2;
      const o3 = data.list[0].components.o3;
      const pm2_5 = data.list[0].components.pm2_5;
      const pm10 = data.list[0].components.pm10;

      if (airQuality >= 3) {
        let pollutionArray = [];
        let infostring = "";

        if (no2 >= 100) {
          pollutionArray.push(`Stickstoffdioxid: ${no2} (moderat ab 100) <br>`);
        }
        if (o3 >= 120) {
          pollutionArray.push(`Ozon: ${o3} (moderat ab 120) <br>`);
        }
        if (pm2_5 >= 30) {
          pollutionArray.push(
            `Feinstaub(pm2_5): ${pm2_5} (moderat ab 30) <br>`,
          );
        }
        if (pm10 >= 50) {
          pollutionArray.push(`Feinstaub(pm10): ${pm10} (moderat ab 50) <br>`);
        }

        for (let i = 0; i < pollutionArray.length; i++) {
          infostring = infostring + pollutionArray[i];
        }

        infoBtn.classList.add("active");
        document.getElementById("detainTextAirQuality").innerHTML = infostring;
      }
    })
    .catch((error) => {
      //document.getElementById("errorlog").innerHTML = error + " | " + error.message;
    });
}

//?####################################################################################################
// Toggle Infobox & Alert
function toggleInfoBox() {
  if (airQualityInfoboxIsVisible === false) {
    detailContainer.classList.add("active");
    airQualityInfoboxIsVisible = true;
    infoBtn.innerHTML = "Infos ausblenden";
  } else {
    detailContainer.classList.remove("active");
    airQualityInfoboxIsVisible = false;
    infoBtn.innerHTML = "Mehr Infos";
  }
}

function toggleAlertBox() {
  if (alertInfoboxIsVisible === false) {
    alertDetailContainer.classList.add("active");
    alertInfoboxIsVisible = true;
    btnAlert.innerHTML = "Infos ausblenden";
  } else {
    alertDetailContainer.classList.remove("active");
    alertInfoboxIsVisible = false;
    btnAlert.innerHTML = "Mehr Infos";
  }
}

//* Toggle News
const btnnews = document.getElementById("btnnews");
const newDetailContainer = document.getElementById("newDetailContainer");
let news_are_visible = false;

btnnews.addEventListener("click", () => {
  if (news_are_visible === false) {
    newDetailContainer.classList.add("active");
    news_are_visible = true;
    btnnews.innerHTML = "Infos ausblenden";
  } else {
    newDetailContainer.classList.remove("active");
    news_are_visible = false;
    btnnews.innerHTML = "Mehr Infos";
  }
});

//?####################################################################################################
// Settings

btnSettings.addEventListener("click", () => {
  if (settingsAreVisible === false) {
    settingsAreVisible = true;
    settingWindow.classList.add("active");
  } else {
    settingsAreVisible = false;
    settingWindow.classList.remove("active");
  }
});

btnSaveSettings.addEventListener("click", () => {
  weatherSettings.appeareanceMode = settingsAppearance.value;
  saveSettings();
  settingsAreVisible = false;
  settingWindow.classList.remove("active");
  createNotification("Einstellungen wurden gespeichert", "success", 3000);
});

function changeAppearance(selectObject) {
  const value = selectObject.value;
  setAppearance(value);
}

function setAppearance(value) {
  if (value === "opt_darkmode") {
    theBody.classList.remove("lightMode");
    theBody.classList.remove("normalMode");
    theBody.classList.remove("darkBlue");
    theBody.classList.remove("darkBlue2");
    theBody.classList.add("darkMode");
  }

  if (value === "opt_normal") {
    theBody.classList.remove("darkMode");
    theBody.classList.remove("lightMode");
    theBody.classList.remove("darkBlue");
    theBody.classList.remove("darkBlue2");
    theBody.classList.add("normalMode");
  }

  if (value === "opt_lightmode") {
    theBody.classList.remove("darkMode");
    theBody.classList.remove("normalMode");
    theBody.classList.remove("darkBlue");
    theBody.classList.remove("darkBlue2");
    theBody.classList.add("lightMode");
  }

  if (value === "opt_darkBlue") {
    theBody.classList.remove("darkMode");
    theBody.classList.remove("normalMode");
    theBody.classList.remove("lightMode");
    theBody.classList.remove("darkBlue2");
    theBody.classList.add("darkBlue");
  }

  if (value === "opt_darkBlue2") {
    theBody.classList.remove("darkMode");
    theBody.classList.remove("normalMode");
    theBody.classList.remove("lightMode");
    theBody.classList.remove("darkBlue");
    theBody.classList.add("darkBlue2");
  }
}

if (btn_scroll_up) {
  btn_scroll_up.addEventListener("click", () => {
    window.scroll(0, 0);
  });
}

window.addEventListener("scroll", (e) => {
  if (window.pageYOffset > 400) {
    btn_scroll_up.classList.add("active");
  } else {
    btn_scroll_up.classList.remove("active");
  }
});

function reset_Col() {
  for (let i = 0; i < 7; i++) {
    const balken = document.getElementById(`tempDay${i}`);
    balken.style.height = `0px`;
    balken.style.marginBottom = `0px`;
    balken.style.marginTop = `0px`;
  }
}

function loadSpinner() {
  const loadingDivs = document.querySelectorAll(".loading");
  loadingDivs.forEach((loadingdiv) => {
    loadingdiv.classList.add("active");
    // loadingdiv.innerHTML = '<div class="spinner-loader"><i class="fa-solid fa-cloud"></i></div>'
  });
}

function deleteSpinner() {
  const loadingDivs = document.querySelectorAll(".loading");
  loadingDivs.forEach((loadingdiv) => {
    loadingdiv.classList.remove("active");
  });
}

setInterval(() => {
  const windDeg_minus_20 = windDeg - 20;
  const winDeg_plus_20 = windDeg + 20;
  const randomDirection = parseInt(Math.random() * 2 + 1);
  if (randomDirection === 1) {
    document.getElementById("windDirect").style.transform =
      `rotate(${windDeg_minus_20}deg)`;
  } else {
    document.getElementById("windDirect").style.transform =
      `rotate(${winDeg_plus_20}deg)`;
  }
  setTimeout(() => {
    document.getElementById("windDirect").style.transform =
      `rotate(${windDeg}deg)`;
  }, 1300);
}, 10000);

setInterval(() => {
  calc_time_to_next_sunevent();
}, 1000);

//* LINK - calc_time_to_next_sunevent wird sekündlich aufgerufen
function calc_time_to_next_sunevent() {
  if (sunEvent === "night") {
    const current_timestamp = new Date();
    const duration = minutesDiff(current_timestamp, sunriseRaw);
    sun_event.innerHTML = `Sonne geht in ${duration} auf`;
    sun_event.classList.add("next-morning");
    sun_event.classList.remove("next-night");
  }

  if (sunEvent === "evening") {
    const current_timestamp = new Date();
    const duration = minutesDiff(current_timestamp, next_sunrise);
    sun_event.innerHTML = `Sonne geht in ${duration} auf`;
    sun_event.classList.add("next-morning");
    sun_event.classList.remove("next-night");
  }

  if (sunEvent === "day") {
    const current_timestamp = new Date();
    const duration = minutesDiff(current_timestamp, sunsetRaw);
    sun_event.innerHTML = `Sonne geht in ${duration} unter`;
    sun_event.classList.remove("next-morning");
    sun_event.classList.add("next-night");
  }
}

function minutesDiff(dateTimeValue2, dateTimeValue1) {
  var differenceValue =
    (dateTimeValue2.getTime() - dateTimeValue1.getTime()) / 1000;
  differenceValue /= 60;
  const rawMinuteTime = Math.abs(Math.round(differenceValue));
  const hour = Math.floor(rawMinuteTime / 60);
  const minutes = Math.floor(rawMinuteTime % 60);
  const time = `${add_zero(hour)}:${add_zero(minutes)}`;
  return time;
}

function add_zero(val) {
  if (val < 10) {
    val = `0${val}`;
  }
  return val;
}

btn_show_cityModal.addEventListener("click", () => {
  cityContainer.classList.add("active");
  refreshSavedCityPreviews();
});

document.getElementById("btn_close_cityModal").addEventListener("click", () => {
  cityContainer.classList.remove("active");
});

/////////////////////////////////////

const days = document.querySelectorAll(".day");
const active_forecast = document.getElementById("active_forecast");

days.forEach((day, index) => {
  day.addEventListener("click", () => {
    const savedData = JSON.parse(mainData);
    remove_all_forecast_details();
    const id = day.id;
    document.getElementById(id).style.background = "#0094ff";
    //* Show container and add content
    active_forecast.classList.add("active");
    const summary = savedData.daily[index + 1].summary;
    const forc_desc = savedData.daily[index + 1].weather[0].description;

    const forc_sunrise = rawDatetime_in_Time(
      savedData.daily[index + 1].sunrise,
    );
    const forc_sunset = rawDatetime_in_Time(savedData.daily[index + 1].sunset);

    let forc_rain = savedData.daily[index + 1].rain;
    if (forc_rain === undefined) {
      forc_rain = 0;
    }
    const forc_Uv = savedData.daily[index + 1].uvi;
    const forc_dewPointVal = savedData.daily[index + 1].dew_point.toFixed(0);
    let forc_dewPoint = "";

    if (forc_dewPointVal > 17) {
      forc_dewPoint = `Taupunkt: ${forc_dewPointVal}°C (feuchtwarme Luft)`;
    } else {
      forc_dewPoint = `Taupunkt: ${forc_dewPointVal}°C`;
    }

    let content = `
            <p>${forc_desc}</p>
            <p>Regen: ${forc_rain} mm</p>
            <p>UV: ${forc_Uv}</p>
            <p>${forc_dewPoint}</p>
            <p>Sonnenaufgang: ${forc_sunrise}</p>
            <p>Sonnenuntergang: ${forc_sunset}</p>
            <p>Summary: ${summary}</p>
            `;
    active_forecast.innerHTML = content;
  });
});

function remove_all_forecast_details() {
  active_forecast.innerHTML = "";
  active_forecast.classList.remove("active");
  days.forEach((day) => {
    day.style.background = "rgba(39, 42, 52, 0.637)";
  });
}

active_forecast.addEventListener("click", () => {
  remove_all_forecast_details();
});

//?####################################################################################################
// Wandelt den Monat in den deutschen Namen um
function convert_Month(month) {
  let monthName = "";
  switch (month) {
    case "Jan":
      monthName = "Jan";
      break;
    case "Feb":
      monthName = "Feb";
      break;
    case "Mar":
      monthName = "März";
      break;
    case "Apr":
      monthName = "Apr";
      break;
    case "May":
      monthName = "Mai";
      break;
    case "Jun":
      monthName = "Jun";
      break;
    case "Jul":
      monthName = "Jul";
      break;
    case "Aug":
      monthName = "Aug";
      break;
    case "Sep":
      monthName = "Sep";
      break;
    case "Oct":
      monthName = "Okt";
      break;
    case "Nov":
      monthName = "Nov";
      break;
    case "Dec":
      monthName = "Dez";
      break;
  }
  return monthName;
}
