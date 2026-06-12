(function () {
  const SESSION_KEY = "site-visit-recorded";
  const TILES = {
    light: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  };

  let map = null;
  let tileLayer = null;
  let markersLayer = null;
  let db = null;
  let lastVisitCount = 0;
  let lastLocationCount = 0;
  let firebaseActive = false;

  function t(en, zh) {
    const lang = document.body.dataset.lang || localStorage.getItem("site-lang") || "en";
    return lang === "zh" ? zh : en;
  }

  function isDark() {
    return (
      document.documentElement.getAttribute("data-theme") === "dark" ||
      document.body.classList.contains("quarto-dark")
    );
  }

  function initMap() {
    const el = document.getElementById("visitor-map");
    if (!el || map) return;

    map = L.map(el, {
      center: [22.3, 114.2],
      zoom: 2,
      minZoom: 2,
      maxZoom: 8,
      worldCopyJump: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    tileLayer = L.tileLayer(isDark() ? TILES.dark : TILES.light, {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
      subdomains: "abcd",
      maxZoom: 19,
    }).addTo(map);

    markersLayer = L.layerGroup().addTo(map);
    setTimeout(() => map.invalidateSize(), 200);
  }

  function setTileTheme() {
    if (!map || !tileLayer) return;
    const next = isDark() ? TILES.dark : TILES.light;
    if (tileLayer._url === next) return;
    tileLayer.setUrl(next);
  }

  function updateStats(visitCount, locationCount) {
    const countEl = document.getElementById("visitor-count");
    const locEl = document.getElementById("visitor-locations");
    const statusEl = document.getElementById("visitor-map-status");
    if (!countEl || !locEl) return;

    countEl.textContent = String(visitCount);
    locEl.textContent = String(locationCount);

    if (statusEl) {
      statusEl.textContent =
        visitCount === 0
          ? t("Waiting for visitors…", "等待访客数据…")
          : t("Updated in real time", "实时更新");
    }
  }

  function renderMarkers(visits) {
    if (!markersLayer) return;
    markersLayer.clearLayers();

    const points = Object.values(visits || {}).filter(
      (v) => typeof v.lat === "number" && typeof v.lng === "number"
    );

    const seen = new Set();
    let locationCount = 0;

    points.forEach((visit) => {
      const key = `${visit.lat.toFixed(2)},${visit.lng.toFixed(2)}`;
      if (!seen.has(key)) {
        seen.add(key);
        locationCount += 1;
      }

      const marker = L.circleMarker([visit.lat, visit.lng], {
        radius: 5,
        color: "#3b82f6",
        weight: 1,
        fillColor: "#60a5fa",
        fillOpacity: 0.85,
      });

      const label = [visit.city, visit.country].filter(Boolean).join(", ");
      if (label) marker.bindTooltip(label, { direction: "top", offset: [0, -4] });

      marker.addTo(markersLayer);
    });

    lastVisitCount = points.length;
    lastLocationCount = locationCount;
    updateStats(lastVisitCount, lastLocationCount);
  }

  async function fetchGeo() {
    const providers = [
      async () => {
        const res = await fetch("https://get.geojs.io/v1/ip/geo.json");
        if (!res.ok) throw new Error("geojs failed");
        const data = await res.json();
        return {
          lat: Number(data.latitude),
          lng: Number(data.longitude),
          city: data.city || "",
          country: data.country || "",
        };
      },
      async () => {
        const res = await fetch("https://ipapi.co/json/");
        if (!res.ok) throw new Error("ipapi failed");
        const data = await res.json();
        if (data.error) throw new Error(data.reason || "ipapi failed");
        return {
          lat: data.latitude,
          lng: data.longitude,
          city: data.city || "",
          country: data.country_name || "",
        };
      },
      async () => {
        const res = await fetch(
          "https://ip-api.com/json/?fields=status,country,city,lat,lon"
        );
        if (!res.ok) throw new Error("ip-api failed");
        const data = await res.json();
        if (data.status !== "success") throw new Error("ip-api failed");
        return {
          lat: data.lat,
          lng: data.lon,
          city: data.city || "",
          country: data.country || "",
        };
      },
    ];

    let lastError = null;
    for (const provider of providers) {
      try {
        const geo = await provider();
        if (
          typeof geo.lat === "number" &&
          typeof geo.lng === "number" &&
          !Number.isNaN(geo.lat) &&
          !Number.isNaN(geo.lng)
        ) {
          return geo;
        }
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError || new Error("geo failed");
  }

  function firebaseReady() {
    const cfg = window.FIREBASE_CONFIG;
    return (
      cfg &&
      cfg.enabled &&
      cfg.apiKey &&
      cfg.apiKey !== "YOUR_API_KEY" &&
      cfg.databaseURL &&
      !cfg.databaseURL.includes("YOUR_PROJECT") &&
      typeof firebase !== "undefined"
    );
  }

  function initFirebase() {
    if (!firebaseReady()) return null;
    const cfg = window.FIREBASE_CONFIG;
    if (!firebase.apps.length) {
      firebase.initializeApp(cfg);
    }
    return firebase.database();
  }

  async function recordVisit(database) {
    if (sessionStorage.getItem(SESSION_KEY)) return;
    try {
      const geo = await fetchGeo();
      const ref = database.ref("visits").push();
      await ref.set({
        lat: geo.lat,
        lng: geo.lng,
        city: geo.city,
        country: geo.country,
        ts: Date.now(),
      });
      sessionStorage.setItem(SESSION_KEY, ref.key || "1");
    } catch (e) {
      console.warn("Visitor map: could not record visit", e);
    }
  }

  function showSetupHint() {
    const statusEl = document.getElementById("visitor-map-status");
    if (!statusEl) return;
    statusEl.textContent = t(
      "Enable Firebase in site_libs/firebase-config.js to track visitors",
      "请在 site_libs/firebase-config.js 中启用 Firebase 以记录访客"
    );
    updateStats(0, 0);
  }

  async function showLocalPreview() {
    try {
      const geo = await fetchGeo();
      if (!markersLayer) return;
      const marker = L.circleMarker([geo.lat, geo.lng], {
        radius: 6,
        color: "#3b82f6",
        weight: 2,
        fillColor: "#93c5fd",
        fillOpacity: 0.9,
      });
      const label = [geo.city, geo.country].filter(Boolean).join(", ");
      if (label) marker.bindTooltip(label + t(" (you)", "（你）"), { direction: "top" });
      marker.addTo(markersLayer);
      map.setView([geo.lat, geo.lng], 4);
      updateStats(0, 1);
    } catch (e) {
      updateStats(0, 0);
    }
  }

  function watchTheme() {
    const observer = new MutationObserver(() => setTileTheme());
    observer.observe(document.body, { attributes: true, attributeFilter: ["class", "data-lang"] });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "lang"] });
  }

  async function boot() {
    const section = document.getElementById("visitor-map-section");
    if (!section) return;

    initMap();
    watchTheme();

    db = initFirebase();
    if (db) {
      firebaseActive = true;
      db.ref("visits").on("value", (snap) => renderMarkers(snap.val() || {}));
      const statusEl = document.getElementById("visitor-map-status");
      if (statusEl) statusEl.textContent = t("Updated in real time", "实时更新");
      await recordVisit(db);
    } else {
      showSetupHint();
      await showLocalPreview();
    }

    document.querySelectorAll(".site-lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setTimeout(() => {
          if (firebaseActive) {
            updateStats(lastVisitCount, lastLocationCount);
          } else {
            showSetupHint();
          }
        }, 0);
      });
    });
  }

  function start() {
    if (typeof L === "undefined") {
      setTimeout(start, 80);
      return;
    }
    boot();
  }

  document.addEventListener("DOMContentLoaded", start);
})();
