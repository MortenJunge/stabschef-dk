const svg = document.getElementById("trafik-map");
const pointsLayer = document.getElementById("trafik-map-points");
const detail = document.getElementById("trafik-map-detail");
const buttons = document.querySelectorAll("[data-map-view]");
const namespace = "http://www.w3.org/2000/svg";
const pointRecords = [];
let lastClickedGroup;
let clickCycle = 0;

const views = {
  world: { viewBox: "0 0 1000 500", scale: 1 },
  europe: { viewBox: "425 45 200 155", scale: 4 },
};

const typeLabels = {
  mechanical: "Mekanisk",
  "possibly-human": "Evt. menneske",
  unknown: "Ukendt",
};

function formatRequests(value) {
  return new Intl.NumberFormat("da-DK").format(value);
}

function selectPoint(group, point) {
  pointsLayer.querySelectorAll(".is-selected").forEach((item) => item.classList.remove("is-selected"));
  group.classList.add("is-selected");
  detail.textContent = `${point.label} · ${typeLabels[point.type]} · ${formatRequests(point.requests)} forespørgsler`;
}

function selectNearby(record) {
  const nearby = pointRecords.filter((item) => Math.hypot(item.x - record.x, item.y - record.y) < 1.5);
  clickCycle = lastClickedGroup === record.group ? clickCycle + 1 : 0;
  lastClickedGroup = record.group;
  const start = nearby.indexOf(record);
  const next = nearby[(start + clickCycle) % nearby.length];
  selectPoint(next.group, next.point);
}

function renderPoint(point, largest) {
  const x = ((point.lon + 180) / 360) * 1000;
  const y = ((90 - point.lat) / 180) * 500;
  const radius = 5 + Math.sqrt(point.requests / largest) * 10;
  const group = document.createElementNS(namespace, "g");
  const hit = document.createElementNS(namespace, "circle");
  const marker = document.createElementNS(namespace, "circle");
  const title = document.createElementNS(namespace, "title");

  group.setAttribute("class", `trafik-point trafik-point-${point.type}`);
  group.setAttribute("tabindex", "0");
  group.setAttribute("role", "button");
  group.setAttribute("aria-label", `${point.label}, ${typeLabels[point.type]}, ${formatRequests(point.requests)} forespørgsler`);
  hit.setAttribute("class", "trafik-point-hit");
  hit.setAttribute("cx", x);
  hit.setAttribute("cy", y);
  hit.setAttribute("r", Math.max(16, radius));
  hit.dataset.radius = Math.max(16, radius);
  marker.setAttribute("class", "trafik-point-marker");
  marker.setAttribute("cx", x);
  marker.setAttribute("cy", y);
  marker.setAttribute("r", radius);
  marker.dataset.radius = radius;
  title.textContent = `${point.label} · ${formatRequests(point.requests)}`;
  group.append(hit, marker, title);
  const record = { group, point, x, y };
  pointRecords.push(record);

  group.addEventListener("pointerenter", () => selectPoint(group, point));
  group.addEventListener("click", () => selectNearby(record));
  group.addEventListener("focus", () => selectPoint(group, point));
  group.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectPoint(group, point);
    }
  });
  pointsLayer.append(group);
}

buttons.forEach((button) => {
  button.addEventListener("click", () => {
    const view = views[button.dataset.mapView];
    svg.setAttribute("viewBox", view.viewBox);
    pointsLayer.querySelectorAll("circle").forEach((circle) => {
      circle.setAttribute("r", Number(circle.dataset.radius) / view.scale);
    });
    buttons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
  });
});

fetch("/data/trafik-kort.json")
  .then((response) => {
    if (!response.ok) throw new Error("Snapshot unavailable");
    return response.json();
  })
  .then((data) => {
    const largest = Math.max(...data.points.map((point) => point.requests));
    data.points.forEach((point) => renderPoint(point, largest));
  })
  .catch(() => {
    detail.textContent = "Kortets punkter kunne ikke hentes.";
  });
