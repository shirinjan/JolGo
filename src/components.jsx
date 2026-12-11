import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Heart,
  MapPin,
  Clock,
  Plus,
  Mountain,
  ArrowUpRight,
  Check,
  ChevronDown,
} from "lucide-react";
import L from "leaflet";
import { catalog } from "../shared/catalog.mjs";

export function Brand() {
  return (
    <span className="brand">
      <img src="/icon.svg" alt="" />
      Jol<span>Go</span>
      <span className="brand-period">.</span>
    </span>
  );
}
export function Select({ children, className = "", ...props }) {
  return (
    <span className={"select-wrap " + className}>
      <select {...props}>{children}</select>
      <ChevronDown size={15} aria-hidden="true" />
    </span>
  );
}
export function Modal({ children, title, onClose, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const prior = document.activeElement,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector("button,input,select")?.focus();
    function key(e) {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const elements = Array.from(
          ref.current?.querySelectorAll(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],textarea,[tabindex="0"]',
          ) || [],
        ).filter((el) => el.offsetParent !== null);
        if (!elements.length) {
          e.preventDefault();
          return;
        }
        if (e.shiftKey && document.activeElement === elements[0]) {
          e.preventDefault();
          elements.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === elements.at(-1)) {
          e.preventDefault();
          elements[0].focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", key);
      prior?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={"modal " + (wide ? "modal-wide" : "")}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          className="icon-btn modal-close"
          onClick={onClose}
          aria-label={title + " — ×"}
        >
          <X size={21} />
        </button>
        {children}
      </section>
    </div>
  );
}
export function Empty({ icon: Icon = Mountain, title, text, children }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={34} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function PlaceCard({
  item,
  lang,
  t,
  price,
  favorite,
  toggleFavorite,
  onOpen,
  onAdd,
}) {
  return (
    <article className="place-card">
      <div className="card-picture">
        <button
          className="picture-button"
          onClick={() => onOpen(item)}
          aria-label={item.name[lang]}
        >
          <img
            src={"/images/" + item.image + ".jpg"}
            alt={item.name[lang]}
            loading="lazy"
          />
        </button>
        <span className="image-tag">{t[item.category]}</span>
        <button
          className={"heart-btn " + (favorite ? "is-saved" : "")}
          onClick={() => toggleFavorite(item.id)}
          aria-pressed={favorite}
          aria-label={t.favorites + ": " + item.name[lang]}
        >
          <Heart size={19} fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-body">
        <span className="location-line">
          <MapPin size={13} />
          {t[item.region]}
        </span>
        <button className="card-title" onClick={() => onOpen(item)}>
          {item.name[lang]}
        </button>
        <p>{item.subtitle[lang]}</p>
        <div className="card-meta">
          <span>
            <Clock size={14} />
            {item.duration} {t.hours}
          </span>
          {item.distance ? (
            <span>
              <Mountain size={14} />
              {item.distance} {t.km}
            </span>
          ) : (
            <span>{t[item.season === "all" ? "allSeason" : "summer"]}</span>
          )}
        </div>
        <div className="card-bottom">
          <div className="card-price">
            {item.price === 0 ? t.free : price(item.price)}
            {item.price > 0 && (
              <small>
                {t[item.unit === "night" ? "perNight" : "perPerson"]}
              </small>
            )}
          </div>
          <button
            className="add-btn"
            onClick={() => onAdd(item.id)}
            aria-label={t.addTrip + ": " + item.name[lang]}
          >
            <Plus size={18} />
            <span>{t.addTrip}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
export function RegionMap({
  points = catalog,
  onSelect,
  lang,
  t,
  selected,
  position,
  routeIds = [],
  className = "",
}) {
  const container = useRef(),
    map = useRef(),
    markers = useRef(),
    selection = useRef(onSelect);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  selection.current = onSelect;
  useEffect(() => {
    let disposed = false;
    const m = L.map(container.current, {
      zoomControl: false,
      attributionControl: false,
      minZoom: 6,
      maxZoom: 15,
      scrollWheelZoom: false,
    }).setView([41.7, 75.35], 7);
    map.current = m;
    L.control.zoom({ position: "bottomright" }).addTo(m);
    L.control
      .attribution({ prefix: false, position: "bottomleft" })
      .addTo(m)
      .addAttribution(
        '<a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a>',
      );
    const abort = new AbortController();
    fetch("/region.geojson", { signal: abort.signal })
      .then((r) => {
        if (!r.ok) throw new Error("map");
        return r.json();
      })
      .then((data) => {
        if (disposed) return;
        L.geoJSON(data, {
          style: (f) => ({
            color: f.properties.code === "KGZ" ? "#89a492" : "#bcc7bb",
            weight: 1.5,
            fillColor: f.properties.code === "KGZ" ? "#e1e9d9" : "#eff1e9",
            fillOpacity: 1,
          }),
        }).addTo(m);
        L.polygon(
          [
            [42.18, 76.17],
            [42.42, 76.25],
            [42.63, 76.86],
            [42.68, 77.55],
            [42.55, 78.18],
            [42.37, 78.22],
            [42.2, 77.72],
            [42.13, 76.94],
          ],
          { color: "#95c3ce", weight: 1, fillColor: "#a8d1dc", fillOpacity: 1 },
        ).addTo(m);
        L.polygon(
          [
            [41.91, 74.99],
            [41.91, 75.23],
            [41.84, 75.35],
            [41.77, 75.24],
            [41.77, 75.02],
          ],
          { color: "#95c3ce", weight: 1, fillColor: "#a8d1dc", fillOpacity: 1 },
        ).addTo(m);
        setReady(true);
        setTimeout(() => m.invalidateSize(), 60);
      })
      .catch((e) => {
        if (!disposed && e.name !== "AbortError") setError(true);
      });
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(container.current);
    return () => {
      disposed = true;
      abort.abort();
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || !map.current) return;
    const layer = L.layerGroup().addTo(map.current);
    const labels = [
      [{ ru: "БИШКЕК", en: "BISHKEK", ky: "БИШКЕК" }, 42.87, 74.59],
      [{ ru: "КАРАКОЛ", en: "KARAKOL", ky: "КАРАКОЛ" }, 42.49, 78.39],
      [{ ru: "НАРЫН", en: "NARYN", ky: "НАРЫН" }, 41.43, 76],
      [{ ru: "ИССЫК-КУЛЬ", en: "ISSYK-KUL", ky: "ЫСЫК-КӨЛ" }, 42.41, 77.19],
      [{ ru: "СОН-КӨЛ", en: "SONG KÖL", ky: "СОҢ-КӨЛ" }, 41.85, 75.15],
    ];
    for (const [name, lat, lng] of labels)
      L.marker([lat, lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "map-label",
          html: name[lang],
          iconSize: [100, 14],
          iconAnchor: [50, 7],
        }),
      }).addTo(layer);
    return () => layer.remove();
  }, [ready, lang]);
  useEffect(() => {
    if (!ready || !map.current) return;
    markers.current?.remove();
    const layer = L.layerGroup().addTo(map.current);
    markers.current = layer;
    points.forEach((p) => {
      const index = routeIds.indexOf(p.id),
        isSelected = p.id === selected;
      const marker = L.marker([p.lat, p.lng], {
        title: p.name[lang],
        keyboard: true,
        icon: L.divIcon({
          className:
            "place-marker " +
            (isSelected ? "selected" : "") +
            (index >= 0 ? " in-route" : ""),
          html: index >= 0 ? `<span>${index + 1}</span>` : "<span>•</span>",
          iconSize: [30, 30],
          iconAnchor: [15, 30],
        }),
      }).addTo(layer);
      marker.on("click", () => selection.current?.(p));
      marker.getElement()?.setAttribute("aria-label", p.name[lang]);
    });
    const ordered = routeIds
      .map((id) => catalog.find((p) => p.id === id))
      .filter(Boolean);
    if (ordered.length > 1)
      L.polyline(
        ordered.map((p) => [p.lat, p.lng]),
        { color: "#a06234", weight: 3, dashArray: "7 8", opacity: 0.8 },
      ).addTo(layer);
    const p = catalog.find((p) => p.id === selected);
    if (p?.route)
      L.polyline(p.route, {
        color: "#dc8551",
        weight: 4,
        dashArray: "5 7",
      }).addTo(layer);
    if (position) {
      L.circle([position.lat, position.lng], {
        radius: position.accuracy,
        color: "#287ba4",
        weight: 1,
        fillOpacity: 0.12,
      }).addTo(layer);
      L.circleMarker([position.lat, position.lng], {
        radius: 7,
        color: "#fff",
        weight: 3,
        fillColor: "#287ba4",
        fillOpacity: 1,
      }).addTo(layer);
    }
  }, [ready, points, selected, lang, position, routeIds.join(",")]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const p = catalog.find((p) => p.id === selected);
    if (p) map.current.flyTo([p.lat, p.lng], 9, { duration: 0.6 });
  }, [selected, ready]);
  useEffect(() => {
    if (position && map.current)
      map.current.flyTo([position.lat, position.lng], 10);
  }, [position]);
  return (
    <div className={"map-container " + className}>
      <div className="leaflet-root" ref={container} aria-label={t.map} />
      {(!ready || error) && (
        <div className="map-status">{error ? t.mapError : t.mapLoading}</div>
      )}
      <span className="map-caption">{t.mapDisclaimer}</span>
    </div>
  );
}
