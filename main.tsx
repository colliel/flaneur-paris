import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Map,
  Heart,
  LocateFixed,
  Search,
  Landmark,
  Trees,
  Church,
  X,
  Navigation,
  Plus,
  Minus,
  Footprints,
  MapPin,
  Compass,
  ArrowUpRight,
  List,
} from "lucide-react";
import { places, Art, start, categories, type Point } from "./places";
import paris from "./paris.webp";
import "./style.css";

const stops = [0, 2, 4, 6, 1];
const icons = [Landmark, Church, Trees];
const distance = (a: Point, b: Point) => L.latLng(a).distanceTo(b);
const format = (m: number) =>
  m < 1000
    ? Math.round(m) + " м"
    : (m / 1000).toFixed(1).replace(".", ",") + " км";
const bounds = L.latLngBounds(
  L.CRS.EPSG3857.pointToLatLng(L.point(8296, 5635).multiplyBy(256), 14),
  L.CRS.EPSG3857.pointToLatLng(L.point(8300, 5638).multiplyBy(256), 14),
);
function remembered(): number[] {
  try {
    return JSON.parse(localStorage.flaneur || "[]");
  } catch {
    return [];
  }
}

function App() {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const [q, query] = useState(""),
    [category, filter] = useState(-1),
    [fav, save] = useState(remembered),
    [only, toggle] = useState(false);
  const [id, select] = useState<number | null>(null),
    [real, locate] = useState<Point | null>(null),
    [note, notify] = useState(""),
    [busy, wait] = useState(false);
  const [mobile, showMap] = useState(false),
    [demo, simulate] = useState(false),
    [step, next] = useState(0);
  const point = demo ? places[stops[step]].pos : real || start;
  const target =
    demo && id === stops[step] ? places[stops[(step + 1) % 5]] : null;
  const active = id === null ? null : places[id];
  const visible = places.filter(
    (p) =>
      (!only || fav.includes(p.id)) &&
      (category === -1 || category === p.category) &&
      p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  if (real || demo)
    visible.sort((a, b) => distance(point, a.pos) - distance(point, b.pos));
  function focus(i: number) {
    select(i);
    showMap(true);
    const m = map.current!;
    m.setView(places[i].pos, 15, { animate: false });
    m.panBy([0, 105], { animate: false });
  }
  function heart(i: number) {
    const list = fav.includes(i) ? fav.filter((x) => x !== i) : [...fav, i];
    save(list);
    if (only && !list.includes(i)) select(null);
    try {
      localStorage.flaneur = JSON.stringify(list);
    } catch {
      notify("Избранное сохранено только до закрытия страницы");
    }
  }
  function overview() {
    select(null);
    const m = map.current!;
    if (visible.length)
      m.fitBounds(L.latLngBounds(visible.map((p) => p.pos)), {
        padding: [83, 75],
        maxZoom: 15,
        animate: false,
      });
  }
  useEffect(() => {
    const m = (map.current = L.map(host.current!, {
      zoomControl: false,
      zoomSnap: 0.25,
      minZoom: 12,
      maxZoom: 17,
      maxBounds: bounds,
      maxBoundsViscosity: 1,
      attributionControl: false,
    }));
    L.imageOverlay(paris, bounds).addTo(m);
    const labels: [string, number, number][] = [
      ["МАРЕ", 48.859, 2.363],
      ["ЛАТИНСКИЙ КВАРТАЛ", 48.8485, 2.35],
      ["СЕН-ЖЕРМЕН", 48.854, 2.332],
      ["Сена", 48.862, 2.316],
      ["ШАЙО", 48.865, 2.289],
      ["МАДЛЕН", 48.871, 2.32],
      ["ГРО-КАЙУ", 48.859, 2.307],
      ["МОНПАРНАС", 48.844, 2.32],
      ["ПАЛЕ-РОЯЛЬ", 48.865, 2.34],
    ];
    labels.forEach(([html, a, b]) =>
      L.marker([a, b], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({ html, className: "district", iconSize: [130, 18] }),
      }).addTo(m),
    );
    m.on("click", () => select(null));
    function size() {
      m.invalidateSize();
      m.setMinZoom(
        Math.ceil(
          4 *
            (14 +
              Math.log2(Math.max(m.getSize().x / 1024, m.getSize().y / 768))),
        ) / 4,
      );
      overview();
    }
    overview();
    size();
    const watcher = new ResizeObserver(size);
    watcher.observe(host.current!);
    return () => {
      watcher.disconnect();
      m.remove();
    };
  }, []);
  useEffect(() => {
    const m = map.current!,
      layer = L.layerGroup().addTo(m);
    if (demo)
      L.polyline(
        stops.map((i) => places[i].pos),
        { color: "#5441ca", dashArray: "5 8", weight: 4, interactive: false },
      ).addTo(layer);
    if (bounds.contains(point))
      L.circleMarker(point, {
        radius: 9,
        color: "white",
        weight: 3,
        fillColor: "#147dfa",
        fillOpacity: 1,
        className: "dot",
      }).addTo(layer);
    visible.forEach((p) => {
      const Icon = icons[p.category];
      L.marker(p.pos, {
        title: p.name,
        zIndexOffset: id === p.id ? 500 : 0,
        icon: L.divIcon({
          className: "pin c" + p.category + (id === p.id ? " chosen" : ""),
          iconSize: [39, 39],
          iconAnchor: [19, 39],
          html: renderToStaticMarkup(
            <>
              <Icon size={20} />
              <span>{p.name}</span>
            </>,
          ),
        }),
      })
        .on("click", () => focus(p.id))
        .addTo(layer);
    });
    return () => {
      layer.remove();
    };
  }, [q, category, fav, only, id, real, demo, step]);
  function gps() {
    if (!navigator.geolocation)
      return notify(
        "Геолокация недоступна. Откройте через HTTPS или localhost.",
      );
    wait(true);
    notify("");
    select(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const p: Point = [coords.latitude, coords.longitude];
        wait(false);
        simulate(false);
        locate(p);
        if (bounds.contains(p)) {
          map.current!.setView(p, 15);
          showMap(true);
        } else {
          overview();
          notify(
            "Вы вне центра Парижа. Расстояния рассчитаны от вашей позиции.",
          );
        }
      },
      (e) => {
        wait(false);
        notify(
          e.code === 1
            ? "Нет доступа к геопозиции. Разрешите его в браузере или выберите демо."
            : "Не удалось определить позицию. Повторите попытку или выберите демо.",
        );
      },
      { timeout: 10000, maximumAge: 30000 },
    );
  }
  function reset() {
    filter(-1);
    query("");
    select(null);
    toggle(false);
  }
  const bookmark = (i: number) => (
    <button
      className="heart"
      aria-label={fav.includes(i) ? "Убрать из избранного" : "В избранное"}
      onClick={() => heart(i)}
    >
      <Heart size={20} fill={fav.includes(i) ? "#6551d9" : "none"} />
    </button>
  );
  return (
    <>
      <header>
        <strong>
          <Map size={32} />
          Flâneur
        </strong>
        <nav>
          {["Карта", "Избранное"].map((t, i) => (
            <button
              key={t}
              className={+only === i ? "on" : ""}
              onClick={() => {
                reset();
                toggle(!!i);
                showMap(false);
                overview();
              }}
            >
              {i ? <Heart /> : <Compass />}
              {t}
              {i ? " · " + fav.length : ""}
            </button>
          ))}
        </nav>
        <b>
          <MapPin />
          Париж, Франция
        </b>
      </header>
      <main className={mobile ? "mobile" : ""}>
        <aside>
          <h1>Париж пешком</h1>
          <label>
            <Search />
            <input
              placeholder="Найти место"
              aria-label="Поиск мест"
              value={q}
              onChange={(e) => {
                query(e.target.value);
                select(null);
              }}
            />
            {q && (
              <button onClick={() => query("")}>
                <X />
              </button>
            )}
          </label>
          <section>
            {["Все", ...categories].map((c, i) => (
              <button
                key={c}
                className={category === i - 1 ? "active" : ""}
                onClick={() => {
                  filter(i - 1);
                  select(null);
                }}
              >
                {c}
              </button>
            ))}
          </section>
          <small>
            {only ? "Избранное" : "Места"} · {visible.length}
            <span>
              {demo ? "От точки демо" : real ? "От вас" : "От центра Парижа"} ·
              по прямой
            </span>
          </small>
          <article>
            {visible.map((p) => (
              <div
                key={p.id}
                className={"row " + (id === p.id ? "selected" : "")}
              >
                <button onClick={() => focus(p.id)}>
                  <Art id={p.id} />
                  <div>
                    <em>{categories[p.category]}</em>
                    <h3>{p.name}</h3>
                    <sub>
                      <Footprints />
                      {format(distance(p.pos, point))}
                    </sub>
                  </div>
                </button>
                {bookmark(p.id)}
              </div>
            ))}
            {!visible.length && (
              <p>
                {only && !fav.length
                  ? "Нажмите на сердце рядом с местом, чтобы сохранить его."
                  : "Совпадений нет."}
                <button onClick={reset}>Все места</button>
              </p>
            )}
          </article>
        </aside>
        <div className="stage">
          <div ref={host} id="map" />
          <div className="tools">
            <button disabled={busy} onClick={gps}>
              <LocateFixed />
              {busy ? "Поиск…" : "Где я"}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                notify("");
                simulate(!demo);
                next(0);
                if (!demo) {
                  reset();
                  focus(0);
                } else overview();
              }}
            >
              <Footprints />
              {demo ? "Завершить демо" : "Демо-прогулка"}
            </button>
          </div>
          <div className="zoom">
            <button title="Приблизить" onClick={() => map.current!.zoomIn()}>
              <Plus />
            </button>
            <button title="Отдалить" onClick={() => map.current!.zoomOut()}>
              <Minus />
            </button>
            <button title="Показать места" onClick={overview}>
              <Compass />
            </button>
          </div>
          {note && (
            <button role="status" className="note" onClick={() => notify("")}>
              {note}
              <X />
            </button>
          )}
          <footer>
            {active && (
              <div className="detail">
                <button
                  className="close"
                  aria-label="Закрыть"
                  onClick={() => select(null)}
                >
                  <X />
                </button>
                <Art id={active.id} />
                <div>
                  <em>
                    {categories[active.category]} ·{" "}
                    {format(distance(active.pos, point))}
                  </em>
                  <h3>{active.name}</h3>
                </div>
                {bookmark(active.id)}
                <p>{active.description}</p>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=" +
                    (target || active).pos.join(",") +
                    (demo ? "&origin=" + point.join(",") : "")
                  }
                >
                  <Navigation />
                  {target ? "К следующей точке" : "Пеший маршрут"}
                  <ArrowUpRight />
                </a>
              </div>
            )}
            {demo && (
              <button
                className="next"
                onClick={() => {
                  const s = (step + 1) % 5;
                  next(s);
                  reset();
                  focus(stops[s]);
                }}
              >
                Демо · {step + 1}/5　
                {step === 4 ? "Сначала" : "Следующая точка"} →
              </button>
            )}
          </footer>
          <div className="credit">
            <a href="https://openfreemap.org/" target="_blank">
              OpenFreeMap
            </a>{" "}
            ·{" "}
            <a href="https://openmaptiles.org/" target="_blank">
              OpenMapTiles
            </a>{" "}
            ·{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank">
              © OpenStreetMap contributors
            </a>
          </div>
        </div>
        <button className="switch" onClick={() => showMap(!mobile)}>
          {mobile ? <List /> : <Map />}
          {mobile ? "Список" : "Карта"}
        </button>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
