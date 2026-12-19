import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import PoolLight from "./PoolLight";
import { clamp, createTiffin, smooth } from "./tiffin";
const chapters = [
  {
    at: 0,
    label: "Welcome",
    title: "Surplus food,",
    accent: "served again.",
    text: "Relay connects restaurants across India with local NGOs that can collect good food before it goes to waste.",
    action: "Share surplus food",
    href: "/board?action=offer",
  },
  {
    at: 0.195,
    label: "List",
    title: "What’s left",
    accent: "in the kitchen?",
    text: "Tell nearby NGOs what you’ve packed, how much there is and when they need to collect it.",
    action: "List an offer",
    href: "/board?action=offer",
  },
  {
    at: 0.33,
    label: "Find",
    title: "Look around",
    accent: "your city.",
    text: "Choose a city on the live map. Filter by food type and check the collection window before requesting a pickup.",
    action: "Find a pickup",
    href: "/board",
  },
  {
    at: 0.477,
    label: "Request",
    title: "One offer,",
    accent: "one collector.",
    text: "An NGO requests the full lot. The restaurant reviews its details before sharing the address and phone number.",
    action: "Join as an NGO",
    href: "/board?action=ngo",
  },
  {
    at: 0.594,
    label: "Check",
    title: "Take a",
    accent: "closer look.",
    text: "Check preparation time, allergens and storage instructions. Confirm credentials and food suitability directly with your partner.",
    action: "Read the pickup guide",
    href: "/board?action=guide",
  },
  {
    at: 0.79,
    label: "Collect",
    title: "Ready to",
    accent: "hand over.",
    text: "At collection, the restaurant gives the NGO a six-digit code. The collector enters it to close the pickup.",
    action: "Open my pickups",
    href: "/board?action=mine",
  },
  {
    at: 0.936,
    label: "Plan",
    title: "More kitchens",
    accent: "to reach?",
    text: "Compare delivery time, cost and transport emissions with a Bengaluru example. Explore routes in 3D or enter your own network.",
    action: "Try the planner",
    href: "/planner",
  },
];
const cuts = [0, 0.119, 0.267, 0.409, 0.524, 0.72, 0.884];
const shades = ["Spice", "Glacier", "Moss", "Oxblood"];
const arrow = (angle = 0) => (
  <svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ transform: "rotate(" + angle + "deg)" }}
    aria-hidden="true"
  >
    <path d="M4 12h16m-7-7 7 7-7 7" />
  </svg>
);
function Brand() {
  return (
    <a className="brand" href="/" aria-label="Relay home">
      <img src="/mark.svg" width="37" height="37" alt="" />
      Relay
    </a>
  );
}
function Story({ paused }: { paused: boolean }) {
  const stage = useRef<HTMLElement>(null),
    frame = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    copy = useRef<HTMLDivElement>(null),
    bead = useRef<HTMLSpanElement>(null);
  const [page, setPage] = useState(0),
    [look, pick] = useState(0),
    [fallback, setFallback] = useState(false);
  const control = useRef({
    paint: () => {},
    turn: 0,
    look: 0,
    paused: false,
    skip: (i: number) => {},
    p: 0,
  });
  const model = control.current;
  model.paused = paused;
  useEffect(() => {
    model.paint();
  }, [paused]);
  useEffect(() => {
    const host = stage.current!,
      el = canvas.current!,
      screen = frame.current!,
      text = copy.current!,
      dot = bead.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let alive = true,
      vis = true,
      id = 0,
      previous = 0,
      clock = 0,
      p = 0,
      target = 0,
      start = 0,
      distance = 1,
      chapter = 0,
      mx = 0,
      my = 0,
      x = 0,
      y = 0,
      rotation = 0,
      dotY = 0,
      velocity = 0,
      intro = 0,
      delay = 0,
      settle = 0;
    let graphics: ReturnType<typeof createTiffin> | undefined;
    const scroll = () => {
      target = clamp((scrollY - start) / distance);
      tick();
    };
    function layout() {
      start = host.getBoundingClientRect().top + scrollY;
      distance = Math.max(1, host.offsetHeight - screen.offsetHeight);
      graphics?.resize();
      scroll();
    }
    function go(i: number) {
      const top =
        i >= chapters.length
          ? start + host.offsetHeight
          : start + distance * chapters[Math.max(i, 0)].at;
      window.scrollTo({
        top,
        behavior: media.matches || model.paused ? "instant" : "smooth",
      });
    }
    model.skip = go;
    function tick() {
      clearTimeout(delay);
      if (!id && vis && !document.hidden && alive)
        id = requestAnimationFrame(draw);
    }
    function draw(now: number) {
      id = 0;
      if (!alive || !vis || document.hidden) return;
      const dt = previous ? Math.min(0.05, (now - previous) / 1000) : 0.016;
      previous = now;
      const still = media.matches || model.paused;
      const a = still ? 1 : 1 - Math.exp(-dt / 0.105);
      p += (target - p) * a;
      if (Math.abs(target - p) < 0.00006) p = target;
      model.p = p;
      let next = 0;
      for (let j = 1; j < cuts.length; j++) if (p >= cuts[j]) next = j;
      if (next !== chapter) {
        chapter = next;
        setPage(next);
      }
      const fade = still
        ? 1
        : Math.min(smooth(cuts[next], cuts[next] + 0.018, p) || 0, 1);
      settle = Math.abs(target - p) < 0.001 ? settle + dt : 0;
      const on = Math.max(
        smooth(0.03, 0.25, settle),
        Math.min(
          next === 0 ? 1 : fade,
          next === 6
            ? 1
            : 1 - smooth(cuts[next + 1] - 0.018, cuts[next + 1], p),
        ),
      );
      text.style.opacity = String(still ? 1 : on);
      text.style.filter =
        still || on > 0.999 ? "none" : "blur(" + (1 - on) * 9 + "px)";
      text.style.transform = still
        ? "none"
        : "translate3d(0," +
          (p < chapters[next].at ? 1 : -1) * (1 - on) * 18 +
          "px,0)";
      if (still) {
        dotY = next;
        velocity = 0;
      } else {
        velocity += (next - dotY) * 205 * dt;
        velocity *= Math.exp(-18 * dt);
        dotY += velocity * dt;
      }
      dot.style.transform =
        "translateY(" +
        dotY * 30 +
        "px) scaleY(" +
        (1 + Math.min(0.8, Math.abs(velocity) * 0.1)) +
        ")";
      screen.style.setProperty("--progress", String(p));
      if (!still) clock += dt;
      rotation += (model.turn - rotation) * a;
      x += (mx - x) * a;
      y += (my - y) * a;
      if (graphics) {
        intro = still || p > 0.02 ? 1 : Math.min(1, intro + dt * 1.17);
        graphics.render(
          p,
          clock,
          rotation,
          still ? 0 : x,
          still ? 0 : y,
          model.look,
          1 - Math.pow(1 - intro, 4),
        );
        el.classList.add("painted");
      }
      if (!still && graphics) {
        delay = window.setTimeout(
          () => {
            delay = 0;
            tick();
          },
          p === target && Math.abs(model.turn - rotation) < 0.003 ? 26 : 7,
        );
      } else if (!still && (p !== target || settle < 0.26)) tick();
    }
    function visibility() {
      cancelAnimationFrame(id);
      id = 0;
      previous = 0;
      clearTimeout(delay);
      tick();
    }
    const io = new IntersectionObserver(([e]) => {
      vis = e.isIntersecting;
      visibility();
    });
    io.observe(screen);
    const ro = new ResizeObserver(layout);
    ro.observe(screen);
    model.paint = tick;
    const move = (e: PointerEvent) => {
      if (!vis || media.matches || e.pointerType === "touch") return;
      mx = clamp(e.clientX / innerWidth) * 2 - 1;
      my = clamp(e.clientY / innerHeight) * 2 - 1;
      tick();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      el.classList.remove("painted");
      setFallback(true);
      graphics?.dispose();
      graphics = undefined;
    };
    el.addEventListener("webglcontextlost", lost);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("resize", layout);
    document.addEventListener("visibilitychange", visibility);
    media.addEventListener("change", visibility);
    layout();
    p = target;
    Promise.all([
      document.fonts.load("600 100px Newsreader").catch(() => []),
      document.fonts.ready,
    ]).then(() => {
      if (!alive) return;
      try {
        if (
          el.getContext("webgl2", {
            alpha: true,
            antialias: false,
            powerPreference: "low-power",
          })
        )
          graphics = createTiffin(el, tick);
        else setFallback(true);
      } catch {
        setFallback(true);
      }
      tick();
    });
    return () => {
      alive = false;
      cancelAnimationFrame(id);
      clearTimeout(delay);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("resize", layout);
      document.removeEventListener("visibilitychange", visibility);
      media.removeEventListener("change", visibility);
      el.removeEventListener("webglcontextlost", lost);
      if (graphics) {
        graphics.dispose();
        el.getContext("webgl2")
          ?.getExtension("WEBGL_lose_context")
          ?.loseContext();
      }
    };
  }, []);
  const current = chapters[page],
    last = useRef(0),
    dragged = useRef(false);
  const nextLabel =
    page === 0
      ? "Scroll to unpack"
      : page === 6
        ? "Estimate your impact"
        : "Next · " + chapters[page + 1]?.label;
  const [announced, announce] = useState("");
  useEffect(() => {
    const t = setTimeout(
      () =>
        announce(
          chapters[page].label +
            ". " +
            chapters[page].title +
            " " +
            chapters[page].accent,
        ),
      350,
    );
    return () => clearTimeout(t);
  }, [page]);
  function turn(amount: number) {
    model.turn += amount;
    model.paint();
  }
  return (
    <section ref={stage} id="journey" aria-label="Relay food rescue story">
      <div className={"frame tone" + page} ref={frame}>
        <div className="wash" aria-hidden="true" />
        <div className="visual">
          <div className="shadow" />
          <canvas ref={canvas} aria-hidden="true" />
          <div className="fallback" aria-hidden="true" />
          {!fallback && (
            <button
              className="spin"
              aria-label={
                page === 5
                  ? "Rotate the dish. Drag or use arrow keys."
                  : "Turn the tiffin. Drag or use arrow keys."
              }
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                last.current = e.clientX;
                dragged.current = false;
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  if (Math.abs(e.clientX - last.current) > 1)
                    dragged.current = true;
                  turn((e.clientX - last.current) * 0.012);
                  last.current = e.clientX;
                }
              }}
              onKeyDown={(e) => {
                if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                  e.preventDefault();
                  turn(e.key === "ArrowRight" ? 0.3 : -0.3);
                }
              }}
              onClick={(e) => {
                if (!e.detail || !dragged.current) turn(Math.PI / 2);
              }}
            />
          )}
        </div>
        <span className="sr" role="status" aria-atomic="true">
          {announced}
        </span>
        <div className="words" ref={copy}>
          <div className="eyebrow">
            <span className="pip" />
            {!page
              ? "Food rescue in India"
              : "0" + page + " / 06  ·  " + current.label}
          </div>
          <h1>
            {current.title}
            <br />
            <i>{current.accent}</i>
          </h1>
          <p>{current.text}</p>
          <div className="actions">
            <a className="action" href={current.href}>
              {page === 0 ? (
                <>
                  <span className="long">{current.action}</span>
                  <span className="short">Share food</span>
                </>
              ) : (
                current.action
              )}
              {arrow(-45)}
            </a>
            {!page && (
              <a className="lineLink" href="/board">
                Find a pickup {arrow()}
              </a>
            )}
          </div>
        </div>
        <div className="rail frost" role="group" aria-label="Jump to a chapter">
          <div className="beads">
            <span ref={bead} />
            {chapters.map((c) => (
              <i key={c.label} />
            ))}
          </div>
          {chapters.map((c, i) => (
            <button
              key={c.label}
              aria-label={c.label}
              aria-current={page === i ? "step" : undefined}
              onClick={() => model.skip(i)}
            >
              <span>{c.label}</span>
            </button>
          ))}
        </div>
        <div className="lower">
          <button
            className="unpack"
            aria-label={nextLabel}
            onClick={() => model.skip(page + 1)}
          >
            <span>{arrow(90)}</span>
            {nextLabel}
          </button>
          <div
            className="finishes frost"
            hidden={fallback || page === 5}
            role="group"
            aria-label="Tiffin colour"
          >
            <span className="dragHint" aria-hidden="true">
              ↔ Drag to turn
            </span>
            {shades.map((name, i) => (
              <button
                key={name}
                aria-label={name}
                title={name}
                aria-pressed={i === look}
                onClick={() => {
                  model.look = i;
                  pick(i);
                  model.paint();
                }}
              >
                <i />
              </button>
            ))}
          </div>
          {page === 5 && !fallback && (
            <div className="dishHint frost">↔ Drag to turn</div>
          )}
        </div>
        {page === 4 && (
          <span className="inspect frost">
            Ingredients · Storage · Use-by time
          </span>
        )}
        <div className="meter" aria-hidden="true" />
      </div>
    </section>
  );
}
function Impact({ paused }: { paused: boolean }) {
  const [kg, set] = useState(10),
    [days, select] = useState(3);
  const weekly = kg * days;
  return (
    <section id="impact" aria-label="Surplus calculator">
      <PoolLight className="pool" speed={paused ? 0 : 0.58} />
      <div className="calc frost">
        <div className="eyebrow">A four-week estimate</div>
        <h2>
          What could <i>you share?</i>
        </h2>
        <div className="controls">
          <label htmlFor="kg">Food per pickup</label>
          <div className="counter">
            <button
              aria-label="One kilogram less"
              disabled={kg <= 1}
              onClick={() => set(kg - 1)}
            >
              −
            </button>
            <output id="kg">{kg} kg</output>
            <button
              aria-label="One kilogram more"
              disabled={kg >= 500}
              onClick={() => set(kg + 1)}
            >
              +
            </button>
          </div>
        </div>
        <input
          aria-label="Kilograms per pickup"
          type="range"
          min="1"
          max="500"
          value={kg}
          onChange={(e) => set(+e.target.value)}
        />
        <div className="controls">
          <span>Pickups per week</span>
          <div className="tabs" role="group" aria-label="Pickups per week">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button
                key={n}
                aria-pressed={days === n}
                onClick={() => select(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="total" role="status" aria-atomic="true">
          <strong key={weekly}>
            {(4 * weekly).toLocaleString("en-IN")} kg
          </strong>
          <span>
            of food available
            <br />
            over four weeks
          </span>
        </div>
        <a className="action" href="/board?action=offer">
          List your surplus {arrow(-45)}
        </a>
      </div>
    </section>
  );
}
function App() {
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (location.hash === "#impact")
      document.getElementById("impact")?.scrollIntoView();
  }, []);
  return (
    <>
      <svg width="0" height="0" aria-hidden="true" className="defs">
        <defs>
          <filter id="goo">
            <feGaussianBlur stdDeviation="3.3" />
            <feColorMatrix
              type="matrix"
              values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 26 -10"
            />
          </filter>
          <filter id="ripple">
            <feTurbulence
              baseFrequency=".04"
              numOctaves="2"
              seed="3"
              result="map"
            />
            <feDisplacementMap in="SourceGraphic" in2="map" scale="2" />
          </filter>
        </defs>
      </svg>
      <a className="skip" href="/board">
        Skip to live pickups
      </a>
      <header>
        <Brand />
        <nav className="frost">
          <button
            onClick={() =>
              window.scrollTo({
                top: document.getElementById("journey")!.offsetHeight * 0.184,
                behavior:
                  paused ||
                  matchMedia("(prefers-reduced-motion: reduce)").matches
                    ? "instant"
                    : "smooth",
              })
            }
          >
            How it works
          </button>
          <a className="estimate" href="#impact">
            Estimate
          </a>
          <a href="/board">Live board</a>
          <a href="/planner">Planner</a>
        </nav>
        <a className="signin frost" href="/board?action=login">
          Sign in {arrow(-45)}
        </a>
      </header>
      <button
        className="pause frost"
        aria-label={paused ? "Resume motion" : "Pause motion"}
        title={paused ? "Resume motion" : "Pause motion"}
        onClick={() => pause(!paused)}
      >
        {paused ? (
          "▶"
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14">
            <path stroke="currentColor" strokeWidth="2.5" d="M4 1v12M10 1v12" />
          </svg>
        )}
      </button>
      <main>
        <Story paused={paused} />
        <Impact paused={paused} />
      </main>
      <footer style={{ animationPlayState: paused ? "paused" : "running" }}>
        <div className="closing">
          <h2>
            Pull up <i>a chair.</i>
          </h2>
          <div className="actions">
            <a className="action" href="/board?action=offer">
              I run a restaurant {arrow(-45)}
            </a>
            <a className="lineLink" href="/board?action=ngo">
              I represent an NGO {arrow()}
            </a>
          </div>
        </div>
        <div className="wordmark" aria-hidden="true">
          Relay
        </div>
        <div className="links">
          <span>Relay India · Food rescue</span>
          <a href="/board?action=guide">Safety & privacy</a>
          <a href="/planner">Route planner</a>
          <a href="https://github.com/zoquee/relay-india">GitHub ↗</a>
          <a href="#journey">Back to top ↑</a>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
