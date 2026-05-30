// app.js - Logistics AI Route Suggestion Assistant Logic
// -------------------------------------------------------------
// 1. DATA AND CONSTANTS
// -------------------------------------------------------------
const HUBS = {
  "Shanghai (CNSHA)": { id: "CNSHA", name: "Shanghai, CN", coords: [31.2304, 121.4737], type: "Seaport / Air Hub" },
  "Rotterdam (NLRTM)": { id: "NLRTM", name: "Rotterdam, NL", coords: [51.9244, 4.4777], type: "Seaport / Rail Yard" },
  "Los Angeles (USLAX)": { id: "USLAX", name: "Los Angeles, US", coords: [34.0522, -118.2437], type: "Seaport / Air Hub" },
  "Hamburg (DEHAM)": { id: "DEHAM", name: "Hamburg, DE", coords: [53.5511, 9.9937], type: "Seaport / Rail Hub" },
  "New York (USNYC)": { id: "USNYC", name: "New York, US", coords: [40.7128, -74.0060], type: "Seaport / Airport" },
  "Singapore (SGSIN)": { id: "SGSIN", name: "Singapore, SG", coords: [1.3521, 103.8198], type: "Seaport / Air Hub" },
  "Sydney (AUSYD)": { id: "AUSYD", name: "Sydney, AU", coords: [-33.8688, 151.2093], type: "Seaport" },
  "Mumbai (INBOM)": { id: "INBOM", name: "Mumbai, IN", coords: [19.0760, 72.8777], type: "Seaport / Airport" },
  "Cape Town (ZACPT)": { id: "ZACPT", name: "Cape Town, ZA", coords: [-33.9249, 18.4241], type: "Seaport" },
  "Tokyo (TYO)": { id: "TYO", name: "Tokyo, JP", coords: [35.6762, 139.6503], type: "Seaport / Air Hub" }
};
// Route coordinates with specific intermediate nodes for realistic shipping lanes
const ROUTING_LANES = {
  // Shanghai -> Rotterdam
  "CNSHA-NLRTM": {
    optimal: [
      [31.23, 121.47], // Shanghai
      [1.35, 103.82],  // Singapore
      [12.18, 51.24],  // Gulf of Aden
      [29.97, 32.53],  // Suez Canal
      [36.14, -5.35],  // Gibraltar
      [51.92, 4.48]    // Rotterdam
    ],
    express: [
      [31.23, 121.47], // Shanghai Air
      [25.20, 55.27],  // Dubai Airport (Cargo Stop)
      [50.11, 8.68],   // Frankfurt Airport
      [51.92, 4.48]    // Rotterdam Hub
    ],
    budget: [
      [31.23, 121.47], // Shanghai Rail Yard
      [43.83, 87.62],  // Urumqi Hub
      [55.75, 37.62],  // Moscow Depot
      [52.23, 21.01],  // Warsaw Terminal
      [51.92, 4.48]    // Rotterdam Hub
    ]
  },
  // Shanghai -> Los Angeles
  "CNSHA-USLAX": {
    optimal: [
      [31.23, 121.47],
      [35.68, 139.69], // Tokyo Port
      [21.31, -157.86], // Honolulu Port
      [34.05, -118.24] // LA
    ],
    express: [
      [31.23, 121.47],
      [34.05, -118.24] // Direct Air Flight
    ],
    budget: [
      [31.23, 121.47],
      [45.0, 160.0],   // North Pacific Lane
      [34.05, -118.24]
    ]
  },
  // Mumbai -> Rotterdam
  "INBOM-NLRTM": {
    optimal: [
      [19.08, 72.88],
      [12.18, 51.24],  // Gulf of Aden
      [29.97, 32.53],  // Suez
      [36.14, -5.35],  // Gibraltar
      [51.92, 4.48]
    ],
    express: [
      [19.08, 72.88],
      [25.20, 55.27],  // Dubai
      [51.92, 4.48]
    ],
    budget: [
      [19.08, 72.88],
      [-33.92, 18.42], // Cape Town (Avoid Suez fees)
      [14.69, -17.44], // Dakar Port
      [51.92, 4.48]
    ]
  }
};
// -------------------------------------------------------------
// 2. STATE STORES
// -------------------------------------------------------------
let pendingValidations = [
  {
    id: "SR-9481",
    date: "2026-05-30",
    origin: "Shanghai (CNSHA)",
    destination: "Rotterdam (NLRTM)",
    cargo: "Refrigerated",
    weight: 18500,
    urgency: "Medium",
    temp: "Chilled (4°C)",
    avoidTolls: false,
    preferRail: false,
    minimizeBorder: false,
    suggestions: [
      {
        type: "Optimal",
        name: "Multimodal Canal Path",
        mode: "Sea-Rail-Road",
        eta: 14.5,
        cost: 18450,
        co2: 2.4,
        co2Saved: 35,
        risk: "Low Risk (98%)",
        riskDesc: "Stable weather lanes. Sea ports operational.",
        legs: [
          { from: "Shanghai Hub", to: "Singapore Port", mode: "Sea", eta: 4.0 },
          { from: "Singapore Port", to: "Rotterdam Port", mode: "Sea", eta: 9.0 },
          { from: "Rotterdam Port", to: "Rotterdam Client Depot", mode: "Road", eta: 1.5 }
        ],
        costs: { Fuel: 7200, Tolls: 450, PortFees: 6800, Handling: 4000 }
      },
      {
        type: "Express",
        name: "Direct Air Flight",
        mode: "Air-Road",
        eta: 3.2,
        cost: 41200,
        co2: 12.8,
        co2Saved: -150,
        risk: "Medium Risk (88%)",
        riskDesc: "Air congestion at Frankfurt Hub.",
        legs: [
          { from: "Shanghai Airport", to: "Frankfurt Airport", mode: "Air", eta: 2.0 },
          { from: "Frankfurt Airport", to: "Rotterdam Depot", mode: "Road", eta: 1.2 }
        ],
        costs: { Fuel: 18000, Tolls: 200, PortFees: 15000, Handling: 8000 }
      },
      {
        type: "Budget",
        name: "Trans-Siberian Rail Line",
        mode: "Rail-Road",
        eta: 18.0,
        cost: 12800,
        co2: 1.1,
        co2Saved: 70,
        risk: "Low Risk (92%)",
        riskDesc: "Customs checkpoints may delay transit by 24h.",
        legs: [
          { from: "Shanghai Yard", to: "Moscow Station", mode: "Rail", eta: 10.0 },
          { from: "Moscow Station", to: "Duisburg Depot", mode: "Rail", eta: 6.0 },
          { from: "Duisburg Depot", to: "Rotterdam Client Depot", mode: "Road", eta: 2.0 }
        ],
        costs: { Fuel: 3000, Tolls: 800, PortFees: 4000, Handling: 5000 }
      }
    ],
    selectedSuggestionIndex: 0
  },
  {
    id: "SR-9482",
    date: "2026-05-30",
    origin: "Shanghai (CNSHA)",
    destination: "Los Angeles (USLAX)",
    cargo: "Standard",
    weight: 24000,
    urgency: "High",
    temp: "Ambient",
    avoidTolls: false,
    preferRail: true,
    minimizeBorder: false,
    suggestions: [
      {
        type: "Optimal",
        name: "Pacific Express Lane",
        mode: "Sea-Road",
        eta: 11.2,
        cost: 14200,
        co2: 1.8,
        co2Saved: 28,
        risk: "Low Risk (96%)",
        riskDesc: "Calm sea state in Pacific crossing.",
        legs: [
          { from: "Shanghai Port", to: "Port of LA", mode: "Sea", eta: 10.0 },
          { from: "Port of LA", to: "LA Logistics Center", mode: "Road", eta: 1.2 }
        ],
        costs: { Fuel: 5000, Tolls: 200, PortFees: 6000, Handling: 3000 }
      },
      {
        type: "Express",
        name: "Polar Route Air Freight",
        mode: "Air-Road",
        eta: 1.8,
        cost: 38500,
        co2: 14.5,
        co2Saved: -180,
        risk: "Low Risk (95%)",
        riskDesc: "Clear flight path, fast customs clearance.",
        legs: [
          { from: "Shanghai Pudong Int'l", to: "LAX Cargo Terminal", mode: "Air", eta: 1.0 },
          { from: "LAX Cargo Terminal", to: "LA Logistics Center", mode: "Road", eta: 0.8 }
        ],
        costs: { Fuel: 16000, Tolls: 100, PortFees: 14400, Handling: 8000 }
      },
      {
        type: "Budget",
        name: "Slow-Steam Ocean Transit",
        mode: "Sea-Rail",
        eta: 16.5,
        cost: 9500,
        co2: 1.2,
        co2Saved: 52,
        risk: "Medium Risk (89%)",
        riskDesc: "Minor delays expected at Port of LA berth operations.",
        legs: [
          { from: "Shanghai Port", to: "Port of Long Beach", mode: "Sea", eta: 15.0 },
          { from: "Port of Long Beach", to: "LA Yard", mode: "Rail", eta: 1.5 }
        ],
        costs: { Fuel: 3000, Tolls: 100, PortFees: 4000, Handling: 2400 }
      }
    ],
    selectedSuggestionIndex: 0
  },
  {
    id: "SR-9483",
    date: "2026-05-29",
    origin: "Mumbai (INBOM)",
    destination: "Rotterdam (NLRTM)",
    cargo: "Hazardous",
    weight: 9000,
    urgency: "Medium",
    temp: "Ambient",
    avoidTolls: true,
    preferRail: false,
    minimizeBorder: true,
    suggestions: [
      {
        type: "Optimal",
        name: "Suez Hazardous Certified Lane",
        mode: "Sea-Rail-Road",
        eta: 12.8,
        cost: 21500,
        co2: 1.9,
        co2Saved: 15,
        risk: "Low Risk (94%)",
        riskDesc: "Hazmat cargo certified vessels only.",
        legs: [
          { from: "Nhava Sheva Port (Mumbai)", to: "Suez Canal", mode: "Sea", eta: 4.5 },
          { from: "Suez Canal", to: "Rotterdam Port", mode: "Sea", eta: 7.0 },
          { from: "Rotterdam Port", to: "Hazardous Warehouse", mode: "Road", eta: 1.3 }
        ],
        costs: { Fuel: 8500, Tolls: 0, PortFees: 8000, Handling: 5000 }
      },
      {
        type: "Express",
        name: "Hazmat Air Charter",
        mode: "Air-Road",
        eta: 4.5,
        cost: 54000,
        co2: 9.6,
        co2Saved: -120,
        risk: "High Risk (78%)",
        riskDesc: "Permits required at transshipment points.",
        legs: [
          { from: "Mumbai Cargo Air", to: "Liege Airport (LGG)", mode: "Air", eta: 3.0 },
          { from: "Liege Airport (LGG)", to: "Rotterdam Depot", mode: "Road", eta: 1.5 }
        ],
        costs: { Fuel: 20000, Tolls: 0, PortFees: 22000, Handling: 12000 }
      },
      {
        type: "Budget",
        name: "Cape Route Ocean Cargo",
        mode: "Sea-Road",
        eta: 22.0,
        cost: 16800,
        co2: 2.2,
        co2Saved: 30,
        risk: "Low Risk (93%)",
        riskDesc: "Longer transit, routes around South Africa.",
        legs: [
          { from: "Nhava Sheva Port", to: "Cape Town Port", mode: "Sea", eta: 10.0 },
          { from: "Cape Town Port", to: "Rotterdam Port", mode: "Sea", eta: 11.0 },
          { from: "Rotterdam Port", to: "Hazardous Warehouse", mode: "Road", eta: 1.0 }
        ],
        costs: { Fuel: 7000, Tolls: 0, PortFees: 5800, Handling: 4000 }
      }
    ],
    selectedSuggestionIndex: 0
  },
  {
    id: "SR-9484",
    date: "2026-05-29",
    origin: "Hamburg (DEHAM)",
    destination: "New York (USNYC)",
    cargo: "Fragile",
    weight: 4200,
    urgency: "Critical",
    temp: "Ambient",
    avoidTolls: false,
    preferRail: false,
    minimizeBorder: false,
    suggestions: [
      {
        type: "Optimal",
        name: "North Atlantic Premium Sea Link",
        mode: "Sea-Road",
        eta: 9.5,
        cost: 11200,
        co2: 0.9,
        co2Saved: 20,
        risk: "Low Risk (97%)",
        riskDesc: "Climate-controlled shock absorbing container utilized.",
        legs: [
          { from: "Hamburg Port", to: "New York Port", mode: "Sea", eta: 8.5 },
          { from: "New York Port", to: "Manhattan Art Depot", mode: "Road", eta: 1.0 }
        ],
        costs: { Fuel: 3000, Tolls: 200, PortFees: 5000, Handling: 3000 }
      },
      {
        type: "Express",
        name: "Direct Air Express",
        mode: "Air-Road",
        eta: 1.5,
        cost: 29500,
        co2: 5.4,
        co2Saved: -250,
        risk: "Low Risk (98%)",
        riskDesc: "Fast transit, minimal handling risk.",
        legs: [
          { from: "Hamburg Airport", to: "JFK Airport (New York)", mode: "Air", eta: 0.8 },
          { from: "JFK Airport", to: "Manhattan Art Depot", mode: "Road", eta: 0.7 }
        ],
        costs: { Fuel: 11000, Tolls: 100, PortFees: 12400, Handling: 6000 }
      },
      {
        type: "Budget",
        name: "Consolidated Atlantic Sea Freight",
        mode: "Sea-Road",
        eta: 12.0,
        cost: 7200,
        co2: 0.75,
        co2Saved: 35,
        risk: "Medium Risk (85%)",
        riskDesc: "Cargo consolidation center increases handling frequency.",
        legs: [
          { from: "Hamburg Port", to: "Port of Newark", mode: "Sea", eta: 10.5 },
          { from: "Port of Newark", to: "Manhattan Art Depot", mode: "Road", eta: 1.5 }
        ],
        costs: { Fuel: 2000, Tolls: 200, PortFees: 3000, Handling: 2000 }
      }
    ],
    selectedSuggestionIndex: 1 // Staff selected Express initially for Critical
  },
  {
    id: "SR-9485",
    date: "2026-05-28",
    origin: "Sydney (AUSYD)",
    destination: "Singapore (SGSIN)",
    cargo: "Oversized",
    weight: 45000,
    urgency: "Low",
    temp: "Ambient",
    avoidTolls: false,
    preferRail: false,
    minimizeBorder: false,
    suggestions: [
      {
        type: "Optimal",
        name: "Direct Heavy Lift Ocean",
        mode: "Sea-Road",
        eta: 8.8,
        cost: 24500,
        co2: 3.2,
        co2Saved: 10,
        risk: "Low Risk (98%)",
        riskDesc: "Heavy lift vessel secured. Port cranes scheduled.",
        legs: [
          { from: "Port of Sydney", to: "Port of Singapore", mode: "Sea", eta: 8.0 },
          { from: "Port of Singapore", to: "Jurong Industrial Hub", mode: "Road", eta: 0.8 }
        ],
        costs: { Fuel: 9500, Tolls: 0, PortFees: 8000, Handling: 7000 }
      },
      {
        type: "Express",
        name: "Charter Cargo Airfreight",
        mode: "Air-Road",
        eta: 3.5,
        cost: 89000,
        co2: 24.0,
        co2Saved: -350,
        risk: "Medium Risk (90%)",
        riskDesc: "AN-124 cargo aircraft booking required.",
        legs: [
          { from: "Sydney Airport", to: "Changi Airport", mode: "Air", eta: 2.0 },
          { from: "Changi Airport", to: "Jurong Industrial Hub", mode: "Road", eta: 1.5 }
        ],
        costs: { Fuel: 45000, Tolls: 0, PortFees: 24000, Handling: 20000 }
      },
      {
        type: "Budget",
        name: "Slow-Steam RORO Carrier",
        mode: "Sea-Road",
        eta: 11.5,
        cost: 19800,
        co2: 2.6,
        co2Saved: 32,
        risk: "Low Risk (95%)",
        riskDesc: "Roll-on roll-off transport, secure handling.",
        legs: [
          { from: "Port of Sydney", to: "Port of Singapore RORO", mode: "Sea", eta: 11.0 },
          { from: "Port of Singapore RORO", to: "Jurong Industrial Hub", mode: "Road", eta: 0.5 }
        ],
        costs: { Fuel: 7800, Tolls: 0, PortFees: 6000, Handling: 6000 }
      }
    ],
    selectedSuggestionIndex: 0
  }
];
let shipmentHistory = [
  {
    id: "SR-9475",
    date: "2026-05-27",
    origin: "Shanghai (CNSHA)",
    destination: "Rotterdam (NLRTM)",
    cargo: "Standard",
    weight: 22000,
    urgency: "Medium",
    temp: "Ambient",
    cost: 18200,
    eta: 14.5,
    co2Saved: 32,
    status: "Approved",
    selectedRoute: "Optimal - Multimodal Canal Path",
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: "2026-05-27 09:12 AM" },
      { actor: "Sarah Jenkins (Operations)", action: "Approved Optimal Route without modifications", time: "2026-05-27 10:45 AM" }
    ],
    suggestions: [] // Collapsed/hidden for space
  },
  {
    id: "SR-9476",
    date: "2026-05-26",
    origin: "Cape Town (ZACPT)",
    destination: "Hamburg (DEHAM)",
    cargo: "Refrigerated",
    weight: 12000,
    urgency: "Low",
    temp: "Chilled (2°C)",
    cost: 15400,
    eta: 21.0,
    co2Saved: 54,
    status: "In Transit",
    selectedRoute: "Budget - Slow-Steam Eco Link",
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: "2026-05-26 11:22 AM" },
      { actor: "David Miller (Logistics Tech)", action: "Approved Budget Route to save fuel emissions", time: "2026-05-26 02:15 PM" }
    ]
  },
  {
    id: "SR-9477",
    date: "2026-05-25",
    origin: "Los Angeles (USLAX)",
    destination: "Tokyo (TYO)",
    cargo: "Hazardous",
    weight: 8500,
    urgency: "High",
    temp: "Ambient",
    cost: 42300,
    eta: 2.2,
    co2Saved: -120,
    status: "In Transit",
    selectedRoute: "Express - Hazmat Air Corridor",
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: "2026-05-25 04:30 PM" },
      { actor: "Sarah Jenkins (Operations)", action: "Approved Express Route (Customer authorized urgent air surcharge)", time: "2026-05-25 05:02 PM" }
    ]
  },
  {
    id: "SR-9478",
    date: "2026-05-24",
    origin: "Rotterdam (NLRTM)",
    destination: "Singapore (SGSIN)",
    cargo: "Fragile",
    weight: 3100,
    urgency: "Medium",
    temp: "Ambient",
    cost: 16500,
    eta: 13.8,
    co2Saved: 22,
    status: "Delivered",
    selectedRoute: "Optimal - Maritime Rail Intermodal",
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: "2026-05-24 08:05 AM" },
      { actor: "Sarah Jenkins (Operations)", action: "Approved Optimal Route", time: "2026-05-24 09:30 AM" }
    ]
  },
  {
    id: "SR-9479",
    date: "2026-05-24",
    origin: "Mumbai (INBOM)",
    destination: "Sydney (AUSYD)",
    cargo: "Standard",
    weight: 32000,
    urgency: "Low",
    temp: "Ambient",
    cost: 11400,
    eta: 16.5,
    co2Saved: 48,
    status: "Delivered",
    selectedRoute: "Budget - Direct Ocean Link",
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: "2026-05-24 10:15 AM" },
      { actor: "Sarah Jenkins (Operations)", action: "Approved Budget Route", time: "2026-05-24 11:20 AM" }
    ]
  },
  {
    id: "SR-9480",
    date: "2026-05-23",
    origin: "New York (USNYC)",
    destination: "Hamburg (DEHAM)",
    cargo: "Oversized",
    weight: 29000,
    urgency: "High",
    temp: "Ambient",
    cost: 32100,
    eta: 11.5,
    co2Saved: 0,
    status: "Rejected",
    selectedRoute: "Optimal - Heavy Sea Bridge",
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: "2026-05-23 01:45 PM" },
      { actor: "Sarah Jenkins (Operations)", action: "Rejected: Vessel space unavailable. Scheduling next week.", time: "2026-05-23 03:00 PM" }
    ]
  }
];
// Active route selection state for suggest panel
let activeGeneratedSuggestions = null;
let activeSelectedSuggestionType = "Optimal"; // 'Optimal' | 'Express' | 'Budget'
// Maps references
let dashboardMap = null;
let suggestionMap = null;
let modalMap = null;
// Map layers trackers
let dashboardMapLayerGroup = null;
let suggestionMapLayerGroup = null;
let modalMapLayerGroup = null;
// Chart references
let modeSharePieChart = null;
let routeCostChart = null;
let monthlySavingsChart = null;
let costCategoryBarChart = null;
let carbonIntensityChart = null;
// -------------------------------------------------------------
// 3. MAP RENDERING UTILITIES
// -------------------------------------------------------------
// Generate curved paths to simulate flight paths or shipping lanes
function getRoutePoints(originKey, destKey, routeType) {
  // Try to find hardcoded lanes
  const laneKey = `${HUBS[originKey]?.id}-${HUBS[destKey]?.id}`;
  const reverseLaneKey = `${HUBS[destKey]?.id}-${HUBS[originKey]?.id}`;
  
  if (ROUTING_LANES[laneKey]) {
    const rawCoords = ROUTING_LANES[laneKey][routeType.toLowerCase()];
    return rawCoords;
  }
  if (ROUTING_LANES[reverseLaneKey]) {
    // Reverse coordinates
    const rawCoords = [...ROUTING_LANES[reverseLaneKey][routeType.toLowerCase()]];
    return rawCoords.reverse();
  }
  // Fallback: Generate curved paths using a math-based curve interpolation
  const start = HUBS[originKey]?.coords;
  const end = HUBS[destKey]?.coords;
  if (!start || !end) return [];
  const points = [];
  const segments = 10;
  const lat1 = start[0];
  const lon1 = start[1];
  const lat2 = end[0];
  const lon2 = end[1];
  // Adjust bend direction depending on route type
  let bendMultiplier = 0.15;
  if (routeType === "Express") bendMultiplier = 0.05; // flatter (air direct)
  if (routeType === "Budget") bendMultiplier = 0.25;  // more curved (rail detour)
  // Standard midpoint coordinates
  const midLat = (lat1 + lat2) / 2 + (lon2 - lon1) * bendMultiplier;
  const midLon = (lon1 + lon2) / 2 - (lat2 - lat1) * bendMultiplier;
  // Quad Bezier Curve interpolation
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const lat = (1 - t) * (1 - t) * lat1 + 2 * (1 - t) * t * midLat + t * t * lat2;
    const lon = (1 - t) * (1 - t) * lon1 + 2 * (1 - t) * t * midLon + t * t * lon2;
    points.push([lat, lon]);
  }
  return points;
}
// Custom icons for map markers
function createMarkerIcon(color, label) {
  return L.divIcon({
    className: 'custom-map-marker',
    html: `<div style="background-color: ${color}; width: 12px; height: 12px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 8px rgba(0,0,0,0.4);"></div>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6]
  });
}
function initializeMaps() {
  // Leaflet loads by default and attaches to L global variable.
  // 1. Dashboard map
  if (document.getElementById('dashboard-map') && !dashboardMap) {
    dashboardMap = L.map('dashboard-map', {
      zoomControl: false,
      attributionControl: false
    }).setView([20, 10], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19
    }).addTo(dashboardMap);
    dashboardMapLayerGroup = L.layerGroup().addTo(dashboardMap);
    renderDashboardMapRoutes();
  }
  // 2. Suggestion Page map
  if (document.getElementById('suggestion-map') && !suggestionMap) {
    suggestionMap = L.map('suggestion-map', {
      zoomControl: true,
      attributionControl: false
    }).setView([20, 10], 2);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19
    }).addTo(suggestionMap);
    suggestionMapLayerGroup = L.layerGroup().addTo(suggestionMap);
  }
}
// Render active shipments lines on dashboard map
function renderDashboardMapRoutes() {
  if (!dashboardMapLayerGroup) return;
  dashboardMapLayerGroup.clearLayers();
  const colors = {
    "Approved": "#3b82f6",
    "In Transit": "#2563eb",
    "Delivered": "#10b981",
    "Pending Review": "#f59e0b",
    "Rejected": "#ef4444"
  };
  // Plot some active lines from shipmentHistory and pendingValidations
  let count = 0;
  const items = [...pendingValidations.slice(0, 2), ...shipmentHistory.slice(0, 4)];
  
  items.forEach(item => {
    const origin = HUBS[item.origin];
    const dest = HUBS[item.destination];
    if (!origin || !dest) return;
    const points = getRoutePoints(item.origin, item.destination, "Optimal");
    if (points.length === 0) return;
    // Draw line
    const color = colors[item.status] || "#3b82f6";
    const line = L.polyline(points, {
      color: color,
      weight: 2,
      opacity: 0.6,
      dashArray: item.status === "Pending Review" ? "5, 5" : null
    }).addTo(dashboardMapLayerGroup);
    // Bind tooltip
    line.bindTooltip(`${item.id}: ${origin.name} → ${dest.name} (${item.cargo})`, { sticky: true });
    // Add markers
    L.circleMarker(origin.coords, { radius: 4, color: "#10b981", fillColor: "#10b981", fillOpacity: 0.9 }).addTo(dashboardMapLayerGroup);
    L.circleMarker(dest.coords, { radius: 4, color: "#ef4444", fillColor: "#ef4444", fillOpacity: 0.9 }).addTo(dashboardMapLayerGroup);
    
    count++;
  });
}
// Draw paths for Route Suggestion panel
function drawSuggestionRoutes(originKey, destKey, selectedType = "Optimal") {
  if (!suggestionMap || !suggestionMapLayerGroup) return;
  suggestionMapLayerGroup.clearLayers();
  const routeTypes = ["Optimal", "Express", "Budget"];
  const colorMap = {
    Optimal: "#2563eb",  // Royal Blue
    Express: "#8b5cf6",  // Purple
    Budget: "#10b981"   // Emerald Green
  };
  const origin = HUBS[originKey];
  const dest = HUBS[destKey];
  if (!origin || !dest) return;
  // Add origin marker
  L.marker(origin.coords, {
    icon: L.divIcon({
      className: 'marker-origin',
      html: `<div style="background-color: #10b981; width: 14px; height: 14px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 8px rgba(0,0,0,0.3);"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7]
    })
  }).bindPopup(`<b>Origin Hub:</b> ${origin.name}<br>${origin.type}`)
    .addTo(suggestionMapLayerGroup);
  // Add dest marker
  L.marker(dest.coords, {
    icon: L.divIcon({
      className: 'marker-dest',
      html: `<div style="background-color: #ef4444; width: 14px; height: 14px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 8px rgba(0,0,0,0.3);"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7]
    })
  }).bindPopup(`<b>Destination Hub:</b> ${dest.name}<br>${dest.type}`)
    .addTo(suggestionMapLayerGroup);
  // Draw lines for all 3 routes (grayed out if not selected, colored if selected)
  let activePolyline = null;
  const bounds = L.latLngBounds([origin.coords, dest.coords]);
  routeTypes.forEach(type => {
    const points = getRoutePoints(originKey, destKey, type);
    if (points.length === 0) return;
    const isActive = type === selectedType;
    const color = isActive ? colorMap[type] : "#cbd5e1";
    const weight = isActive ? 4 : 2;
    const opacity = isActive ? 0.9 : 0.4;
    const zIndex = isActive ? 999 : 100;
    const polyline = L.polyline(points, {
      color: color,
      weight: weight,
      opacity: opacity,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(suggestionMapLayerGroup);
    // Expand bounds to cover actual curvature points
    points.forEach(pt => bounds.extend(pt));
    if (isActive) {
      activePolyline = polyline;
      
      // Draw intermediate nodes as small dots
      points.slice(1, -1).forEach((pt, idx) => {
        L.circleMarker(pt, {
          radius: 4,
          color: colorMap[type],
          fillColor: "#fff",
          fillOpacity: 1,
          weight: 2
        }).bindPopup(`Transit waypoint ${idx + 1}`)
          .addTo(suggestionMapLayerGroup);
      });
    }
  });
  // Fit bounds with comfortable padding
  suggestionMap.fitBounds(bounds, { padding: [50, 50] });
}
// -------------------------------------------------------------
// 4. CHARTS CONFIGURATION
// -------------------------------------------------------------
function initializeCharts() {
  // 1. Dashboard Mode Share (Doughnut)
  const modeCtx = document.getElementById('modeSharePieChart');
  if (modeCtx) {
    if (modeSharePieChart) modeSharePieChart.destroy();
    modeSharePieChart = new Chart(modeCtx, {
      type: 'doughnut',
      data: {
        labels: ['Sea', 'Rail', 'Road', 'Air'],
        datasets: [{
          data: [45, 25, 20, 10],
          backgroundColor: ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 12,
              font: { family: 'Inter', size: 10 },
              color: '#64748b'
            }
          }
        },
        cutout: '70%'
      }
    });
  }
  // 2. Analytics view charts
  const analyticsCtxLine = document.getElementById('monthlySavingsChart');
  if (analyticsCtxLine) {
    if (monthlySavingsChart) monthlySavingsChart.destroy();
    monthlySavingsChart = new Chart(analyticsCtxLine, {
      type: 'line',
      data: {
        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
        datasets: [
          {
            label: 'AI Optimized Cost ($)',
            data: [142000, 153000, 138000, 149000, 142860],
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.05)',
            fill: true,
            tension: 0.3,
            borderWidth: 3
          },
          {
            label: 'Traditional Courier Cost ($)',
            data: [176000, 189000, 168000, 183000, 178500],
            borderColor: '#94a3b8',
            borderDash: [5, 5],
            fill: false,
            tension: 0.3,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { font: { family: 'Inter', size: 11 }, color: '#64748b' }
          }
        },
        scales: {
          y: {
            ticks: { font: { family: 'Inter' }, color: '#64748b' },
            grid: { color: 'rgba(226, 232, 240, 0.5)' }
          },
          x: {
            ticks: { font: { family: 'Inter' }, color: '#64748b' },
            grid: { display: false }
          }
        }
      }
    });
  }
  const analyticsCtxBar = document.getElementById('costCategoryBarChart');
  if (analyticsCtxBar) {
    if (costCategoryBarChart) costCategoryBarChart.destroy();
    costCategoryBarChart = new Chart(analyticsCtxBar, {
      type: 'bar',
      data: {
        labels: ['Fuel', 'Tolls & Taxes', 'Port & Terminal Fees', 'Labor & Handling'],
        datasets: [{
          label: 'Percentage Allocation (%)',
          data: [35, 12, 33, 20],
          backgroundColor: ['#2563eb', '#f59e0b', '#3b82f6', '#8b5cf6'],
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            max: 100,
            ticks: { font: { family: 'Inter' }, color: '#64748b' },
            grid: { color: 'rgba(226, 232, 240, 0.5)' }
          },
          x: {
            ticks: { font: { family: 'Inter' }, color: '#64748b' },
            grid: { display: false }
          }
        }
      }
    });
  }
  const analyticsCtxIntensity = document.getElementById('carbonIntensityChart');
  if (analyticsCtxIntensity) {
    if (carbonIntensityChart) carbonIntensityChart.destroy();
    carbonIntensityChart = new Chart(analyticsCtxIntensity, {
      type: 'bar',
      data: {
        labels: ['Air Cargo', 'Road Freight', 'Rail Cargo', 'Sea Container'],
        datasets: [{
          label: 'Carbon Intensity (gCO₂e / ton-km)',
          data: [500, 80, 15, 10],
          backgroundColor: ['#8b5cf6', '#f59e0b', '#10b981', '#2563eb'],
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            ticks: { font: { family: 'Inter' }, color: '#64748b' },
            grid: { color: 'rgba(226, 232, 240, 0.5)' }
          },
          y: {
            ticks: { font: { family: 'Inter' }, color: '#64748b' },
            grid: { display: false }
          }
        }
      }
    });
  }
}
// Render dynamic detail cost breakdown chart for a generated suggestion
function updateRouteCostChart(costs) {
  const ctx = document.getElementById('routeCostChart');
  if (!ctx) return;
  const data = {
    labels: Object.keys(costs),
    datasets: [{
      label: 'Cost allocation ($)',
      data: Object.values(costs),
      backgroundColor: [
        'rgba(37, 99, 235, 0.75)',  // Fuel
        'rgba(245, 158, 11, 0.75)',  // Tolls
        'rgba(59, 130, 246, 0.75)',  // Port Fees
        'rgba(139, 92, 246, 0.75)'  // Handling
      ],
      borderWidth: 1,
      borderColor: '#ffffff',
      borderRadius: 6
    }]
  };
  if (routeCostChart) {
    routeCostChart.data = data;
    routeCostChart.update();
  } else {
    routeCostChart = new Chart(ctx, {
      type: 'bar',
      data: data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            ticks: { font: { family: 'Inter', size: 10 }, color: '#64748b' },
            grid: { color: 'rgba(226, 232, 240, 0.5)' }
          },
          x: {
            ticks: { font: { family: 'Inter', size: 10 }, color: '#64748b' },
            grid: { display: false }
          }
        }
      }
    });
  }
}
// -------------------------------------------------------------
// 5. VIEW NAVIGATION CONTROLLER
// -------------------------------------------------------------
function switchTab(viewId) {
  // Update view panel classes
  const panels = document.querySelectorAll('.view-panel');
  panels.forEach(p => p.classList.remove('active'));
  const activePanel = document.getElementById(`${viewId}-view`);
  if (activePanel) activePanel.classList.add('active');
  // Update navigation items classes
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    if (item.getAttribute('data-target') === viewId) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });
  // Breadcrumb update
  const titleMap = {
    dashboard: "Dashboard Overview",
    suggest: "Route Suggestion Engine",
    validation: "Staff Validation Queue",
    history: "Shipment History Log",
    analytics: "Operations Analytics"
  };
  document.getElementById('current-page-title').innerText = titleMap[viewId] || "Dashboard";
  // Trigger leaflet redraw if switching to panels containing maps
  if (viewId === 'dashboard') {
    setTimeout(() => {
      if (dashboardMap) dashboardMap.invalidateSize();
    }, 200);
  } else if (viewId === 'suggest') {
    setTimeout(() => {
      if (suggestionMap) {
        suggestionMap.invalidateSize();
        // If we already have generated suggestions, redraw them
        if (activeGeneratedSuggestions) {
          const originVal = document.getElementById('shipment-origin').value;
          const destVal = document.getElementById('shipment-destination').value;
          drawSuggestionRoutes(originVal, destVal, activeSelectedSuggestionType);
        }
      }
    }, 200);
  }
  // Close mobile sidebar if open
  document.querySelector('.sidebar').classList.remove('mobile-open');
}
// -------------------------------------------------------------
// 6. ROUTE SUGGESTION GENERATOR ALGORITHM
// -------------------------------------------------------------
function populateHubDropdowns() {
  const originSelect = document.getElementById('shipment-origin');
  const destSelect = document.getElementById('shipment-destination');
  if (!originSelect || !destSelect) return;
  originSelect.innerHTML = '<option value="" disabled selected>Select Origin</option>';
  destSelect.innerHTML = '<option value="" disabled selected>Select Destination</option>';
  Object.keys(HUBS).forEach(hubKey => {
    const hub = HUBS[hubKey];
    const optionHTML = `<option value="${hubKey}">${hubKey} - ${hub.name}</option>`;
    originSelect.insertAdjacentHTML('beforeend', optionHTML);
    
    const optionHTMLDest = `<option value="${hubKey}">${hubKey} - ${hub.name}</option>`;
    destSelect.insertAdjacentHTML('beforeend', optionHTMLDest);
  });
}
function generateSuggestions() {
  const originKey = document.getElementById('shipment-origin').value;
  const destKey = document.getElementById('shipment-destination').value;
  const cargoType = document.getElementById('shipment-cargo').value;
  const weight = parseFloat(document.getElementById('shipment-weight').value);
  const urgency = document.getElementById('shipment-urgency').value;
  const temp = document.getElementById('shipment-temp').value;
  if (originKey === destKey) {
    alert("Origin and destination hubs must be different.");
    return;
  }
  // UI state updates: Loading animation on generate button
  const btn = document.getElementById('btn-generate-route');
  const originalHTML = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Analyzing routing grids...`;
  setTimeout(() => {
    // Math logic based on coordinates and input weights
    const oCoords = HUBS[originKey].coords;
    const dCoords = HUBS[destKey].coords;
    // Calculate simple haversine distance estimate in km
    const distanceKm = Math.round(calculateDistance(oCoords[0], oCoords[1], dCoords[0], dCoords[1]));
    // Pricing factors
    let cargoMultiplier = 1.0;
    if (cargoType === "Refrigerated") cargoMultiplier = 1.35;
    if (cargoType === "Hazardous") cargoMultiplier = 1.5;
    if (cargoType === "Oversized") cargoMultiplier = 1.8;
    if (cargoType === "Fragile") cargoMultiplier = 1.25;
    const urgencyMultiplier = urgency === "Critical" ? 2.5 : urgency === "High" ? 1.6 : urgency === "Low" ? 0.8 : 1.0;
    const baseRatePerKm = 0.85;
    // Define 3 suggestions
    // 1. OPTIMAL (Balanced Sea/Rail/Road)
    const optCost = Math.round(distanceKm * baseRatePerKm * cargoMultiplier * urgencyMultiplier * 0.95);
    const optEta = parseFloat(((distanceKm / 800) * 1.5).toFixed(1)); // Average truck/moderate sea speeds
    const optCo2 = parseFloat(((distanceKm * 0.15 * weight) / 1000000).toFixed(1));
    // 2. EXPRESS (Air / Direct Express)
    const expCost = Math.round(distanceKm * baseRatePerKm * cargoMultiplier * urgencyMultiplier * 2.2);
    const expEta = parseFloat(((distanceKm / 4000) + 1.2).toFixed(1)); // Air speeds + handling delays
    const expCo2 = parseFloat(((distanceKm * 0.85 * weight) / 1000000).toFixed(1));
    // 3. BUDGET (Eco slow sea / rail)
    const budCost = Math.round(distanceKm * baseRatePerKm * cargoMultiplier * urgencyMultiplier * 0.65);
    const budEta = parseFloat(((distanceKm / 500) * 1.8).toFixed(1)); // Slow transit
    const budCo2 = parseFloat(((distanceKm * 0.05 * weight) / 1000000).toFixed(1));
    // Generate intermediate legs
    const optimalLegs = [
      { from: `${originKey.split(" ")[0]} Hub`, to: `Transit Hub Alpha`, mode: "Rail", eta: parseFloat((optEta * 0.3).toFixed(1)) },
      { from: `Transit Hub Alpha`, to: `Port Beta`, mode: "Sea", eta: parseFloat((optEta * 0.5).toFixed(1)) },
      { from: `Port Beta`, to: `${destKey.split(" ")[0]} Hub`, mode: "Road", eta: parseFloat((optEta * 0.2).toFixed(1)) }
    ];
    const expressLegs = [
      { from: `${originKey.split(" ")[0]} Airport`, to: `${destKey.split(" ")[0]} Airport`, mode: "Air", eta: parseFloat((expEta * 0.7).toFixed(1)) },
      { from: `${destKey.split(" ")[0]} Airport`, to: `${destKey.split(" ")[0]} Depot`, mode: "Road", eta: parseFloat((expEta * 0.3).toFixed(1)) }
    ];
    const budgetLegs = [
      { from: `${originKey.split(" ")[0]} Terminal`, to: `${destKey.split(" ")[0]} Rail Terminal`, mode: "Rail", eta: parseFloat((budEta * 0.8).toFixed(1)) },
      { from: `${destKey.split(" ")[0]} Rail Terminal`, to: `${destKey.split(" ")[0]} Hub`, mode: "Road", eta: parseFloat((budEta * 0.2).toFixed(1)) }
    ];
    activeGeneratedSuggestions = {
      origin: originKey,
      destination: destKey,
      cargo: cargoType,
      weight: weight,
      urgency: urgency,
      temp: temp,
      avoidTolls: document.getElementById('avoid-tolls').checked,
      preferRail: document.getElementById('prefer-rail').checked,
      minimizeBorder: document.getElementById('minimize-border').checked,
      suggestions: [
        {
          type: "Optimal",
          name: "Optimal Multimodal Connection",
          mode: "Sea-Rail-Road",
          eta: optEta,
          cost: optCost,
          co2: optCo2,
          co2Saved: 34,
          risk: "Low Risk (96%)",
          riskDesc: "Recommended route with best economic balance.",
          legs: optimalLegs,
          costs: { Fuel: Math.round(optCost * 0.4), Tolls: Math.round(optCost * 0.1), PortFees: Math.round(optCost * 0.3), Handling: Math.round(optCost * 0.2) }
        },
        {
          type: "Express",
          name: "Express Air Link",
          mode: "Air-Road",
          eta: expEta,
          cost: expCost,
          co2: expCo2,
          co2Saved: -180,
          risk: "Medium Risk (89%)",
          riskDesc: "Fastest option, subject to cargo flight slot changes.",
          legs: expressLegs,
          costs: { Fuel: Math.round(expCost * 0.5), Tolls: Math.round(expCost * 0.05), PortFees: Math.round(expCost * 0.3), Handling: Math.round(expCost * 0.15) }
        },
        {
          type: "Budget",
          name: "Eco Slow Rail & Sea Link",
          mode: "Rail-Road",
          eta: budEta,
          cost: budCost,
          co2: budCo2,
          co2Saved: 68,
          risk: "Low Risk (94%)",
          riskDesc: "Slow steam transit minimizes fuel surcharges.",
          legs: budgetLegs,
          costs: { Fuel: Math.round(budCost * 0.25), Tolls: Math.round(budCost * 0.15), PortFees: Math.round(budCost * 0.3), Handling: Math.round(budCost * 0.3) }
        }
      ]
    };
    btn.disabled = false;
    btn.innerHTML = originalHTML;
    // Show suggestion cards & details panel
    document.getElementById('ai-results-container').classList.remove('hidden');
    document.getElementById('map-placeholder-info').classList.add('hidden');
    document.getElementById('route-details-panel').classList.remove('hidden');
    // Populate route cards
    renderRouteCards();
    
    // Select Optimal route by default
    selectRouteCard("Optimal");
  }, 1200);
}
// Spherical law of cosines to calculate distance
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
function renderRouteCards() {
  const listContainer = document.getElementById('route-cards-list');
  listContainer.innerHTML = '';
  if (!activeGeneratedSuggestions) return;
  activeGeneratedSuggestions.suggestions.forEach(sug => {
    const isActive = sug.type === activeSelectedSuggestionType;
    const cardHTML = `
      <div class="route-card ${isActive ? 'active' : ''}" onclick="app.selectRouteCard('${sug.type}')">
        <div class="rc-header">
          <span class="rc-title">${sug.type} Route</span>
          <span class="rc-mode">${sug.mode}</span>
        </div>
        <div class="rc-grid">
          <div class="rc-metric">
            <span class="rc-lbl">ETA</span>
            <span class="rc-val">${sug.eta} Days</span>
          </div>
          <div class="rc-metric">
            <span class="rc-lbl">Optimized Cost</span>
            <span class="rc-val cost">$${sug.cost.toLocaleString()}</span>
          </div>
          <div class="rc-metric">
            <span class="rc-lbl">Emissions</span>
            <span class="rc-val co2">${sug.co2} t CO₂e</span>
          </div>
          <div class="rc-metric">
            <span class="rc-lbl">Risk</span>
            <span class="rc-val">${sug.risk.split(" ")[0]}</span>
          </div>
        </div>
      </div>
    `;
    listContainer.insertAdjacentHTML('beforeend', cardHTML);
  });
}
function selectRouteCard(type) {
  activeSelectedSuggestionType = type;
  renderRouteCards();
  if (!activeGeneratedSuggestions) return;
  const suggestion = activeGeneratedSuggestions.suggestions.find(s => s.type === type);
  if (!suggestion) return;
  // Render detail panel texts
  document.getElementById('details-route-name').innerText = `${suggestion.type} - ${suggestion.name}`;
  document.getElementById('details-route-summary').innerText = `${activeGeneratedSuggestions.origin} to ${activeGeneratedSuggestions.destination} via ${suggestion.mode}`;
  document.getElementById('details-co2').innerText = `${suggestion.co2} Tons CO₂e`;
  
  if (suggestion.co2Saved > 0) {
    document.getElementById('details-co2-saved').innerText = `🌿 ${suggestion.co2Saved}% saved vs standard carrier routes`;
    document.getElementById('details-co2-saved').className = "metric-sub text-success";
  } else {
    document.getElementById('details-co2-saved').innerText = `▲ ${Math.abs(suggestion.co2Saved)}% increase due to air freight`;
    document.getElementById('details-co2-saved').className = "metric-sub text-danger";
  }
  document.getElementById('details-risk').innerText = suggestion.risk;
  document.getElementById('details-risk-desc').innerText = suggestion.riskDesc;
  // Render Legs Timeline
  const timeline = document.getElementById('details-timeline-steps');
  timeline.innerHTML = '';
  suggestion.legs.forEach(leg => {
    const modeClass = leg.mode.toLowerCase();
    const legHTML = `
      <div class="timeline-item ${modeClass}">
        <div class="timeline-badge"></div>
        <div class="timeline-content">
          <div class="tl-header">
            <span class="tl-title">${leg.from} → ${leg.to}</span>
            <span class="tl-badge-mode ${modeClass}">${leg.mode}</span>
          </div>
          <div class="tl-body">Estimated Transit: ${leg.eta} Days | Carrier Scheduling: Scheduled</div>
        </div>
      </div>
    `;
    timeline.insertAdjacentHTML('beforeend', legHTML);
  });
  // Update Detail Cost Chart
  updateRouteCostChart(suggestion.costs);
  // Re-draw map path
  drawSuggestionRoutes(activeGeneratedSuggestions.origin, activeGeneratedSuggestions.destination, type);
}
// Submit newly generated suggestions into staff validation queue
function submitGeneratedToValidation() {
  if (!activeGeneratedSuggestions) return;
  const currentCount = pendingValidations.length;
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const newId = `SR-${randomSuffix}`;
  // Assemble full validation object
  const newValidationItem = {
    id: newId,
    date: new Date().toISOString().split('T')[0],
    origin: activeGeneratedSuggestions.origin,
    destination: activeGeneratedSuggestions.destination,
    cargo: activeGeneratedSuggestions.cargo,
    weight: activeGeneratedSuggestions.weight,
    urgency: activeGeneratedSuggestions.urgency,
    temp: activeGeneratedSuggestions.temp,
    avoidTolls: activeGeneratedSuggestions.avoidTolls,
    preferRail: activeGeneratedSuggestions.preferRail,
    minimizeBorder: activeGeneratedSuggestions.minimizeBorder,
    suggestions: activeGeneratedSuggestions.suggestions,
    selectedSuggestionIndex: activeGeneratedSuggestions.suggestions.findIndex(s => s.type === activeSelectedSuggestionType)
  };
  pendingValidations.unshift(newValidationItem);
  // Update Validation tab numbers and badge
  updateValidationUI();
  updateDashboardValidationQueue();
  alert(`Shipment route suggestions submitted to Validation Queue under ID: ${newId}. Swapping view.`);
  // Reset suggestion generator
  activeGeneratedSuggestions = null;
  document.getElementById('ai-results-container').classList.add('hidden');
  document.getElementById('map-placeholder-info').classList.remove('hidden');
  document.getElementById('route-details-panel').classList.add('hidden');
  document.getElementById('shipment-form').reset();
  switchTab('validation');
}
// -------------------------------------------------------------
// 7. STAFF VALIDATIONS INTERFACE CONTROLLER
// -------------------------------------------------------------
function updateValidationUI(filter = 'all') {
  const container = document.getElementById('validation-list-container');
  if (!container) return;
  container.innerHTML = '';
  // Calculate statistics counts
  const allCount = pendingValidations.length;
  const urgentCount = pendingValidations.filter(p => p.urgency === "High" || p.urgency === "Critical").length;
  const normalCount = allCount - urgentCount;
  document.getElementById('count-all').innerText = allCount;
  document.getElementById('count-urgent').innerText = urgentCount;
  document.getElementById('count-normal').innerText = normalCount;
  document.getElementById('validation-badge').innerText = allCount;
  document.getElementById('dashboard-pending-count').innerText = allCount;
  if (allCount === 0) {
    container.innerHTML = `
      <div class="grid-card p-6 flex-center text-center">
        <i data-lucide="shield-check" style="width: 48px; height: 48px; stroke: var(--success); margin-bottom: 12px;"></i>
        <h4>Validation Queue Clear</h4>
        <p class="text-muted text-sm">All AI generated route suggestions have been manually reviewed and approved.</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }
  // Filter list
  let items = pendingValidations;
  if (filter === 'High') {
    items = pendingValidations.filter(p => p.urgency === "High" || p.urgency === "Critical");
  } else if (filter === 'Standard') {
    items = pendingValidations.filter(p => p.urgency !== "High" && p.urgency !== "Critical");
  }
  items.forEach((item, idx) => {
    // Build options side-by-side
    let cardsHTML = '';
    item.suggestions.forEach((sug, sIdx) => {
      const isSelected = sIdx === item.selectedSuggestionIndex;
      cardsHTML += `
        <div class="val-route-option ${isSelected ? 'recommended' : ''}" onclick="app.setValidationSelectedRoute(${idx}, ${sIdx})">
          <div class="vro-name">${sug.type} Route (${sug.name})</div>
          <span class="vro-mode">${sug.mode}</span>
          <div class="vro-metrics">
            <div class="vro-metric-row">
              <span class="vro-lbl">Cost:</span>
              <span class="vro-val cost">$${sug.cost.toLocaleString()}</span>
            </div>
            <div class="vro-metric-row">
              <span class="vro-lbl">ETA:</span>
              <span class="vro-val">${sug.eta} Days</span>
            </div>
            <div class="vro-metric-row">
              <span class="vro-lbl">CO2 Emissions:</span>
              <span class="vro-val co2">${sug.co2} t CO₂e</span>
            </div>
            <div class="vro-metric-row">
              <span class="vro-lbl">Reliability:</span>
              <span class="vro-val">${sug.risk.split(" ")[0]}</span>
            </div>
          </div>
        </div>
      `;
    });
    const cardHTML = `
      <div class="validation-card">
        <div class="val-top">
          <span class="val-shipment-id">Shipment ${item.id}</span>
          <div class="val-shipment-meta">
            <div class="val-meta-item"><i data-lucide="map-pin"></i> <b>Origin:</b> ${item.origin}</div>
            <div class="val-meta-item"><i data-lucide="navigation"></i> <b>Dest:</b> ${item.destination}</div>
            <div class="val-meta-item"><i data-lucide="package"></i> <b>Cargo:</b> ${item.cargo} (${item.weight.toLocaleString()} kg)</div>
            <div class="val-meta-item"><i data-lucide="alert-circle"></i> <b>Urgency:</b> <span class="badge badge-urgency-${item.urgency}">${item.urgency}</span></div>
          </div>
        </div>
        <div class="val-body">
          <div class="val-routes-comparison">
            ${cardsHTML}
          </div>
          
          <div class="val-actions">
            <div class="val-comment-box">
              <i data-lucide="message-square" class="text-muted"></i>
              <input type="text" class="val-comment-input" id="comment-${idx}" placeholder="Add operational notes or overrides justification...">
            </div>
            <div class="val-buttons">
              <button class="btn btn-secondary btn-sm" onclick="app.openModifyModal(${idx})">
                <i data-lucide="edit-3"></i> Modify Suggestion
              </button>
              <button class="btn btn-secondary btn-sm text-danger" onclick="app.processApproval(${idx}, 'Rejected')">
                <i data-lucide="x-circle"></i> Reject
              </button>
              <button class="btn btn-primary btn-sm" onclick="app.processApproval(${idx}, 'Approved')">
                <i data-lucide="check-square"></i> Approve Selection
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    container.insertAdjacentHTML('beforeend', cardHTML);
  });
  lucide.createIcons();
}
function setValidationSelectedRoute(itemIdx, sIdx) {
  pendingValidations[itemIdx].selectedSuggestionIndex = sIdx;
  updateValidationUI();
}
function processApproval(itemIdx, action) {
  const item = pendingValidations[itemIdx];
  const comment = document.getElementById(`comment-${itemIdx}`).value || "Direct operational validation.";
  
  if (action === "Approved") {
    const selectedRoute = item.suggestions[item.selectedSuggestionIndex];
    
    // Add to history
    const historyItem = {
      id: item.id,
      date: item.date,
      origin: item.origin,
      destination: item.destination,
      cargo: item.cargo,
      weight: item.weight,
      urgency: item.urgency,
      temp: item.temp,
      cost: selectedRoute.cost,
      eta: selectedRoute.eta,
      co2Saved: selectedRoute.co2Saved,
      status: "Approved",
      selectedRoute: `${selectedRoute.type} - ${selectedRoute.name}`,
      auditTrail: [
        { actor: "AI Route Engine", action: "Generated suggestions", time: `${item.date} 09:00 AM` },
        { actor: "Sarah Jenkins (Operations)", action: `Approved ${selectedRoute.type} Route. Notes: ${comment}`, time: new Date().toLocaleString() }
      ]
    };
    
    shipmentHistory.unshift(historyItem);
  } else {
    // Rejected
    const historyItem = {
      id: item.id,
      date: item.date,
      origin: item.origin,
      destination: item.destination,
      cargo: item.cargo,
      weight: item.weight,
      urgency: item.urgency,
      temp: item.temp,
      cost: 0,
      eta: 0,
      co2Saved: 0,
      status: "Rejected",
      selectedRoute: "None - Cancelled",
      auditTrail: [
        { actor: "AI Route Engine", action: "Generated suggestions", time: `${item.date} 09:00 AM` },
        { actor: "Sarah Jenkins (Operations)", action: `Rejected suggestion. Reason: ${comment}`, time: new Date().toLocaleString() }
      ]
    };
    shipmentHistory.unshift(historyItem);
  }
  // Remove from validation queue
  pendingValidations.splice(itemIdx, 1);
  // Update UI components
  updateValidationUI();
  updateDashboardValidationQueue();
  renderDashboardRecentTable();
  renderHistoryTable();
  initializeCharts(); // redraw dashboard stats
  renderDashboardMapRoutes();
}
// Manual Override Modals
function openModifyModal(idx) {
  const item = pendingValidations[idx];
  const selectedRoute = item.suggestions[item.selectedSuggestionIndex];
  document.getElementById('modify-shipment-idx').value = idx;
  document.getElementById('modify-mode').value = selectedRoute.mode;
  document.getElementById('modify-cost').value = selectedRoute.cost;
  document.getElementById('modify-eta').value = selectedRoute.eta;
  document.getElementById('modify-justification').value = '';
  document.getElementById('modify-modal').classList.add('active');
}
function closeModifyModal() {
  document.getElementById('modify-modal').classList.remove('active');
}
function saveModifiedRoute() {
  const idx = parseInt(document.getElementById('modify-shipment-idx').value);
  const item = pendingValidations[idx];
  const selectedRoute = item.suggestions[item.selectedSuggestionIndex];
  const newMode = document.getElementById('modify-mode').value;
  const newCost = parseInt(document.getElementById('modify-cost').value);
  const newEta = parseFloat(document.getElementById('modify-eta').value);
  const justification = document.getElementById('modify-justification').value;
  // Perform modification
  selectedRoute.mode = newMode;
  selectedRoute.cost = newCost;
  selectedRoute.eta = newEta;
  selectedRoute.name += " (Staff Modified)";
  
  // Custom update calculations for segment fees
  selectedRoute.costs = {
    Fuel: Math.round(newCost * 0.35),
    Tolls: Math.round(newCost * 0.15),
    PortFees: Math.round(newCost * 0.25),
    Handling: Math.round(newCost * 0.25)
  };
  alert("Route modified with operational overrides. Committing approval.");
  // Save to history immediately as approved with modifications
  const historyItem = {
    id: item.id,
    date: item.date,
    origin: item.origin,
    destination: item.destination,
    cargo: item.cargo,
    weight: item.weight,
    urgency: item.urgency,
    temp: item.temp,
    cost: newCost,
    eta: newEta,
    co2Saved: selectedRoute.co2Saved,
    status: "Approved",
    selectedRoute: `${selectedRoute.type} - ${selectedRoute.name}`,
    auditTrail: [
      { actor: "AI Route Engine", action: "Generated suggestions", time: `${item.date} 09:00 AM` },
      { actor: "Sarah Jenkins (Operations)", action: `Modified mode to ${newMode}, Cost override to $${newCost}, ETA to ${newEta} Days. Justification: ${justification}`, time: new Date().toLocaleString() }
    ]
  };
  shipmentHistory.unshift(historyItem);
  pendingValidations.splice(idx, 1);
  closeModifyModal();
  updateValidationUI();
  updateDashboardValidationQueue();
  renderDashboardRecentTable();
  renderHistoryTable();
  initializeCharts();
  renderDashboardMapRoutes();
}
// -------------------------------------------------------------
// 8. SHIPMENT HISTORY CONTROLLER & FILTERS
// -------------------------------------------------------------
function renderHistoryTable(data = shipmentHistory) {
  const tbody = document.getElementById('history-table-body');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" style="text-align: center; color: var(--text-muted); padding: 24px;">No historical matching shipments found.</td></tr>`;
    return;
  }
  data.forEach((item, idx) => {
    // Find index of item in global history array (for modal mapping)
    const globalIdx = shipmentHistory.findIndex(h => h.id === item.id);
    const costHTML = item.cost > 0 ? `$${item.cost.toLocaleString()}` : "—";
    const etaHTML = item.eta > 0 ? `${item.eta} d` : "—";
    const co2HTML = item.co2Saved !== 0 ? (item.co2Saved > 0 ? `🌿 +${item.co2Saved}%` : `▲ ${item.co2Saved}%`) : "—";
    const co2Class = item.co2Saved > 0 ? "text-success" : "text-danger";
    const lastAudit = item.auditTrail[item.auditTrail.length - 1];
    const rowHTML = `
      <tr>
        <td class="id-link"><a href="#" onclick="event.preventDefault(); app.openHistoryDetails(${globalIdx})">${item.id}</a></td>
        <td>${item.date}</td>
        <td><b>${item.origin.split(" ")[0]} Hub</b></td>
        <td><b>${item.destination.split(" ")[0]} Hub</b></td>
        <td>${item.cargo}</td>
        <td>${item.weight.toLocaleString()} kg</td>
        <td>${etaHTML}</td>
        <td class="id-link">${costHTML}</td>
        <td class="${co2Class} font-semibold">${co2HTML}</td>
        <td><span class="badge badge-status-${item.status.replace(" ", "")}">${item.status}</span></td>
        <td style="max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${lastAudit.action}">
          <b>${lastAudit.actor}:</b> ${lastAudit.action}
        </td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="app.openHistoryDetails(${globalIdx})">Details</button>
        </td>
      </tr>
    `;
    tbody.insertAdjacentHTML('beforeend', rowHTML);
  });
}
function filterHistory() {
  const searchQuery = document.getElementById('history-search').value.toLowerCase();
  const cargoFilter = document.getElementById('history-filter-cargo').value;
  const statusFilter = document.getElementById('history-filter-status').value;
  const filtered = shipmentHistory.filter(item => {
    const matchesSearch = item.id.toLowerCase().includes(searchQuery) ||
                          item.origin.toLowerCase().includes(searchQuery) ||
                          item.destination.toLowerCase().includes(searchQuery) ||
                          item.cargo.toLowerCase().includes(searchQuery) ||
                          item.selectedRoute.toLowerCase().includes(searchQuery);
    const matchesCargo = cargoFilter === "All" || item.cargo === cargoFilter;
    const matchesStatus = statusFilter === "All" || item.status === statusFilter;
    return matchesSearch && matchesCargo && matchesStatus;
  });
  renderHistoryTable(filtered);
}
// -------------------------------------------------------------
// 9. DETAILS MODALS FOR HISTORY ENTRIES
// -------------------------------------------------------------
function openHistoryDetails(globalIdx) {
  const item = shipmentHistory[globalIdx];
  if (!item) return;
  // Set modal text contents
  document.getElementById('modal-shipment-id').innerText = `Shipment ${item.id} Overview`;
  document.getElementById('modal-origin').innerText = item.origin;
  document.getElementById('modal-destination').innerText = item.destination;
  document.getElementById('modal-cargo').innerText = item.cargo;
  document.getElementById('modal-weight').innerText = `${item.weight.toLocaleString()} kg`;
  document.getElementById('modal-urgency').innerText = item.urgency;
  document.getElementById('modal-temp').innerText = item.temp || "Ambient";
  document.getElementById('modal-cost').innerText = item.cost > 0 ? `$${item.cost.toLocaleString()}` : "—";
  document.getElementById('modal-eta').innerText = item.eta > 0 ? `${item.eta} Days` : "—";
  // Build audit logs
  const auditContainer = document.getElementById('modal-audit-trail');
  auditContainer.innerHTML = '';
  item.auditTrail.forEach(log => {
    let typeClass = 'pending';
    let iconClass = 'clock';
    if (log.action.includes("Approved")) { typeClass = 'approved'; iconClass = 'check'; }
    if (log.action.includes("Rejected")) { typeClass = 'rejected'; iconClass = 'x'; }
    const auditHTML = `
      <div class="audit-item ${typeClass}">
        <div class="audit-icon"><i data-lucide="${iconClass}"></i></div>
        <div class="audit-content">
          <span class="audit-actor">${log.actor}</span>: ${log.action}
          <span class="audit-time">${log.time}</span>
        </div>
      </div>
    `;
    auditContainer.insertAdjacentHTML('beforeend', auditHTML);
  });
  // Open modal
  const modal = document.getElementById('shipment-modal');
  modal.classList.add('active');
  // Trigger icons update inside modal
  lucide.createIcons();
  // Draw Leaflet path inside modal
  setTimeout(() => {
    if (!modalMap) {
      modalMap = L.map('modal-map', {
        zoomControl: false,
        attributionControl: false
      }).setView([20, 10], 2);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19
      }).addTo(modalMap);
      modalMapLayerGroup = L.layerGroup().addTo(modalMap);
    } else {
      modalMap.invalidateSize();
      modalMapLayerGroup.clearLayers();
    }
    const origin = HUBS[item.origin];
    const dest = HUBS[item.destination];
    if (origin && dest) {
      // Add markers
      L.marker(origin.coords, {
        icon: createMarkerIcon("#10b981", "O")
      }).addTo(modalMapLayerGroup);
      L.marker(dest.coords, {
        icon: createMarkerIcon("#ef4444", "D")
      }).addTo(modalMapLayerGroup);
      // Determine path type
      let pathType = "Optimal";
      if (item.selectedRoute.includes("Express")) pathType = "Express";
      if (item.selectedRoute.includes("Budget")) pathType = "Budget";
      const points = getRoutePoints(item.origin, item.destination, pathType);
      if (points.length > 0) {
        L.polyline(points, {
          color: pathType === "Express" ? "#8b5cf6" : pathType === "Budget" ? "#10b981" : "#2563eb",
          weight: 4
        }).addTo(modalMapLayerGroup);
        const bounds = L.latLngBounds(points);
        modalMap.fitBounds(bounds, { padding: [30, 30] });
      }
    }
  }, 300);
  // Build legs timeline for modal if suggestions details are present
  const timelineSteps = document.getElementById('modal-timeline-steps');
  timelineSteps.innerHTML = '';
  if (item.suggestions && item.suggestions.length > 0) {
    const activeIdx = item.suggestions.findIndex(s => `${s.type} - ${s.name}` === item.selectedRoute);
    const activeRoute = item.suggestions[activeIdx >= 0 ? activeIdx : 0];
    
    activeRoute.legs.forEach(leg => {
      const modeClass = leg.mode.toLowerCase();
      const legHTML = `
        <div class="timeline-item ${modeClass}">
          <div class="timeline-badge"></div>
          <div class="timeline-content">
            <div class="tl-header">
              <span class="tl-title">${leg.from} → ${leg.to}</span>
              <span class="tl-badge-mode ${modeClass}">${leg.mode}</span>
            </div>
            <div class="tl-body">Lead Time: ${leg.eta} Days</div>
          </div>
        </div>
      `;
      timelineSteps.insertAdjacentHTML('beforeend', legHTML);
    });
  } else {
    // Fallback static milestones if details aren't stored
    const pathType = item.selectedRoute.includes("Express") ? "Air Corridor" : item.selectedRoute.includes("Budget") ? "Rail Cargo" : "Maritime Canal Route";
    timelineSteps.innerHTML = `
      <div class="timeline-item sea">
        <div class="timeline-badge"></div>
        <div class="timeline-content">
          <div class="tl-header">
            <span class="tl-title">${item.origin.split(" ")[0]} Hub → ${item.destination.split(" ")[0]} Destination</span>
            <span class="tl-badge-mode sea">Multimodal</span>
          </div>
          <div class="tl-body">Carrier transit path via ${pathType} committed.</div>
        </div>
      </div>
    `;
  }
}
function closeModal() {
  document.getElementById('shipment-modal').classList.remove('active');
}
// -------------------------------------------------------------
// 10. DASHBOARD QUICK WIDGETS
// -------------------------------------------------------------
function updateDashboardValidationQueue() {
  const container = document.getElementById('quick-validation-list');
  if (!container) return;
  container.innerHTML = '';
  const subset = pendingValidations.slice(0, 3);
  if (subset.length === 0) {
    container.innerHTML = `<p class="text-sm text-muted text-center py-4">No validations pending review.</p>`;
    return;
  }
  subset.forEach((item, idx) => {
    const itemIdx = pendingValidations.findIndex(p => p.id === item.id);
    const selectedRoute = item.suggestions[item.selectedSuggestionIndex];
    const html = `
      <div class="quick-val-item">
        <div class="quick-val-info">
          <span class="quick-val-route">${item.origin.split(" ")[0]} → ${item.destination.split(" ")[0]}</span>
          <span class="quick-val-sub">${item.cargo} | ${selectedRoute.mode} | $${selectedRoute.cost.toLocaleString()}</span>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="app.switchTab('validation')">
          Review
        </button>
      </div>
    `;
    container.insertAdjacentHTML('beforeend', html);
  });
}
function renderDashboardRecentTable() {
  const tbody = document.getElementById('dashboard-recent-table');
  if (!tbody) return;
  tbody.innerHTML = '';
  // Gather 5 most recent shipments combined
  const list = [...pendingValidations, ...shipmentHistory].slice(0, 5);
  list.forEach(item => {
    // Find active route cost
    let costHTML = "—";
    let modeHTML = "—";
    if (item.status === "Pending Review") {
      const sug = item.suggestions[item.selectedSuggestionIndex];
      costHTML = `$${sug.cost.toLocaleString()}`;
      modeHTML = sug.mode;
    } else {
      costHTML = item.cost > 0 ? `$${item.cost.toLocaleString()}` : "—";
      modeHTML = item.selectedRoute.split(" - ")[0];
    }
    const html = `
      <tr>
        <td class="id-link">${item.id}</td>
        <td><b>${item.origin.split(" ")[0]}</b> to <b>${item.destination.split(" ")[0]}</b></td>
        <td>${item.cargo}</td>
        <td><span class="badge badge-urgency-${item.urgency}">${item.urgency}</span></td>
        <td><span class="rc-mode">${modeHTML}</span></td>
        <td class="id-link">${costHTML}</td>
        <td><span class="badge badge-status-${item.status.replace(" ", "")}">${item.status}</span></td>
      </tr>
    `;
    tbody.insertAdjacentHTML('beforeend', html);
  });
}
// -------------------------------------------------------------
// 11. INITIALIZATION & EVENTS BINDING
// -------------------------------------------------------------
function setupClock() {
  const clockEl = document.getElementById('live-time');
  if (!clockEl) return;
  const updateClock = () => {
    const now = new Date();
    // Simulate timezone logic if required, else use standard format
    const options = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    clockEl.querySelector('span').innerText = now.toLocaleDateString('en-US', options);
  };
  updateClock();
  setInterval(updateClock, 60000);
}
function bindDOMEvents() {
  // Mobile menu toggle
  const mobileToggle = document.querySelector('.mobile-menu-toggle');
  const sidebar = document.querySelector('.sidebar');
  if (mobileToggle && sidebar) {
    mobileToggle.addEventListener('click', () => {
      sidebar.classList.toggle('mobile-open');
    });
  }
  // Sidebar navigation click
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const target = item.getAttribute('data-target');
      switchTab(target);
    });
  });
  // Form submission button click
  const form = document.getElementById('shipment-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      generateSuggestions();
    });
  }
  // Submit to Validation queue click
  const btnSubmitValidation = document.getElementById('btn-submit-validation');
  if (btnSubmitValidation) {
    btnSubmitValidation.addEventListener('click', () => {
      submitGeneratedToValidation();
    });
  }
  // Filter tabs for validations queue
  const vTabs = document.querySelectorAll('.filter-tab');
  vTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      vTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const filter = tab.getAttribute('data-filter');
      updateValidationUI(filter);
    });
  });
}
// Document Load entrypoint
document.addEventListener('DOMContentLoaded', () => {
  // 1. Populate Dropdowns
  populateHubDropdowns();
  // 2. Setup Events
  bindDOMEvents();
  // 3. Setup Clock
  setupClock();
  // 4. Initialize Charts & Maps
  initializeMaps();
  initializeCharts();
  // 5. Populate initial queues
  updateValidationUI();
  updateDashboardValidationQueue();
  renderDashboardRecentTable();
  renderHistoryTable();
  // 6. Global icons render
  lucide.createIcons();
});
// Export functions to global window namespace for simple inline HTML triggers
window.app = {
  switchTab,
  generateSuggestions,
  selectRouteCard,
  submitGeneratedToValidation,
  setValidationSelectedRoute,
  processApproval,
  openModifyModal,
  closeModifyModal,
  saveModifiedRoute,
  openHistoryDetails,
  closeModal,
  filterHistory
};
