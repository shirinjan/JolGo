import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Compass,
  Map as MapIcon,
  Route,
  ShieldCheck,
  CalendarDays,
  Search,
  MapPin,
  Heart,
  Globe2,
  ChevronDown,
  Check,
  CheckCircle2,
  Plus,
  Minus,
  X,
  Clock,
  Mountain,
  Leaf,
  Tent,
  Utensils,
  Landmark,
  Backpack,
  Download,
  Wifi,
  WifiOff,
  Navigation,
  Users,
  Trash2,
  Info,
  ExternalLink,
  Bell,
  Timer,
  RefreshCw,
  Mail,
  Menu,
  Settings2,
  ChevronRight,
  Cloud,
  AlertCircle,
  Play,
  LoaderCircle,
  Send,
  Flag,
  Sun,
} from "lucide-react";
import { catalog, events, eventDate, planTotal } from "../shared/catalog.mjs";
import {
  translations,
  locales,
  stateKeys,
  bookingKeys,
  errorText,
} from "./i18n";
import {
  api,
  load,
  persist,
  kgDate,
  kgInput,
  fromKgInput,
  plusDays,
  formatDate,
  dayCount,
  formatTime,
  money,
  getPosition,
  downloadFile,
  offlineStatus,
  saveOffline,
  removeOffline,
} from "./lib";
import {
  Brand,
  Modal,
  PlaceCard,
  RegionMap,
  Empty,
  Select,
} from "./components";

import { serialWriter } from "../shared/serial-writer.mjs";
const writePlan = serialWriter((plan) => api("/plan", "PUT", plan));

const Context = createContext();
const useApp = () => useContext(Context);
const nav = [
  ["explore", Compass],
  ["map", MapIcon],
  ["trip", Route],
  ["safety", ShieldCheck],
  ["events", CalendarDays],
];
const categoryIcons = {
  all: Compass,
  nature: Leaf,
  hike: Mountain,
  stay: Tent,
  tour: Backpack,
  food: Utensils,
  culture: Landmark,
};
const defaultPlan = () => ({
  startDate: plusDays(kgDate(), 7),
  days: 3,
  people: 2,
  transport: 0,
  items: [],
});
const isActive = (c) => c && ["ACTIVE", "GRACE", "OVERDUE"].includes(c.state);
function initialPlan() {
  const value = load("jolgo-plan", null);
  return value &&
    Array.isArray(value.items) &&
    value.days >= 1 &&
    value.days <= 14 &&
    value.people >= 1 &&
    value.people <= 20 &&
    typeof value.startDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.startDate) &&
    Number.isFinite(value.transport) &&
    value.transport >= 0 &&
    value.items.every(
      (r) =>
        r &&
        typeof r.id === "string" &&
        Number.isInteger(r.day) &&
        r.day >= 1 &&
        r.day <= value.days &&
        [...catalog, ...events].some((p) => p.id === r.placeId),
    )
    ? value
    : defaultPlan();
}

export default function App() {
  const [lang, setLang] = useState(() =>
    ["ru", "en", "ky"].includes(load("jolgo-language", "ru"))
      ? load("jolgo-language", "ru")
      : "ru",
  );
  const [currency, setCurrency] = useState(() =>
    load("jolgo-currency", "KGS") === "USD" ? "USD" : "KGS",
  );
  const [page, setPage] = useState(() =>
    nav.some(([key]) => key === location.hash.slice(1))
      ? location.hash.slice(1)
      : "explore",
  );
  const [favorites, setFavorites] = useState(() => {
    const v = load("jolgo-favorites", []);
    return Array.isArray(v) ? v : [];
  });
  const [favoriteOnly, setFavoriteOnly] = useState(false),
    [detail, setDetail] = useState(null),
    [booking, setBooking] = useState(null),
    [demoOpen, setDemoOpen] = useState(false),
    [creditsOpen, setCreditsOpen] = useState(false);
  const [plan, setPlan] = useState(initialPlan),
    [dirty, setDirty] = useState(() => load("jolgo-plan-dirty", false)),
    [saveState, setSaveState] = useState("localSaved");
  const planRef = useRef(plan),
    dirtyRef = useRef(dirty),
    initialized = useRef(false);
  planRef.current = plan;
  dirtyRef.current = dirty;
  const [bookings, setBookings] = useState([]),
    [checkins, setCheckins] = useState([]),
    [notifications, setNotifications] = useState([]),
    [serverAvailable, setServerAvailable] = useState(true),
    [sessionReady, setSessionReady] = useState(false),
    [online, setOnline] = useState(navigator.onLine);
  const [now, setNow] = useState(Date.now()),
    offset = useRef(0),
    [busy, setBusy] = useState(""),
    [toast, setToast] = useState(null),
    [tripTab, setTripTab] = useState("plan"),
    [addDay, setAddDay] = useState(1);
  const [offlinePack, setOfflinePack] = useState(false),
    [offlineBusy, setOfflineBusy] = useState(false);
  const [geo, setGeo] = useState(null),
    [gpsBusy, setGpsBusy] = useState(false);
  const t = translations[lang];
  const price = (value) => money(value, currency, lang);
  const active = checkins.find(isActive);
  const notify = (message, type = "success") =>
    setToast({ message, type, id: Date.now() });
  function go(next) {
    setPage(next);
    location.hash = next;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function updatePlan(next) {
    setPlan((current) => (typeof next === "function" ? next(current) : next));
    setDirty(true);
    setSaveState("localSaved");
  }
  async function saveNow() {
    const current = planRef.current;
    const snapshot = JSON.stringify(current);
    setSaveState("saving");
    try {
      await writePlan(current);
      if (JSON.stringify(planRef.current) === snapshot) {
        setDirty(false);
        setSaveState("serverSaved");
      }
    } catch {
      setSaveState("saveFailed");
    }
  }
  async function refresh() {
    try {
      const data = await api("/session");
      setBookings(data.bookings);
      setCheckins(data.checkins);
      setNotifications(data.notifications);
      offset.current = data.serverTime - Date.now();
      setServerAvailable(true);
      setSessionReady(true);
      if (!initialized.current) {
        initialized.current = true;
        if (data.plan && !dirtyRef.current) {
          setPlan(data.plan);
          setSaveState("serverSaved");
        } else if (dirtyRef.current || load("jolgo-plan", null)) {
          setDirty(true);
        }
      }
      return data;
    } catch (error) {
      setServerAvailable(false);
      throw error;
    }
  }
  useEffect(() => {
    refresh().catch(() => {});
    const onHash = () => {
      const key = location.hash.slice(1);
      setPage(nav.some(([p]) => p === key) ? key : "explore");
    };
    const onOnline = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) refresh().catch(() => {});
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOnline);
    offlineStatus()
      .then(setOfflinePack)
      .catch(() => {});
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOnline);
    };
  }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now() + offset.current);
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const timer = setInterval(
      () => {
        if (navigator.onLine) refresh().catch(() => {});
      },
      active || page === "safety" ? 2000 : 15000,
    );
    return () => clearInterval(timer);
  }, [!!active, page]);
  useEffect(() => {
    document.documentElement.lang = lang;
    persist("jolgo-language", lang);
  }, [lang]);
  useEffect(() => {
    persist("jolgo-currency", currency);
  }, [currency]);
  useEffect(() => {
    persist("jolgo-favorites", favorites);
  }, [favorites]);
  useEffect(() => {
    persist("jolgo-plan", plan);
    persist("jolgo-plan-dirty", dirty);
  }, [plan, dirty]);
  useEffect(() => {
    if (!dirty || !sessionReady || !online) return;
    let disposed = false;
    const snapshot = JSON.stringify(plan);
    const timer = setTimeout(async () => {
      setSaveState("saving");
      try {
        await writePlan(plan);
        if (!disposed && JSON.stringify(planRef.current) === snapshot) {
          setDirty(false);
          setSaveState("serverSaved");
        }
      } catch {
        if (!disposed) setSaveState("saveFailed");
      }
    }, 650);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [plan, dirty, sessionReady, online, serverAvailable]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  async function run(key, fn) {
    if (busy) return false;
    setBusy(key);
    try {
      await fn();
      return true;
    } catch (error) {
      notify(
        !error.code &&
          ["activate", "complete", "extend", "cancel", "location"].includes(key)
          ? t.checkinOffline
          : errorText(error.code, lang),
        "error",
      );
      if (error.code === "VERSION_CONFLICT" || error.code === "INVALID_STATE")
        await refresh().catch(() => {});
      return false;
    } finally {
      setBusy("");
    }
  }
  function addPlace(id, day = addDay) {
    const chosenDay = Math.min(day, plan.days);
    if (plan.items.some((row) => row.placeId === id && row.day === chosenDay)) {
      notify(t.planAdded);
      return;
    }
    updatePlan({
      ...plan,
      items: [
        ...plan.items,
        { id: crypto.randomUUID(), placeId: id, day: chosenDay },
      ],
    });
    notify(t.addedTrip);
  }
  const toggleFavorite = (id) =>
    setFavorites((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  async function locate() {
    setGpsBusy(true);
    try {
      const position = await getPosition();
      setGeo(position);
      return position;
    } catch {
      notify(t.locationUnavailable, "error");
      return null;
    } finally {
      setGpsBusy(false);
    }
  }
  async function downloadOffline() {
    setOfflineBusy(true);
    try {
      await saveOffline();
      setOfflinePack(true);
      notify(t.offlineReady);
    } catch {
      notify(t.offlineError, "error");
    } finally {
      setOfflineBusy(false);
    }
  }
  async function deleteOffline() {
    setOfflineBusy(true);
    try {
      await removeOffline();
      setOfflinePack(false);
    } catch {
      notify(t.error, "error");
    } finally {
      setOfflineBusy(false);
    }
  }
  const ctx = {
    lang,
    t,
    currency,
    price,
    page,
    go,
    plan,
    updatePlan,
    saveState,
    dirty,
    setDirty,
    setSaveState,
    saveNow,
    bookings,
    checkins,
    notifications,
    active,
    now,
    refresh,
    serverAvailable,
    online,
    sessionReady,
    busy,
    run,
    notify,
    favorites,
    toggleFavorite,
    setDetail,
    setBooking,
    addPlace,
    addDay,
    setAddDay,
    tripTab,
    setTripTab,
    offlinePack,
    offlineBusy,
    downloadOffline,
    deleteOffline,
    geo,
    locate,
    gpsBusy,
  };
  return (
    <Context.Provider value={ctx}>
      <div className="app-shell">
        <header className="topbar">
          <button
            className="brand-button"
            onClick={() => {
              setFavoriteOnly(false);
              go("explore");
            }}
            aria-label="JolGo"
          >
            <Brand />
          </button>
          <nav className="desktop-nav" aria-label="JolGo">
            {nav.map(([key]) => (
              <button
                key={key}
                onClick={() => go(key)}
                className={page === key ? "active" : ""}
              >
                {t[key]}
                {key === "trip" && plan.items.length > 0 && (
                  <span className="nav-count">{plan.items.length}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="header-actions">
            <Select
              className="compact-select"
              aria-label="Language / Язык / Тил"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
            >
              <option value="ru">RU</option>
              <option value="en">EN</option>
              <option value="ky">KY</option>
            </Select>
            <Select
              className="compact-select currency-select"
              aria-label="Currency / Валюта"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              <option>KGS</option>
              <option>USD</option>
            </Select>
            <button
              className={
                "icon-btn header-favorite " +
                (favoriteOnly && page === "explore" ? "selected" : "")
              }
              aria-label={t.favorites}
              onClick={() => {
                setFavoriteOnly(!favoriteOnly);
                go("explore");
              }}
            >
              <Heart size={20} />
              {favorites.length > 0 && (
                <span className="tiny-count">{favorites.length}</span>
              )}
            </button>
            <button className="demo-pill" onClick={() => setDemoOpen(true)}>
              <Play size={12} fill="currentColor" />
              {t.demo}
            </button>
          </div>
        </header>
        {!online && (
          <div className="connection-banner">
            <WifiOff size={16} />
            {t.offlineNotice}
          </div>
        )}
        {online && !serverAvailable && (
          <div className="connection-banner warning">
            <Cloud size={16} />
            {t.noServer}
            <button
              onClick={() => refresh().catch(() => notify(t.noServer, "error"))}
            >
              {t.tryAgain}
            </button>
          </div>
        )}
        {active && page !== "safety" && (
          <button
            className={
              "active-strip " + (active.state === "OVERDUE" ? "overdue" : "")
            }
            onClick={() => go("safety")}
          >
            <ShieldCheck size={16} />
            <strong>{t[stateKeys[active.state]]}</strong>
            <span>
              {t.notifyTime}: {formatTime(active.notifyAt, lang)}
            </span>
            <ChevronRight size={16} />
          </button>
        )}
        <main>
          {page === "explore" && (
            <Explore
              favoriteOnly={favoriteOnly}
              setFavoriteOnly={setFavoriteOnly}
            />
          )}{" "}
          {page === "map" && <MapPage />}
          {page === "trip" && <TripPage />}
          {page === "safety" && <SafetyPage />}
          {page === "events" && <EventsPage />}
        </main>
        <footer className="footer">
          <Brand />
          <p>{t.footer}</p>
          <div>
            <button onClick={() => setDemoOpen(true)}>{t.demoMode}</button>
            <button onClick={() => setCreditsOpen(true)}>{t.credits}</button>
          </div>
        </footer>
        <nav className="mobile-nav" aria-label="JolGo mobile">
          {nav.map(([key, Icon]) => (
            <button
              key={key}
              className={page === key ? "active" : ""}
              onClick={() => go(key)}
            >
              <Icon size={22} />
              <span>{t[key]}</span>
              {key === "safety" && active && <i />}
            </button>
          ))}
        </nav>
        {detail && (
          <PlaceDetail
            key={"detail-" + detail.id}
            item={detail}
            onClose={() => setDetail(null)}
          />
        )}
        {booking && (
          <BookingModal
            key={"booking-" + booking.id}
            item={booking}
            onClose={() => setBooking(null)}
          />
        )}
        {demoOpen && (
          <Modal title={t.demoTitle} onClose={() => setDemoOpen(false)}>
            <div className="modal-content">
              <span className="eyebrow green">HACKATHON MVP</span>
              <h2>{t.demoTitle}</h2>
              <p className="muted">{t.demoIntro}</p>
              <ol className="demo-steps">
                {[1, 2, 3, 4].map((i) => (
                  <li key={i}>{t["demoStep" + i]}</li>
                ))}
              </ol>
              <div className="notice">
                <Info size={18} />
                {t.productNote}
              </div>
              <button
                className="btn primary full"
                onClick={() => {
                  setDemoOpen(false);
                  go("safety");
                }}
              >
                {t.tryCheckin}
              </button>
            </div>
          </Modal>
        )}
        {creditsOpen && <Credits onClose={() => setCreditsOpen(false)} />}
        {toast && (
          <div
            className={"toast " + toast.type}
            role={toast.type === "error" ? "alert" : "status"}
          >
            {toast.type === "error" ? (
              <AlertCircle size={20} />
            ) : (
              <CheckCircle2 size={20} />
            )}
            <span>{toast.message}</span>
            <button
              className="icon-btn"
              onClick={() => setToast(null)}
              aria-label={t.close}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </Context.Provider>
  );
}

function Explore({ favoriteOnly, setFavoriteOnly }) {
  const { lang, t, price, go, favorites, toggleFavorite, setDetail, addPlace } =
    useApp();
  const [query, setQuery] = useState(""),
    [region, setRegion] = useState("all"),
    [category, setCategory] = useState("all");
  const list = catalog.filter(
    (p) =>
      (category === "all" || p.category === category) &&
      (region === "all" || p.region === region) &&
      (!favoriteOnly || favorites.includes(p.id)) &&
      `${Object.values(p.name).join(" ")} ${Object.values(p.subtitle).join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  function scrollCatalog() {
    document
      .getElementById("catalog")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  return (
    <div className="page-container explore-page">
      {!favoriteOnly && (
        <section className="hero">
          <img
            className="hero-image"
            src="/images/song-kol.jpg"
            alt={t.heroTag}
            fetchPriority="high"
          />
          <div className="hero-shade" />
          <div className="hero-copy">
            <span className="eyebrow">
              <span className="short-line" />
              {t.eyebrow}
            </span>
            <h1>{t.heroTitle}</h1>
            <p>{t.heroText}</p>
            <button className="btn lime" onClick={scrollCatalog}>
              <Compass size={19} />
              {t.heroCta}
            </button>
          </div>
          <span className="hero-location">
            <MapPin size={16} />
            {t.heroTag}
          </span>
          <div className="hero-stamp">
            <Mountain size={27} />
            <span>
              JOLGO
              <br />
              KYRGYZSTAN
            </span>
          </div>
        </section>
      )}
      <form
        className={"searchbar " + (favoriteOnly ? "flat" : "")}
        onSubmit={(e) => {
          e.preventDefault();
          scrollCatalog();
        }}
      >
        <div className="search-input">
          <Search size={21} />
          <input
            aria-label={t.search}
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => setQuery("")}
              aria-label={t.resetFilters}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <div className="search-region">
          <MapPin size={19} />
          <Select
            aria-label={t.allRegions}
            value={region}
            onChange={(e) => setRegion(e.target.value)}
          >
            <option value="all">{t.allRegions}</option>
            {["chuy", "issyk", "naryn"].map((r) => (
              <option key={r} value={r}>
                {t[r]}
              </option>
            ))}
          </Select>
        </div>
        <button className="btn primary" type="submit">
          {t.searchBtn}
        </button>
      </form>
      <section id="catalog" className="catalog-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow green">
              {favoriteOnly ? "YOUR COLLECTION" : "EXPLORE KYRGYZSTAN"}
            </span>
            <h2>{favoriteOnly ? t.favorites : t.discover}</h2>
            <p>{t.discoverSub}</p>
          </div>
          <button className="btn secondary" onClick={() => go("map")}>
            <MapIcon size={18} />
            {t.showMap}
          </button>
        </div>
        <div className="filters">
          <div className="category-tabs">
            {Object.entries(categoryIcons).map(([key, Icon]) => (
              <button
                key={key}
                className={category === key ? "active" : ""}
                onClick={() => setCategory(key)}
              >
                <Icon size={17} />
                {t[key]}
              </button>
            ))}
          </div>
          <button
            className={"favorites-filter " + (favoriteOnly ? "active" : "")}
            aria-pressed={favoriteOnly}
            onClick={() => setFavoriteOnly(!favoriteOnly)}
          >
            <Heart size={16} />
            {t.favorites}
          </button>
          {favoriteOnly && (
            <button
              className="filter-clear"
              onClick={() => setFavoriteOnly(false)}
            >
              <X size={15} />
              {t.favoritesOnly}
            </button>
          )}
        </div>
        <div className="results-caption">
          <span>
            {t.found}: {list.length}
          </span>
          <span>{t.demoPrices}</span>
        </div>
        {list.length ? (
          <div className="card-grid">
            {list.map((item) => (
              <PlaceCard
                key={item.id}
                item={item}
                lang={lang}
                t={t}
                price={price}
                favorite={favorites.includes(item.id)}
                toggleFavorite={toggleFavorite}
                onOpen={setDetail}
                onAdd={addPlace}
              />
            ))}
          </div>
        ) : (
          <Empty
            icon={favoriteOnly ? Heart : Search}
            title={favoriteOnly ? t.noFavorites : t.emptySearch}
            text={favoriteOnly ? t.noFavoritesText : t.emptySearchText}
          >
            <button
              className="btn secondary"
              onClick={() => {
                setQuery("");
                setRegion("all");
                setCategory("all");
                setFavoriteOnly(false);
              }}
            >
              {t.resetFilters}
            </button>
          </Empty>
        )}
      </section>
      <section className="safety-promo">
        <div className="safety-illustration">
          <span className="orbit orbit-a" />
          <span className="orbit orbit-b" />
          <span className="shield-visual">
            <ShieldCheck size={70} strokeWidth={1.3} />
          </span>
          <span className="mini-check">
            <Check size={18} />
          </span>
        </div>
        <div className="safety-promo-copy">
          <span className="eyebrow">JOLGO CHECK-IN</span>
          <h2>{t.safeHeadline}</h2>
          <p>{t.safeText}</p>
        </div>
        <button className="btn lime" onClick={() => go("safety")}>
          {t.tryCheckin}
        </button>
      </section>
    </div>
  );
}

function PlaceDetail({ item, onClose }) {
  const {
    lang,
    t,
    price,
    favorites,
    toggleFavorite,
    addPlace,
    plan,
    addDay,
    setAddDay,
    setBooking,
    go,
  } = useApp();
  return (
    <Modal title={item.name[lang]} onClose={onClose} wide>
      <img
        className="detail-hero"
        src={"/images/" + item.image + ".jpg"}
        alt={item.name[lang]}
      />
      <div className="modal-content">
        <div className="detail-kicker">
          <span className="pill">
            <MapPin size={14} />
            {t[item.region]}
          </span>
          <button
            className={
              "text-button " + (favorites.includes(item.id) ? "green" : "")
            }
            onClick={() => toggleFavorite(item.id)}
          >
            <Heart
              size={17}
              fill={favorites.includes(item.id) ? "currentColor" : "none"}
            />
            {favorites.includes(item.id) ? t.saved : t.save}
          </button>
        </div>
        <h2>{item.name[lang]}</h2>
        <p className="detail-subtitle">{item.subtitle[lang]}</p>
        <div className="detail-stats">
          <div>
            <Clock size={19} />
            <span>
              {t.duration}
              <strong>
                {item.duration} {t.hours}
              </strong>
            </span>
          </div>
          <div>
            <Sun size={19} />
            <span>
              {t.season}
              <strong>
                {t[item.season === "all" ? "allSeason" : "summer"]}
              </strong>
            </span>
          </div>
          <div>
            <Mountain size={19} />
            <span>
              {item.difficulty ? t.difficulty : t.altitude}
              <strong>
                {item.difficulty
                  ? t[item.difficulty]
                  : item.altitude
                    ? `${item.altitude} ${t.m}`
                    : "—"}
              </strong>
            </span>
          </div>
        </div>
        <h3>{t.overview}</h3>
        <p>{item.description[lang]}</p>
        <div className="notice">
          <Info size={18} />
          <div>
            <strong>{t.prepare}</strong>
            <p>{t.prepareText}</p>
          </div>
        </div>
        <div className="detail-actions">
          <div>
            <strong className="large-price">
              {item.price ? price(item.price) : t.free}
            </strong>
            <small>
              {item.price
                ? t[item.unit === "night" ? "perNight" : "perPerson"]
                : t.demoPrices}
            </small>
          </div>
          <div className="inline-actions">
            <Select
              aria-label={t.addToDay}
              value={Math.min(addDay, plan.days)}
              onChange={(e) => setAddDay(Number(e.target.value))}
            >
              {Array.from({ length: plan.days }, (_, i) => (
                <option key={i} value={i + 1}>
                  {t.day} {i + 1}
                </option>
              ))}
            </Select>
            <button className="btn primary" onClick={() => addPlace(item.id)}>
              <Plus size={17} />
              {t.addTrip}
            </button>
          </div>
        </div>
        {item.bookable && (
          <button
            className="btn secondary full"
            onClick={() => {
              onClose();
              setBooking(item);
            }}
          >
            {t.book}
          </button>
        )}
        <button
          className="text-button map-detail-link"
          onClick={() => {
            onClose();
            go("map");
          }}
        >
          <MapIcon size={17} />
          {t.showMap}
        </button>
      </div>
    </Modal>
  );
}

function BookingModal({ item, onClose }) {
  const { lang, t, price, plan, run, busy, refresh, notify, go, setTripTab } =
    useApp();
  const [start, setStart] = useState(
      plan.startDate < kgDate() ? kgDate() : plan.startDate,
    ),
    [end, setEnd] = useState(
      plusDays(plan.startDate < kgDate() ? kgDate() : plan.startDate, 1),
    ),
    [people, setPeople] = useState(Math.min(plan.people, item.capacity));
  const key = useRef(crypto.randomUUID()),
    nights =
      item.category === "stay"
        ? Math.max(
            1,
            Math.round((Date.parse(end) - Date.parse(start)) / 86400000),
          )
        : 1;
  function changeStart(value) {
    setStart(value);
    if (!value) return;
    if (item.category !== "stay" || end <= value) setEnd(plusDays(value, 1));
    key.current = crypto.randomUUID();
  }
  async function submit(e) {
    e.preventDefault();
    const ok = await run("booking", async () => {
      await api("/bookings", "POST", {
        item: item.id,
        start,
        end: item.category === "stay" ? end : plusDays(start, 1),
        people: Number(people),
        key: key.current,
      });
      await refresh();
      notify(t.requestCreated);
    });
    if (ok) {
      onClose();
      setTripTab("requests");
      go("trip");
    }
  }
  return (
    <Modal title={t.bookingTitle} onClose={onClose}>
      <div className="modal-content">
        <span className="eyebrow green">{t.demoMode}</span>
        <h2>{t.bookingTitle}</h2>
        <div className="booking-summary">
          <img src={"/images/" + item.image + ".jpg"} alt="" />
          <div>
            <h3>{item.name[lang]}</h3>
            <p>
              {price(item.price)} ·{" "}
              {t[item.unit === "night" ? "perNight" : "perPerson"]}
            </p>
          </div>
        </div>
        <form onSubmit={submit} className="form-stack">
          <div className="form-row">
            <label>
              {t.checkInDate}
              <input
                type="date"
                value={start}
                min={kgDate()}
                required
                onChange={(e) => changeStart(e.target.value)}
              />
            </label>
            {item.category === "stay" && (
              <label>
                {t.checkOutDate}
                <input
                  type="date"
                  value={end}
                  min={plusDays(start, 1)}
                  max={plusDays(start, 30)}
                  required
                  onChange={(e) => {
                    setEnd(e.target.value);
                    key.current = crypto.randomUUID();
                  }}
                />
              </label>
            )}
          </div>
          <label>
            {t.people}
            <input
              type="number"
              value={people}
              min="1"
              max={item.capacity}
              required
              onChange={(e) => {
                setPeople(e.target.value);
                key.current = crypto.randomUUID();
              }}
            />
          </label>
          <div className="total-line">
            <span>{t.total}</span>
            <strong>{price(item.price * Number(people || 0) * nights)}</strong>
          </div>
          <div className="notice">
            <Info size={18} />
            {t.bookingHint}
          </div>
          <button type="submit" disabled={!!busy} className="btn primary full">
            {busy === "booking" ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <Send size={17} />
            )}{" "}
            {t.submitRequest}
          </button>
        </form>
      </div>
    </Modal>
  );
}

function TripPage() {
  const {
    lang,
    t,
    price,
    plan,
    updatePlan,
    saveState,
    dirty,
    setDirty,
    setSaveState,
    saveNow,
    go,
    notify,
    tripTab,
    setTripTab,
    setAddDay,
    bookings,
    run,
    busy,
    refresh,
    setDetail,
  } = useApp();
  const total = planTotal(plan);
  function changeDays(days) {
    if (plan.items.some((i) => i.day > days)) {
      notify(t.shrinkDays, "error");
      return;
    }
    updatePlan({ ...plan, days });
  }
  function sample() {
    updatePlan({
      ...plan,
      days: 3,
      transport: 6000,
      items: [
        { id: crypto.randomUUID(), day: 1, placeId: "burana" },
        { id: crypto.randomUUID(), day: 1, placeId: "issyk-kul" },
        { id: crypto.randomUUID(), day: 2, placeId: "jeti-oguz" },
        { id: crypto.randomUUID(), day: 2, placeId: "karakol-guesthouse" },
        { id: crypto.randomUUID(), day: 3, placeId: "karakol-food" },
      ],
    });
    notify(t.tripExample);
  }
  function exportPlan() {
    const lines = [
      "JolGo — " + t.trip,
      `${plan.startDate} · ${plan.days} ${t.days} · ${plan.people} ${t.people}`,
      t.demoPrices,
      "",
    ];
    for (let day = 1; day <= plan.days; day++) {
      lines.push(`${t.day} ${day} — ${plusDays(plan.startDate, day - 1)}`);
      for (const row of plan.items.filter((i) => i.day === day)) {
        const p = [...catalog, ...events].find((p) => p.id === row.placeId);
        if (p)
          lines.push(`  ${p.name[lang]} — ${price(p.price * plan.people)}`);
      }
      lines.push("");
    }
    lines.push(
      `${t.transport}: ${price(plan.transport)}`,
      `${t.totalGroup}: ${price(total)}`,
      `${t.each}: ${price(total / plan.people)}`,
      t.budgetHint,
    );
    downloadFile("JolGo-trip.txt", lines.join("\n"));
    notify(t.planExported);
  }
  return (
    <div className="page-container inner-page">
      <PageHeading
        eyebrow="YOUR NEXT ADVENTURE"
        title={t.tripTitle}
        text={t.tripSub}
      />
      <div className="tabs-row">
        <div className="segmented">
          <button
            className={tripTab === "plan" ? "active" : ""}
            onClick={() => setTripTab("plan")}
          >
            <Route size={16} />
            {t.plan}
          </button>
          <button
            className={tripTab === "requests" ? "active" : ""}
            onClick={() => setTripTab("requests")}
          >
            <Mail size={16} />
            {t.requests}
            {bookings.length > 0 && (
              <span className="count">{bookings.length}</span>
            )}
          </button>
        </div>
        {tripTab === "plan" && (
          <span className="save-state">
            {saveState === "saving" ? (
              <LoaderCircle size={14} className="spin" />
            ) : (
              <Check size={14} />
            )}{" "}
            {t[saveState]}
          </span>
        )}
      </div>
      {tripTab === "requests" ? (
        <Bookings />
      ) : (
        <>
          <div className="trip-layout">
            <section>
              <div className="plan-controls panel">
                <label>
                  <CalendarDays size={16} />
                  {t.startDate}
                  <input
                    type="date"
                    value={plan.startDate}
                    onChange={(e) =>
                      e.target.value &&
                      updatePlan({ ...plan, startDate: e.target.value })
                    }
                  />
                </label>
                <label>
                  <Clock size={16} />
                  {t.duration}
                  <Select
                    value={plan.days}
                    onChange={(e) => changeDays(Number(e.target.value))}
                  >
                    {Array.from({ length: 14 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {dayCount(i + 1, lang)}
                      </option>
                    ))}
                  </Select>
                </label>
                <label>
                  <Users size={16} />
                  {t.people}
                  <Select
                    value={plan.people}
                    onChange={(e) =>
                      updatePlan({ ...plan, people: Number(e.target.value) })
                    }
                  >
                    {Array.from({ length: 20 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
              {!plan.items.length && (
                <button className="sample-trip" onClick={sample}>
                  <Compass size={20} />
                  <span>{t.readyTrip}</span>
                  <Plus size={18} />
                </button>
              )}
              <div className="day-list">
                {Array.from({ length: plan.days }, (_, i) => {
                  const day = i + 1,
                    rows = plan.items.filter((r) => r.day === day);
                  return (
                    <section className="day-panel" key={day}>
                      <div className="day-heading">
                        <span className="day-number">
                          {String(day).padStart(2, "0")}
                        </span>
                        <div>
                          <h3>
                            {t.day} {day}
                          </h3>
                          <span>
                            {formatDate(plusDays(plan.startDate, i), lang)}
                          </span>
                        </div>
                        <span className="day-subtotal">
                          {price(
                            rows.reduce(
                              (sum, r) =>
                                sum +
                                ([...catalog, ...events].find(
                                  (p) => p.id === r.placeId,
                                )?.price || 0) *
                                  plan.people,
                              0,
                            ),
                          )}
                        </span>
                      </div>
                      {rows.map((row) => {
                        const item = [...catalog, ...events].find(
                          (p) => p.id === row.placeId,
                        );
                        if (!item) return null;
                        return (
                          <div className="plan-item" key={row.id}>
                            <img
                              src={"/images/" + item.image + ".jpg"}
                              alt=""
                            />
                            <div className="plan-item-text">
                              <button
                                onClick={() =>
                                  item.category ? setDetail(item) : go("events")
                                }
                              >
                                {item.name[lang]}
                              </button>
                              <span>
                                {t[item.region]} ·{" "}
                                {price(item.price * plan.people)}
                              </span>
                            </div>
                            <Select
                              aria-label={t.day + ": " + item.name[lang]}
                              value={row.day}
                              onChange={(e) =>
                                updatePlan({
                                  ...plan,
                                  items: plan.items.map((r) =>
                                    r.id === row.id
                                      ? { ...r, day: Number(e.target.value) }
                                      : r,
                                  ),
                                })
                              }
                            >
                              {Array.from({ length: plan.days }, (_, j) => (
                                <option key={j} value={j + 1}>
                                  {t.day} {j + 1}
                                </option>
                              ))}
                            </Select>
                            <button
                              className="icon-btn delete-btn"
                              onClick={() =>
                                updatePlan({
                                  ...plan,
                                  items: plan.items.filter(
                                    (r) => r.id !== row.id,
                                  ),
                                })
                              }
                              aria-label={t.remove + ": " + item.name[lang]}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        );
                      })}
                      <button
                        className="add-stop"
                        onClick={() => {
                          setAddDay(day);
                          go("explore");
                        }}
                      >
                        <Plus size={17} />
                        {rows.length ? t.choosePlace : t.emptyDay}
                      </button>
                    </section>
                  );
                })}
              </div>
            </section>
            <aside className="budget-panel panel">
              <span className="eyebrow green">TRIP ESTIMATE</span>
              <h2>{t.budget}</h2>
              <div className="budget-people">
                <Users size={17} />
                {plan.people} · {dayCount(plan.days, lang)}
              </div>
              <div className="budget-categories">
                {["nature", "hike", "culture", "food", "stay", "tour"].map(
                  (category) => {
                    const sum = plan.items.reduce((s, r) => {
                      const p = catalog.find((p) => p.id === r.placeId);
                      return (
                        s +
                        (p?.category === category ? p.price * plan.people : 0)
                      );
                    }, 0);
                    return (
                      sum > 0 && (
                        <div key={category}>
                          <span>{t[category]}</span>
                          <strong>{price(sum)}</strong>
                        </div>
                      )
                    );
                  },
                )}
                {plan.items.some((r) =>
                  events.some((e) => e.id === r.placeId),
                ) && (
                  <div>
                    <span>{t.events}</span>
                    <strong>
                      {price(
                        plan.items.reduce(
                          (s, r) =>
                            s +
                            (events.find((e) => e.id === r.placeId)?.price ||
                              0) *
                              plan.people,
                          0,
                        ),
                      )}
                    </strong>
                  </div>
                )}
              </div>
              <label className="transport-label">
                {t.transport} <span>KGS</span>
                <input
                  type="number"
                  min="0"
                  max="10000000"
                  step="100"
                  value={plan.transport}
                  onChange={(e) =>
                    updatePlan({
                      ...plan,
                      transport: Math.max(
                        0,
                        Math.min(10000000, Number(e.target.value)),
                      ),
                    })
                  }
                />
              </label>
              <div className="budget-total">
                <span>{t.totalGroup}</span>
                <strong>{price(total)}</strong>
              </div>
              <div className="budget-each">
                <span>{t.each}</span>
                <b>{price(total / plan.people)}</b>
              </div>
              <small className="muted">{t.exchangeHint}</small>
              <button className="btn primary full" onClick={exportPlan}>
                <Download size={17} />
                {t.exportPlan}
              </button>
              <button className="btn secondary full" onClick={() => go("map")}>
                <MapIcon size={17} />
                {t.showMap}
              </button>
              {dirty && saveState === "saveFailed" && (
                <button className="text-button" onClick={saveNow}>
                  {t.saveNow}
                </button>
              )}
              <p className="budget-note">{t.budgetHint}</p>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function Bookings() {
  const { lang, t, price, bookings, go, run, busy, refresh, notify } = useApp();
  async function decide(id, status) {
    await run(id, async () => {
      await api("/bookings/" + id, "PATCH", { status });
      await refresh();
      notify(t[bookingKeys[status]]);
    });
  }
  if (!bookings.length)
    return (
      <Empty icon={Tent} title={t.noBookings} text={t.noBookingsText}>
        <button className="btn primary" onClick={() => go("explore")}>
          {t.returnExplore}
        </button>
      </Empty>
    );
  return (
    <div className="booking-list">
      {bookings.map((b) => {
        const p = catalog.find((p) => p.id === b.item);
        return (
          <article className="booking-card panel" key={b.id}>
            <img src={"/images/" + p.image + ".jpg"} alt="" />
            <div className="booking-card-body">
              <span className={"status-badge status-" + b.status.toLowerCase()}>
                {t[bookingKeys[b.status]]}
              </span>
              <h3>{p.name[lang]}</h3>
              <p>
                {formatDate(b.start, lang)}
                {p.category === "stay"
                  ? " – " + formatDate(b.end, lang)
                  : ""} · {t.people}: {b.people}
              </p>
              <strong>{price(b.total)}</strong>
              <div className="booking-buttons">
                {b.status === "PENDING" && (
                  <>
                    <button
                      className="btn primary small"
                      disabled={!!busy}
                      onClick={() => decide(b.id, "CONFIRMED")}
                    >
                      {t.demoConfirm}
                    </button>
                    <button
                      className="btn secondary small"
                      disabled={!!busy}
                      onClick={() => decide(b.id, "REJECTED")}
                    >
                      {t.demoReject}
                    </button>
                  </>
                )}
                {["PENDING", "CONFIRMED"].includes(b.status) && (
                  <button
                    className="text-button"
                    disabled={!!busy}
                    onClick={() => decide(b.id, "CANCELLED")}
                  >
                    {t.cancel}
                  </button>
                )}
              </div>
              <small className="muted">{t.bookingHint}</small>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function MapPage() {
  const {
    lang,
    t,
    plan,
    go,
    setDetail,
    price,
    offlinePack,
    offlineBusy,
    downloadOffline,
    deleteOffline,
    geo,
    locate,
    gpsBusy,
  } = useApp();
  const [selected, setSelected] = useState(null),
    [routeOnly, setRouteOnly] = useState(false);
  const ids = [
    ...new Set(
      [...plan.items]
        .sort((a, b) => a.day - b.day)
        .map((r) => r.placeId)
        .map((id) => events.find((e) => e.id === id)?.placeId || id),
    ),
  ];
  const points = routeOnly
    ? catalog.filter((p) => ids.includes(p.id))
    : catalog;
  return (
    <div className="page-container inner-page">
      <PageHeading eyebrow="FIND YOUR WAY" title={t.mapTitle} text={t.mapSub} />
      <div className="map-layout">
        <aside className="map-sidebar">
          <div className="segmented">
            <button
              className={!routeOnly ? "active" : ""}
              onClick={() => setRouteOnly(false)}
            >
              {t.allPoints}
            </button>
            <button
              className={routeOnly ? "active" : ""}
              onClick={() => setRouteOnly(true)}
            >
              {t.route}
            </button>
          </div>
          <div className="map-place-list">
            {points.length ? (
              points.map((p) => (
                <button
                  key={p.id}
                  className={
                    "map-place " + (selected?.id === p.id ? "selected" : "")
                  }
                  onClick={() => setSelected(p)}
                >
                  <img src={"/images/" + p.image + ".jpg"} alt="" />
                  <span>
                    <strong>{p.name[lang]}</strong>
                    <small>
                      {t[p.region]} · {p.price ? price(p.price) : t.free}
                    </small>
                  </span>
                  <MapPin size={16} />
                </button>
              ))
            ) : (
              <p className="muted map-empty">{t.noRoute}</p>
            )}
          </div>
          <div className="offline-card">
            <div className="offline-icon">
              <Download size={22} />
            </div>
            <h3>{offlinePack ? t.offlineReady : t.offlineDownload}</h3>
            <p>{t.offlineDescription}</p>
            <button
              className={
                "btn " + (offlinePack ? "secondary" : "primary") + " full"
              }
              disabled={offlineBusy}
              onClick={offlinePack ? deleteOffline : downloadOffline}
            >
              {offlineBusy ? (
                <LoaderCircle size={17} className="spin" />
              ) : offlinePack ? (
                <Check size={17} />
              ) : (
                <Download size={17} />
              )}{" "}
              {offlineBusy
                ? t.downloading
                : offlinePack
                  ? t.offlineRemove
                  : t.offlineDownload}
            </button>
          </div>
        </aside>
        <section className="map-main">
          <RegionMap
            points={points}
            onSelect={setSelected}
            lang={lang}
            t={t}
            selected={selected?.id}
            position={geo}
            routeIds={routeOnly ? ids : []}
          />
          <button
            className="btn map-locate"
            disabled={gpsBusy}
            onClick={locate}
          >
            {gpsBusy ? (
              <LoaderCircle size={17} className="spin" />
            ) : (
              <Navigation size={17} />
            )}{" "}
            {t.myLocation}
          </button>
          {selected && (
            <div className="selected-map-card">
              <img src={"/images/" + selected.image + ".jpg"} alt="" />
              <div>
                <span>{t[selected.category]}</span>
                <h3>{selected.name[lang]}</h3>
                <button
                  className="text-button"
                  onClick={() => setDetail(selected)}
                >
                  {t.more}
                  <ChevronRight size={15} />
                </button>
              </div>
              <button
                className="icon-btn"
                onClick={() => setSelected(null)}
                aria-label={t.close}
              >
                <X size={17} />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function SafetyPage() {
  const {
    lang,
    t,
    checkins,
    active,
    notifications,
    now,
    refresh,
    run,
    busy,
    notify,
    geo,
    locate,
    gpsBusy,
    serverAvailable,
  } = useApp();
  const [placeId, setPlaceId] = useState("ala-archa"),
    [contact, setContact] = useState("Айжан"),
    [returnTime, setReturnTime] = useState(() => kgInput(Date.now() + 3600000)),
    [notifyTime, setNotifyTime] = useState(() => kgInput(Date.now() + 5400000)),
    [consent, setConsent] = useState(false),
    [showNew, setShowNew] = useState(false);
  const current = active || (!showNew ? checkins[0] : null),
    terminal = current && !isActive(current);
  const remaining = current
    ? Math.max(0, Math.ceil((current.notifyAt - now) / 1000))
    : 0;
  const countdown =
    remaining >= 86400
      ? `${Math.floor(remaining / 86400)} ${t.days}`
      : `${String(Math.floor(remaining / 3600)).padStart(2, "0")}:${String(Math.floor((remaining % 3600) / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
  async function activate(accelerated) {
    await run("activate", async () => {
      const body = { placeId, contact, consent, accelerated, location: geo };
      if (!accelerated) {
        body.returnAt = fromKgInput(returnTime);
        body.notifyAt = fromKgInput(notifyTime);
      }
      await api("/checkins", "POST", body);
      setShowNew(false);
      await refresh();
      notify(t.checkinSuccess);
    });
  }
  async function change(action) {
    await run(action, async () => {
      const body = { action, version: current.version };
      if (action === "extend") {
        body.returnAt = new Date(
          Math.max(current.returnAt, now) + 1800000,
        ).toISOString();
        body.notifyAt = new Date(
          Math.max(current.notifyAt, now) + 1800000,
        ).toISOString();
      }
      if (action === "location") {
        const position = await locate();
        if (!position) return;
        body.location = position;
      }
      try {
        await api("/checkins/" + current.id, "PATCH", body);
      } catch (error) {
        if (!error.code) {
          notify(t.checkinOffline, "error");
          return;
        }
        throw error;
      }
      await refresh();
      if (action !== "location")
        notify(
          t[
            action === "complete"
              ? "returnSuccess"
              : action === "extend"
                ? "extendSuccess"
                : "cancelSuccess"
          ],
        );
      else notify(t.gpsUpdated);
    });
  }
  return (
    <div className="page-container inner-page">
      <PageHeading
        eyebrow="JOLGO CHECK-IN"
        title={t.safetyTitle}
        text={t.safetySub}
      />
      <div className="safety-notice">
        <Info size={19} />
        <p>{t.safetyDemo}</p>
      </div>
      <div className="safety-layout">
        <section className="panel safety-main">
          {!current ? (
            <>
              <div className="panel-heading">
                <ShieldCheck size={23} />
                <h2>{t.setup}</h2>
              </div>
              <form
                className="form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  activate(false);
                }}
              >
                <label>
                  {t.where}
                  <Select
                    value={placeId}
                    onChange={(e) => setPlaceId(e.target.value)}
                  >
                    {catalog
                      .filter((p) =>
                        ["nature", "hike", "culture"].includes(p.category),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name[lang]}
                        </option>
                      ))}
                  </Select>
                </label>
                <label>
                  {t.contact}
                  <input
                    required
                    maxLength="80"
                    placeholder={t.contactPlaceholder}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                  <small>{t.contactInfo}</small>
                </label>
                <div className="form-row">
                  <label>
                    {t.returnAt}
                    <input
                      type="datetime-local"
                      required
                      value={returnTime}
                      onChange={(e) => setReturnTime(e.target.value)}
                    />
                  </label>
                  <label>
                    {t.notifyAt}
                    <input
                      type="datetime-local"
                      required
                      value={notifyTime}
                      onChange={(e) => setNotifyTime(e.target.value)}
                    />
                  </label>
                </div>
                <small className="muted">{t.dateNote}</small>
                <button
                  type="button"
                  className="gps-input"
                  onClick={locate}
                  disabled={gpsBusy}
                >
                  <Navigation size={18} />
                  <span>
                    {gpsBusy
                      ? t.locating
                      : geo
                        ? `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)}`
                        : t.myLocation}
                  </span>
                  {geo && <Check size={16} />}
                </button>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    required
                  />
                  <span>{t.consent}</span>
                </label>
                <button
                  className="btn primary full"
                  disabled={!!busy || !consent || !contact.trim()}
                  type="submit"
                >
                  {busy === "activate" ? (
                    <LoaderCircle size={19} className="spin" />
                  ) : (
                    <ShieldCheck size={19} />
                  )}{" "}
                  {t.activate}
                </button>
                <div className="quick-demo">
                  <button
                    type="button"
                    className="btn secondary full"
                    disabled={!!busy || !consent || !contact.trim()}
                    onClick={() => activate(true)}
                  >
                    <Play size={16} />
                    {t.quickDemo}
                  </button>
                  <small>{t.quickDemoHint}</small>
                </div>
              </form>
            </>
          ) : (
            <>
              <div className={"checkin-status " + current.state.toLowerCase()}>
                <div className="status-shield">
                  {terminal ? (
                    <CheckCircle2 size={40} />
                  ) : current.state === "OVERDUE" ? (
                    <Bell size={40} />
                  ) : (
                    <ShieldCheck size={40} />
                  )}
                </div>
                <span className="eyebrow">{t.demoMode}</span>
                <h2>{t[stateKeys[current.state]]}</h2>
                <p>
                  {
                    t[
                      current.state === "OVERDUE"
                        ? "overdueHint"
                        : current.state === "GRACE"
                          ? "graceHint"
                          : current.state === "CANCELLED"
                            ? "cancelledHint"
                            : terminal
                              ? "completedHint"
                              : "activeHint"
                    ]
                  }
                </p>
              </div>
              {!terminal && (
                <div className="countdown">
                  <span>{t.remaining}</span>
                  <strong>{countdown}</strong>
                  <span className="server-state">
                    {serverAvailable ? (
                      <>
                        <Cloud size={14} /> {t.serverSaved}
                      </>
                    ) : (
                      <>
                        <WifiOff size={14} /> {t.lastSynced}
                      </>
                    )}
                  </span>
                </div>
              )}
              <dl className="checkin-details">
                <div>
                  <dt>{t.where}</dt>
                  <dd>
                    {catalog.find((p) => p.id === current.placeId)?.name[lang]}
                  </dd>
                </div>
                <div>
                  <dt>{t.contact}</dt>
                  <dd>{current.contact}</dd>
                </div>
                <div>
                  <dt>{t.returnTime}</dt>
                  <dd>
                    {formatDate(current.returnAt, lang)} ·{" "}
                    {formatTime(current.returnAt, lang)}
                  </dd>
                </div>
                <div>
                  <dt>{t.notifyTime}</dt>
                  <dd>
                    {formatDate(current.notifyAt, lang)} ·{" "}
                    {formatTime(current.notifyAt, lang)}
                  </dd>
                </div>
                <div>
                  <dt>{t.lastLocation}</dt>
                  <dd>
                    {current.location ? (
                      <>
                        <span>
                          {current.location.lat.toFixed(5)},{" "}
                          {current.location.lng.toFixed(5)}
                        </span>
                        <small>
                          {t.accuracy}: {Math.round(current.location.accuracy)}{" "}
                          {t.m} · {formatTime(current.location.timestamp, lang)}
                        </small>
                      </>
                    ) : (
                      t.noLocation
                    )}
                  </dd>
                </div>
              </dl>
              {!terminal ? (
                <div className="checkin-actions">
                  <button
                    className="btn primary full return-button"
                    disabled={!!busy}
                    onClick={() => change("complete")}
                  >
                    <CheckCircle2 size={22} />
                    {t.returnBtn}
                  </button>
                  <div className="form-row">
                    <button
                      className="btn secondary"
                      disabled={!!busy}
                      onClick={() => change("extend")}
                    >
                      <Clock size={16} />
                      {t.extend}
                    </button>
                    <button
                      className="btn secondary"
                      disabled={!!busy || gpsBusy}
                      onClick={() => change("location")}
                    >
                      <Navigation size={16} />
                      {t.updateGps}
                    </button>
                  </div>
                  {current.state === "ACTIVE" && (
                    <button
                      className="text-button subtle"
                      disabled={!!busy}
                      onClick={() => change("cancel")}
                    >
                      {t.cancel}
                    </button>
                  )}
                </div>
              ) : (
                <button
                  className="btn primary full"
                  onClick={() => setShowNew(true)}
                >
                  <Plus size={18} />
                  {t.newCheckin}
                </button>
              )}
            </>
          )}
        </section>
        <aside className="safety-aside">
          <section className="panel log-panel">
            <div className="panel-heading">
              <Bell size={21} />
              <h2>{t.notifyLog}</h2>
              <span className="count">{notifications.length}</span>
            </div>
            <p className="muted">{t.logSub}</p>
            {notifications.length ? (
              <div className="notification-list">
                {notifications.slice(0, 12).map((n) => (
                  <article
                    className={
                      "notification " + (n.kind === "OVERDUE" ? "alert" : "")
                    }
                    key={n.id}
                  >
                    <span className="notification-icon">
                      {n.kind === "OVERDUE" ? (
                        <Bell size={17} />
                      ) : n.kind === "RETURNED" ? (
                        <Check size={17} />
                      ) : (
                        <Clock size={17} />
                      )}
                    </span>
                    <div>
                      <strong>{t[n.kind]}</strong>
                      <time>
                        {formatTime(n.created, lang)} · {n.contact}
                      </time>
                      <span className="simulated-tag">{t.simulated}</span>
                      {n.kind === "OVERDUE" && (
                        <p>
                          {n.location
                            ? `${n.location.lat.toFixed(5)}, ${n.location.lng.toFixed(5)} · ${formatTime(n.location.timestamp, lang)}`
                            : t.noLocation}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-log">
                <Mail size={34} />
                <p>{t.noNotifications}</p>
              </div>
            )}
          </section>
          <section className="how-it-works">
            <h3>{t.setup}</h3>
            {[Clock, Users, CheckCircle2].map((Icon, i) => (
              <div key={i}>
                <span>
                  <Icon size={18} />
                </span>
                {t["step" + (i + 1)]}
              </div>
            ))}
          </section>
          {checkins.length > 1 && (
            <section className="panel history-panel">
              <h3>{t.history}</h3>
              {checkins.slice(1, 5).map((c) => (
                <div key={c.id}>
                  <span>
                    {catalog.find((p) => p.id === c.placeId)?.name[lang]}
                  </span>
                  <small>{t[stateKeys[c.state]]}</small>
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function EventsPage() {
  const { lang, t, price, addPlace } = useApp();
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [region, setRegion] = useState("all");
  const visible = events.filter(
    (e) =>
      (!from || plusDays(eventDate(e), e.duration - 1) >= from) &&
      (!to || eventDate(e) <= to) &&
      (region === "all" || e.region === region),
  );
  return (
    <div className="page-container inner-page">
      <PageHeading
        eyebrow="CULTURE & CONNECTIONS"
        title={t.eventsTitle}
        text={t.eventsSub}
      />
      <div className="events-toolbar panel">
        <label>
          {t.fromDate}
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          {t.toDate}
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label>
          {t.allRegions}
          <Select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="all">{t.allRegions}</option>
            {["chuy", "issyk", "naryn"].map((r) => (
              <option key={r} value={r}>
                {t[r]}
              </option>
            ))}
          </Select>
        </label>
        <button
          className="text-button"
          onClick={() => {
            setFrom("");
            setTo("");
            setRegion("all");
          }}
        >
          {t.resetFilters}
        </button>
      </div>
      <p className="demo-caption">
        <Info size={15} />
        {t.eventNote}
      </p>
      <div className="event-grid">
        {visible.map((event) => {
          const date = eventDate(event);
          return (
            <article className="event-card" key={event.id}>
              <div className="event-image">
                <img
                  src={"/images/" + event.image + ".jpg"}
                  alt={event.name[lang]}
                />
                <span className="event-date">
                  <strong>{Number(date.slice(-2))}</strong>
                  <small>
                    {formatDate(date, lang, { day: undefined, month: "short" })}
                  </small>
                </span>
                <span className="image-tag">{t.sampleEvent}</span>
              </div>
              <div className="event-body">
                <span className="location-line">
                  <MapPin size={14} />
                  {t[event.region]}
                </span>
                <h2>{event.name[lang]}</h2>
                <p>{event.description[lang]}</p>
                <div className="event-bottom">
                  <strong>{event.price ? price(event.price) : t.free}</strong>
                  <button
                    className="btn secondary small"
                    onClick={() => addPlace(event.id)}
                  >
                    <Plus size={16} />
                    {t.addEvent}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!visible.length && (
        <Empty
          icon={CalendarDays}
          title={t.eventEmpty}
          text={t.emptySearchText}
        />
      )}
    </div>
  );
}

function PageHeading({ eyebrow, title, text }) {
  return (
    <div className="page-heading">
      <span className="eyebrow green">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}
function Credits({ onClose }) {
  const { t } = useApp();
  const [credits, setCredits] = useState([]);
  useEffect(() => {
    fetch("/image-credits.json")
      .then((r) => r.json())
      .then(setCredits)
      .catch(() => {});
  }, []);
  return (
    <Modal title={t.credits} onClose={onClose}>
      <div className="modal-content">
        <h2>{t.credits}</h2>
        <p>{t.creditsIntro}</p>
        <div className="credits-list">
          {credits.map((c) => (
            <div key={c.file}>
              <img src={c.file} alt="" />
              <div>
                <strong>{c.title}</strong>
                <p>
                  {c.author} ·{" "}
                  <a
                    href={c.licenseUrl || c.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {c.license}
                  </a>
                </p>
                <a href={c.source} target="_blank" rel="noreferrer">
                  {t.source}
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          ))}
        </div>
        <p>
          <a
            href="https://www.naturalearthdata.com/about/terms-of-use/"
            target="_blank"
            rel="noreferrer"
          >
            {t.mapData}
          </a>
        </p>
      </div>
    </Modal>
  );
}
