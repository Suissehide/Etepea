import {
  ArrowRight,
  Building2,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  Check,
  ChevronDown,
  CirclePlay,
  ClipboardCheck,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  Globe,
  History,
  ListChecks,
  LockKeyhole,
  type LucideIcon,
  MonitorPlay,
  Repeat,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  UserPlus,
  Users,
  Workflow,
  X,
} from "lucide-react";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CONTACT_EMAIL,
  CONTENT,
  type Copy,
  isContent,
  LANG_NAMES,
  LANGS,
  type Lang,
  type LegalPage,
  LINKEDIN_URL,
  type Page,
  pagePath,
  pathIn,
  VIDEO_POSTER,
  VIDEO_URL,
} from "./content";
import { type ContentId, contentPage, type Section } from "./pages";
import Trame from "./Trame";

// Une icône par entrée, dans l'ordre des textes de content.ts.
const MANUAL_ICONS = [Repeat, ClipboardCheck, CalendarDays, ChartColumn];
const TAB_ICONS = [CalendarRange, CalendarDays, ListChecks, Users];
const STEERING_ICONS = [ClipboardList, SlidersHorizontal, FileSpreadsheet];
const WHO_ICONS = [Building2, Workflow, Stethoscope, ShieldCheck];
const SECURITY_ICONS = [LockKeyhole, UserPlus, Eye, History];
const STEP_ICONS = [MonitorPlay, Settings2, UserPlus, CirclePlay];

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
const APP_URL = "https://app.etepea.fr";

const H2 =
  "text-3xl leading-[1.12] font-medium tracking-tight text-balance md:text-[2.75rem]";
const BTN =
  "inline-flex items-center justify-center rounded-xl px-5 py-3 font-medium transition-colors";
const BTN_DARK = `${BTN} bg-ink text-white hover:-translate-y-0.5 hover:bg-brand active:translate-y-0`;
const BTN_LIGHT = `${BTN} border border-line bg-white hover:border-ink`;
const WRAP = "mx-auto w-full max-w-6xl px-4 sm:px-6";
const SECTION = "py-20 md:py-28";
// Colonne de lecture, alignée sur le bord gauche de la page.
const NARROW = `${WRAP} *:max-w-3xl`;
// Contenu décalé à droite du fil.
const RAIL = `${WRAP} pl-10 sm:pl-14 lg:pl-20`;

export default function App({ lang, page }: { lang: Lang; page: Page }) {
  const t = CONTENT[lang];
  const home = page === "home" ? "" : pagePath(lang, "home");
  return (
    <>
      <Nav t={t} lang={lang} page={page} home={home} />
      <main>
        {page === "home" ? (
          <>
            <Hero t={t} />
            <Thread>
              <Manual t={t} />
              <Platform t={t} />
              <Steering t={t} />
              <Stakeholders t={t} />
              <Security t={t} />
              <Onboarding t={t} />
              <Demo t={t} lang={lang} />
            </Thread>
          </>
        ) : page === "demo" ? (
          <Thread>
            <Demo t={t} lang={lang} />
          </Thread>
        ) : isContent(page) ? (
          <ContentView t={t} id={page} />
        ) : (
          <Legal t={t} lang={lang} page={page} />
        )}
      </main>
      <Footer t={t} lang={lang} page={page} home={home} />
      <CookieNotice t={t} lang={lang} />
    </>
  );
}

// Le fil qui relie les sections, de la capture au formulaire.
function Thread({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-x-clip">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-4 w-px bg-[linear-gradient(transparent,var(--color-line)_7rem,var(--color-line)_calc(100%-7rem),transparent)] sm:left-[max(1.5rem,calc(50%-34.5rem))]"
      />
      {children}
    </div>
  );
}

const FAINT = [
  [0, 0],
  [17, 0],
  [0, 17],
  [34, 17],
  [17, 34],
  [34, 34],
];

function Logo() {
  return (
    <span className="inline-flex items-center gap-[0.35em] text-xl font-semibold tracking-tight">
      <svg viewBox="0 0 47 47" aria-hidden="true" className="size-[0.9em]">
        {FAINT.map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width="13"
            height="13"
            rx="3"
            fill="currentColor"
            opacity="0.18"
          />
        ))}
        <rect x="0" y="34" width="13" height="13" rx="3" fill="currentColor" />
        <rect x="17" y="17" width="13" height="13" rx="3" fill="currentColor" />
        <rect
          x="34"
          y="0"
          width="13"
          height="13"
          rx="3"
          className="fill-brand"
        />
      </svg>
      <span>
        etepe<span className="text-brand">a</span>
      </span>
    </span>
  );
}

function Ico({
  of: Icon,
  className = "size-5 text-brand",
}: {
  of: LucideIcon;
  className?: string;
}) {
  return (
    <Icon
      aria-hidden="true"
      strokeWidth={1.75}
      className={`shrink-0 ${className}`}
    />
  );
}

const LINK = /\[([^\]]+)\]\(([^)]+)\)/;

// Les [liens](url) d'un passage de texte.
function Linked({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((part) => {
    const link = part.match(LINK);
    if (!link) {
      return part;
    }
    const [, label, href] = link;
    const external = href.startsWith("http");
    return (
      <a
        key={part}
        href={href}
        className="text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand"
        {...(external ? { target: "_blank", rel: "noopener" } : {})}
      >
        {label}
      </a>
    );
  });
}

// Les passages entre ** d'un texte sont mis en avant ; les [liens](url) sont suivis.
function Rich({ text }: { text: string }) {
  return text.split("**").map((part, i) =>
    i % 2 ? (
      <strong key={part} className="font-medium text-ink">
        {part}
      </strong>
    ) : (
      <Linked key={part} text={part} />
    ),
  );
}

function Cube({ className = "bg-brand" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2.5 shrink-0 rounded-[3px] ${className}`}
    />
  );
}

// Langue affichée (globe + code) ; le menu liste chaque langue par son nom, la courante cochée.
function LangMenu({
  label,
  lang,
  page,
}: {
  label: string;
  lang: Lang;
  page: Page;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`${label} : ${LANG_NAMES[lang]}`}
        aria-expanded={open}
        aria-controls="menu-langues"
        onClick={() => setOpen((o) => !o)}
        className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium uppercase transition-colors hover:text-ink ${open ? "bg-tint text-ink" : "text-mute"}`}
      >
        <Globe aria-hidden="true" className="size-4" />
        {lang}
        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <ul
          id="menu-langues"
          className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl border border-line bg-white p-1 shadow-[0_16px_40px_-12px_rgba(4,24,43,0.25)]"
        >
          {LANGS.map((l) => (
            <li key={l}>
              <a
                href={pathIn(l, page)}
                hrefLang={l}
                lang={l}
                aria-current={l === lang ? "true" : undefined}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink transition-colors hover:bg-tint ${l === lang ? "bg-tint" : ""}`}
              >
                <span className="flex-1">{LANG_NAMES[l]}</span>
                <span className="text-[11px] font-semibold text-mute uppercase">
                  {l}
                </span>
                {l === lang ? (
                  <Check aria-hidden="true" className="size-3.5 text-brand" />
                ) : (
                  <span className="size-3.5" />
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Nav({
  t,
  lang,
  page,
  home,
}: {
  t: Copy;
  lang: Lang;
  page: Page;
  home: string;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/85 backdrop-blur">
      <nav className={`${WRAP} flex h-16 items-center gap-2`}>
        <a
          href={pagePath(lang, "home")}
          aria-label="Etepea"
          className="mr-auto"
        >
          <Logo />
        </a>
        <div className="hidden items-center md:flex">
          {t.nav.links.map(([label, href]) => (
            <a
              key={href}
              href={href.startsWith("#") ? home + href : href}
              aria-current={href === pagePath(lang, page) ? "page" : undefined}
              className="rounded-lg px-3 py-2 text-[0.95rem] text-mute transition-colors hover:text-ink aria-[current=page]:text-ink"
            >
              {label}
            </a>
          ))}
        </div>
        <span
          aria-hidden="true"
          className="mx-1 hidden h-5 w-px bg-line md:block"
        />
        <LangMenu label={t.nav.language} lang={lang} page={page} />
        <a
          href={APP_URL}
          className="hidden rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap sm:block text-mute transition-colors hover:text-ink"
        >
          {t.nav.login}
        </a>
        <a
          href={page === "home" ? "#demo" : pagePath(lang, "demo")}
          data-umami-event="cta-demo"
          data-umami-event-position="menu"
          className={`${BTN_DARK} px-4 py-2 text-sm`}
        >
          {t.nav.cta}
        </a>
      </nav>
    </header>
  );
}

function Screen({
  src,
  alt,
  focus = "0% 0%",
  className = "",
  ratio = "aspect-[16/10]",
  eager = false,
}: {
  src: string;
  alt: string;
  focus?: string;
  className?: string;
  ratio?: string;
  eager?: boolean;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl bg-white shadow-[0_30px_90px_-35px_rgba(4,24,43,0.45)] ring-1 ring-ink/5 ${className}`}
    >
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        style={{ objectPosition: focus }}
        className={`${ratio} w-full object-cover`}
      />
    </div>
  );
}

function Hero({ t }: { t: Copy }) {
  const h = t.hero;
  return (
    <section className="relative overflow-hidden">
      <div className={`${WRAP} relative z-10 pt-14 lg:pt-20`}>
        <h1 className="max-w-4xl text-[clamp(2.5rem,6vw,5rem)] leading-[1.02] font-medium tracking-[-0.035em] text-balance">
          {h.title}
        </h1>
      </div>
      <Trame
        variant="cycle"
        label={h.sceneAlt}
        labels={h.scene}
        className="-mt-4 h-72 w-full sm:h-96 lg:-mt-24 lg:h-[36rem]"
      />
      <div
        className={`${WRAP} relative z-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between`}
      >
        <p className="max-w-xl text-lg text-mute md:text-xl">
          <Rich text={h.lead} />
        </p>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <a
            href="#demo"
            data-umami-event="cta-demo"
            data-umami-event-position="accueil"
            className={BTN_DARK}
          >
            {h.primary}
          </a>
          {VIDEO_URL ? (
            <VideoButton label={h.video} close={h.close} />
          ) : (
            <a href="#plateforme" className={BTN_LIGHT}>
              {h.secondary}
            </a>
          )}
        </div>
      </div>
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6">
        <Screen
          src={h.screen}
          alt={h.screenAlt}
          className="mt-14 rounded-b-none [mask-image:linear-gradient(#000_55%,transparent)] lg:mt-20"
          ratio="aspect-[16/8]"
          eager
        />
      </div>
    </section>
  );
}

// Bouton « Voir la vidéo » : la vidéo s'ouvre par-dessus la page.
function VideoButton({ label, close }: { label: string; close: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  return (
    <>
      <button
        type="button"
        data-umami-event="video-demo"
        onClick={() => {
          dialog.current?.showModal();
          video.current?.play();
        }}
        className={`${BTN_LIGHT} gap-2`}
      >
        <Ico of={CirclePlay} className="size-5 text-brand" />
        {label}
      </button>
      <dialog
        ref={dialog}
        onClose={() => video.current?.pause()}
        className="m-auto w-[min(64rem,calc(100%-2rem))] overflow-visible bg-transparent backdrop:bg-ink/70"
      >
        <button
          type="button"
          aria-label={close}
          onClick={() => dialog.current?.close()}
          className="absolute -top-12 right-0 rounded-full bg-white p-2"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        {/* biome-ignore lint/a11y/useMediaCaption: vidéo de démonstration sans dialogue */}
        <video
          ref={video}
          src={VIDEO_URL}
          poster={VIDEO_POSTER}
          controls
          preload="none"
          className="w-full rounded-2xl"
        />
      </dialog>
    </>
  );
}

// Titre de section, avec son cube posé sur le fil.
function Title({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <h2 className={`relative ${className}`}>
      <span
        aria-hidden="true"
        className="absolute top-[0.42em] -left-[calc(1.5rem+5px)] size-2.5 rounded-[3px] bg-ink sm:-left-[calc(2rem+5px)] lg:-left-[calc(3.5rem+5px)]"
      />
      {children}
    </h2>
  );
}

function Manual({ t }: { t: Copy }) {
  const m = t.manual;
  return (
    <section className={SECTION}>
      <div className={RAIL}>
        <Title className={`${H2} max-w-3xl`}>{m.title}</Title>
        <div className="mt-12 hidden grid-cols-2 gap-x-12 text-sm text-mute md:grid">
          <p>{m.before}</p>
          <p>{m.after}</p>
        </div>
        <ul className="mt-4 border-b border-line">
          {m.rows.map(([before, after], i) => (
            <li
              key={before}
              className="grid gap-x-12 gap-y-2 border-t border-line py-6 text-lg md:grid-cols-2 md:py-7 md:text-xl"
            >
              <p className="text-mute">{before}</p>
              <p className="flex items-start gap-3 font-medium">
                <Ico of={MANUAL_ICONS[i]} className="mt-1 size-5 text-brand" />
                {after}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Platform({ t }: { t: Copy }) {
  const p = t.platform;
  const [active, setActive] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });

  // Le trait bleu glisse sous l'onglet actif et suit les changements de largeur.
  useEffect(() => {
    const list = tabs.current;
    if (!list) {
      return;
    }
    const place = () => {
      const tab = list.children[active] as HTMLElement;
      setBar({ left: tab.offsetLeft, width: tab.offsetWidth });
    };
    place();
    const watcher = new ResizeObserver(place);
    watcher.observe(list);
    return () => watcher.disconnect();
  }, [active]);

  const SLIDE =
    "transition-[opacity,translate] duration-500 motion-reduce:transition-none";
  return (
    <section id="plateforme" className={`${SECTION} overflow-hidden`}>
      <div className={RAIL}>
        <Title className={`${H2} max-w-3xl`}>{p.title}</Title>
        <div
          ref={tabs}
          role="tablist"
          className="relative mt-10 flex gap-x-9 overflow-x-auto border-b border-line"
        >
          {p.features.map((f, i) => (
            <button
              key={f.name}
              type="button"
              role="tab"
              id={`tab-${i}`}
              aria-selected={i === active}
              aria-controls={`panel-${i}`}
              onClick={() => setActive(i)}
              className={`flex items-center gap-2 pb-3 text-lg font-medium whitespace-nowrap ${i === active ? "text-ink" : "text-mute hover:text-ink"}`}
            >
              <Ico
                of={TAB_ICONS[i]}
                className={`size-5 ${i === active ? "text-brand" : ""}`}
              />
              {f.name}
            </button>
          ))}
          <span
            aria-hidden="true"
            className="absolute bottom-0 h-0.5 bg-brand transition-[left,width] duration-500 motion-reduce:transition-none"
            style={bar}
          />
        </div>
        <div className="mt-12 grid">
          {p.features.map((f, i) => {
            const on = i === active;
            return (
              <article
                key={f.name}
                role="tabpanel"
                id={`panel-${i}`}
                aria-labelledby={`tab-${i}`}
                inert={!on}
                className="col-start-1 row-start-1 grid items-center gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-14"
              >
                <div
                  className={`${SLIDE} ${on ? "delay-150" : "translate-y-3 opacity-0"}`}
                >
                  <h3 className="text-2xl font-medium tracking-tight md:text-3xl">
                    {f.title}
                  </h3>
                  <p className="mt-3 text-lg text-mute">
                    <Rich text={f.text} />
                  </p>
                  <ul className="mt-6 flex flex-col gap-3">
                    {f.points.map((point) => (
                      <li key={point} className="flex items-baseline gap-3">
                        <Cube />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
                <Screen
                  src={f.screen}
                  alt={f.title}
                  focus={f.focus}
                  className={`lg:w-[125%] ${SLIDE} ${on ? "" : "translate-x-10 opacity-0"}`}
                />
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Steering({ t }: { t: Copy }) {
  const s = t.steering;
  return (
    <section id="pilotage" className={SECTION}>
      <div className={`${RAIL} grid gap-12 lg:grid-cols-2 lg:gap-20`}>
        <div>
          <Title className={H2}>{s.title}</Title>
          <p className="mt-6 max-w-lg text-lg text-mute">
            <Rich text={s.text} />
          </p>
        </div>
        <dl>
          {s.items.map(([title, text], i) => (
            <div
              key={title}
              className="flex gap-4 border-t border-line py-6 last:border-b"
            >
              <Ico of={STEERING_ICONS[i]} className="mt-1 size-5 text-brand" />
              <div>
                <dt className="text-xl font-medium tracking-tight">{title}</dt>
                <dd className="mt-2 text-mute">
                  <Rich text={text} />
                </dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function Stakeholders({ t }: { t: Copy }) {
  const s = t.stakeholders;
  const [active, setActive] = useState(0);
  return (
    <section id="equipes" className={SECTION}>
      <div
        className={`${RAIL} grid items-end gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]`}
      >
        <div>
          <Title className={H2}>{s.title}</Title>
          <div
            role="tablist"
            aria-orientation="vertical"
            className="mt-10 flex flex-col items-start"
          >
            {s.items.map(({ who }, i) => (
              <button
                key={who}
                type="button"
                role="tab"
                id={`who-${i}`}
                aria-selected={i === active}
                aria-controls={`gains-${i}`}
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                className={`flex items-center gap-4 py-1.5 text-left text-2xl font-medium tracking-tight md:text-[2rem] ${i === active ? "text-ink" : "text-ink/30"}`}
              >
                <Ico
                  of={WHO_ICONS[i]}
                  className={`size-6 md:size-7 ${i === active ? "text-brand" : ""}`}
                />
                {who}
              </button>
            ))}
          </div>
        </div>
        <div className="grid">
          {s.items.map(({ who, gains }, i) => {
            const on = i === active;
            return (
              <div
                key={who}
                role="tabpanel"
                id={`gains-${i}`}
                aria-labelledby={`who-${i}`}
                inert={!on}
                className="col-start-1 row-start-1 self-end"
              >
                <ul className="flex flex-col gap-5 lg:pb-2">
                  {gains.map((gain, k) => (
                    <li
                      key={gain}
                      style={{ transitionDelay: on ? `${k * 80}ms` : "0ms" }}
                      className={`text-xl leading-snug text-balance transition-[opacity,translate] duration-500 motion-reduce:transition-none md:text-2xl ${on ? "" : "translate-x-8 opacity-0"}`}
                    >
                      {gain}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Onboarding({ t }: { t: Copy }) {
  const j = t.onboarding;
  return (
    <section id="mise-en-place" className={SECTION}>
      <div className={RAIL}>
        <Title className={`${H2} max-w-3xl`}>{j.title}</Title>
        <ol className="mt-14 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {j.steps.map(([name, text], i) => (
            <li key={name}>
              <div className="flex gap-1" aria-hidden="true">
                {j.steps.map(([other], k) => (
                  <Cube
                    key={other}
                    className={
                      k === i ? "bg-brand" : k < i ? "bg-ink" : "bg-line"
                    }
                  />
                ))}
              </div>
              <p className="mt-5 flex items-center gap-2 text-sm text-mute">
                <Ico of={STEP_ICONS[i]} className="size-4 text-brand" />
                {j.step} {i + 1}
              </p>
              <h3 className="mt-1 text-xl font-medium tracking-tight">
                {name}
              </h3>
              <p className="mt-3 text-[0.95rem] text-mute">
                <Rich text={text} />
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Security({ t }: { t: Copy }) {
  const s = t.security;
  return (
    <section id="securite" className={SECTION}>
      <div className={`${RAIL} grid gap-12 lg:grid-cols-[2fr_3fr] lg:gap-20`}>
        <Title className={`${H2} lg:sticky lg:top-28 lg:self-start`}>
          {s.title}
        </Title>
        <dl className="grid gap-x-10 sm:grid-cols-2">
          {s.cards.map(([title, text], i) => (
            <div key={title} className="border-t border-ink/15 py-7">
              <Ico of={SECURITY_ICONS[i]} className="size-6 text-brand" />
              <dt className="mt-4 text-xl font-medium tracking-tight">
                {title}
              </dt>
              <dd className="mt-3 text-mute">
                <Rich text={text} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const INPUT =
  "mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-ink transition-colors hover:border-mute";

function Field({
  name,
  label,
  type = "text",
  autoComplete,
  full = false,
}: {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  full?: boolean;
}) {
  return (
    <label className={`text-sm text-mute ${full ? "sm:col-span-2" : ""}`}>
      {label}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        maxLength={160}
        className={INPUT}
      />
    </label>
  );
}

function Demo({ t, lang }: { t: Copy; lang: Lang }) {
  const d = t.demo;
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(
    "idle",
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { consent: _, ...body } = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    setState("sending");
    try {
      const response = await fetch(`${API_URL}/demo-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setState(response.ok ? "sent" : "error");
      if (response.ok) {
        (window as { umami?: { track: (event: string) => void } }).umami?.track(
          "demande-demo",
        );
      }
    } catch {
      setState("error");
    }
  };

  return (
    <section id="demo" className={SECTION}>
      <div className={`${RAIL} grid gap-12 md:grid-cols-2 md:gap-20`}>
        <div>
          <Title className={H2}>{d.title}</Title>
          <p className="mt-6 max-w-md text-lg text-mute">
            <Rich text={d.text} />
          </p>
          <Trame
            variant="logo"
            label={d.sceneAlt}
            className="mt-6 hidden h-64 max-w-sm md:block"
          />
        </div>
        {state === "sent" ? (
          <p
            role="status"
            className="flex items-center gap-3 self-start rounded-3xl bg-tint p-8 text-lg"
          >
            <Cube />
            {d.sent}
          </p>
        ) : (
          <form
            onSubmit={submit}
            className="grid gap-4 self-start sm:grid-cols-2"
          >
            <Field
              name="firstName"
              label={d.fields.firstName}
              autoComplete="given-name"
            />
            <Field
              name="lastName"
              label={d.fields.lastName}
              autoComplete="family-name"
            />
            <Field
              name="email"
              label={d.fields.email}
              type="email"
              autoComplete="email"
              full
            />
            <Field
              name="establishment"
              label={d.fields.establishment}
              autoComplete="organization"
            />
            <Field
              name="role"
              label={d.fields.role}
              autoComplete="organization-title"
            />
            <label className="text-sm text-mute sm:col-span-2">
              {d.fields.message}
              <textarea
                name="message"
                rows={3}
                maxLength={2000}
                className={INPUT}
              />
            </label>
            <input
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
            />
            <label className="flex items-baseline gap-2.5 text-sm text-mute sm:col-span-2">
              <input name="consent" type="checkbox" required />
              <span>
                {d.consent}{" "}
                <a
                  href={pagePath(lang, "privacy")}
                  className="text-ink underline"
                >
                  {d.consentLink}
                </a>
              </span>
            </label>
            <button
              type="submit"
              disabled={state === "sending"}
              className={`${BTN_DARK} disabled:opacity-60 sm:col-span-2`}
            >
              {state === "sending" ? d.sending : d.submit}
            </button>
            {state === "error" && (
              <p role="alert" className="text-sm text-red-700 sm:col-span-2">
                {d.error}{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="underline">
                  {CONTACT_EMAIL}
                </a>
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}

function Legal({ t, lang, page }: { t: Copy; lang: Lang; page: LegalPage }) {
  const doc = t.legal[page];
  return (
    <article className={`${NARROW} py-16 md:py-24`}>
      <a
        href={pagePath(lang, "home")}
        className="text-sm text-mute hover:text-ink"
      >
        ← {t.legal.back}
      </a>
      <h1 className="mt-6 text-4xl font-medium tracking-tight md:text-5xl">
        {doc.title}
      </h1>
      {doc.sections.map(([title, text]) => (
        <section key={title} className="mt-10">
          <h2 className="text-xl font-medium tracking-tight">{title}</h2>
          <p className="mt-3 text-lg text-mute">
            <Rich text={text} />
          </p>
        </section>
      ))}
    </article>
  );
}

function FooterColumn({ title, links }: { title: string; links: string[][] }) {
  return (
    <div>
      <h2 className="text-sm font-medium text-mute">{title}</h2>
      <ul className="mt-4 flex flex-col gap-2.5">
        {links.map(([label, href]) => (
          <li key={href}>
            <a href={href} className="transition-colors hover:text-brand">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Lien vers une page de contenu : son nom court et son chemin.
const linkTo = (id: ContentId): [string, string] => [
  contentPage(id).label,
  pagePath("fr", id),
];

function Footer({
  t,
  lang,
  page,
  home,
}: {
  t: Copy;
  lang: Lang;
  page: Page;
  home: string;
}) {
  const f = t.footer;
  const other = lang === "fr" ? "en" : "fr";
  const company = [
    ...(lang === "fr" ? [linkTo("a-propos")] : []),
    [CONTACT_EMAIL, `mailto:${CONTACT_EMAIL}`],
    ...(LINKEDIN_URL ? [["LinkedIn", LINKEDIN_URL]] : []),
  ];
  const legal = [
    [f.notice, pagePath(lang, "notice")],
    [f.privacy, pagePath(lang, "privacy")],
    [f.cookies, pagePath(lang, "cookies")],
  ];
  return (
    <footer className="border-t border-line py-14">
      <div className={WRAP}>
        {lang === "fr" ? (
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
            <div>
              <Logo />
              <p className="mt-3 max-w-xs text-mute">{f.tagline}</p>
            </div>
            <FooterColumn
              title={f.features}
              links={[
                ...(contentPage("fonctionnalites").children ?? []).map((id) =>
                  linkTo(id as ContentId),
                ),
                [t.nav.cta, pagePath(lang, "demo")],
                [t.nav.login, APP_URL],
              ]}
            />
            <FooterColumn
              title={f.audiences}
              links={[
                ...(contentPage("pour-qui").children ?? []).map((id) =>
                  linkTo(id as ContentId),
                ),
                linkTo("securite"),
              ]}
            />
            <FooterColumn
              title={f.resources}
              links={[
                ...(contentPage("ressources").children ?? []).map((id) =>
                  linkTo(id as ContentId),
                ),
                linkTo("faq"),
              ]}
            />
            <div className="flex flex-col gap-10">
              <FooterColumn title={f.company} links={company} />
              <FooterColumn title={f.legal} links={legal} />
            </div>
          </div>
        ) : (
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <Logo />
              <p className="mt-3 max-w-xs text-mute">{f.tagline}</p>
            </div>
            <FooterColumn
              title={f.product}
              links={[
                ...t.nav.links.map(([label, href]) => [label, home + href]),
                [t.nav.cta, pagePath(lang, "demo")],
                [t.nav.login, APP_URL],
              ]}
            />
            <FooterColumn title={f.contact} links={company} />
            <FooterColumn title={f.legal} links={legal} />
          </div>
        )}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-mute">
          <p>© Etepea. {f.rights}</p>
          <a
            href={pathIn(other, page)}
            hrefLang={other}
            className="hover:text-ink"
          >
            {other === "en" ? "English" : "Français"}
          </a>
        </div>
      </div>
    </footer>
  );
}

// ─── Pages de contenu ─────────────────────────────────────────────────

const dateFr = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// Le chemin depuis l'accueil jusqu'à la page.
const trail = (id: ContentId): ContentId[] => {
  const parent = contentPage(id).parent as ContentId | undefined;
  return parent ? [...trail(parent), id] : [id];
};

function Breadcrumb({ t, id }: { t: Copy; id: ContentId }) {
  const steps = trail(id);
  return (
    <nav aria-label="Fil d'Ariane" className="text-sm text-mute">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <li>
          <a href={pagePath("fr", "home")} className="hover:text-ink">
            {t.article.home}
          </a>
        </li>
        {steps.map((step) => (
          <li key={step} className="flex items-center gap-2">
            <span aria-hidden="true">/</span>
            {step === id ? (
              <span aria-current="page" className="text-ink">
                {contentPage(step).label}
              </span>
            ) : (
              <a href={pagePath("fr", step)} className="hover:text-ink">
                {contentPage(step).label}
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Cards({ ids, action }: { ids: string[]; action: string }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {ids.map((key) => {
        const id = key as ContentId;
        const p = contentPage(id);
        return (
          <li key={id}>
            <a
              href={pagePath("fr", id)}
              className="group flex h-full flex-col rounded-2xl border border-line p-6 transition-colors hover:border-ink"
            >
              <span className="text-xl font-medium tracking-tight text-balance">
                {p.label}
              </span>
              <span className="mt-3 flex-1 text-[0.95rem] text-mute">
                {p.description}
              </span>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                {action}
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function SectionBody({ section }: { section: Section }) {
  return (
    <>
      {section.text?.map((text) => (
        <p key={text} className="mt-4 text-lg text-mute first:mt-0">
          <Rich text={text} />
        </p>
      ))}
      {section.points && (
        <ul className="mt-5 flex flex-col gap-3 first:mt-0">
          {section.points.map((point) => (
            <li key={point} className="flex items-baseline gap-3 text-lg">
              <Cube />
              <span>
                <Rich text={point} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ContentView({ t, id }: { t: Copy; id: ContentId }) {
  const p = contentPage(id);
  const a = t.article;
  const article = p.kind === "article";
  return (
    <>
      <article>
        <header className={`${WRAP} pt-12 md:pt-16`}>
          <Breadcrumb t={t} id={id} />
          <h1
            className={`mt-8 max-w-4xl font-medium tracking-[-0.03em] text-balance ${article ? "text-4xl leading-[1.1] md:text-5xl" : "text-[clamp(2.25rem,5vw,4rem)] leading-[1.05]"}`}
          >
            {p.h1}
          </h1>
          {article && p.published && (
            <p className="mt-5 text-sm text-mute">
              {a.published}{" "}
              <time dateTime={p.published}>{dateFr(p.published)}</time>
              {p.updated && p.updated !== p.published && (
                <>
                  , {a.updated}{" "}
                  <time dateTime={p.updated}>{dateFr(p.updated)}</time>
                </>
              )}
            </p>
          )}
          <p className="mt-6 max-w-3xl text-lg text-mute md:text-xl">
            <Rich text={p.lead} />
          </p>
          {!article && p.kind !== "hub" && (
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href={pagePath("fr", "demo")} className={BTN_DARK}>
                {t.nav.cta}
              </a>
            </div>
          )}
        </header>
        {p.screen && (
          <div className="mx-auto mt-14 w-full max-w-7xl px-4 sm:px-6">
            <Screen
              src={p.screen.src}
              alt={p.screen.alt}
              focus={p.screen.focus}
              className="rounded-b-none [mask-image:linear-gradient(#000_60%,transparent)]"
              ratio="aspect-[16/8]"
              eager
            />
          </div>
        )}
        {p.children && (
          <div className={`${WRAP} py-14 md:py-20`}>
            <Cards ids={p.children} action={a.discover} />
          </div>
        )}
        {p.sections &&
          (article ? (
            <div className={`${NARROW} pt-6 pb-8 md:pt-10`}>
              {p.sections.map((section) => (
                <section key={section.title} className="mt-12">
                  <h2 className="text-2xl font-medium tracking-tight md:text-3xl">
                    {section.title}
                  </h2>
                  <div className="mt-5">
                    <SectionBody section={section} />
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className={`${WRAP} py-10 md:py-16`}>
              {p.sections.map((section) => (
                <section
                  key={section.title}
                  className="grid gap-6 border-t border-line py-10 lg:grid-cols-[2fr_3fr] lg:gap-20"
                >
                  <h2 className="text-2xl leading-tight font-medium tracking-tight text-balance md:text-3xl">
                    {section.title}
                  </h2>
                  <div>
                    <SectionBody section={section} />
                  </div>
                </section>
              ))}
            </div>
          ))}
        {p.faq && (
          <div className={`${NARROW} py-10 md:py-14`}>
            {p.faq.map(([question, answer]) => (
              <details
                key={question}
                className="group border-t border-line py-6 last:border-b"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-xl font-medium tracking-tight [&::-webkit-details-marker]:hidden">
                  {question}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-5 shrink-0 text-mute transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="mt-4 text-lg text-mute">
                  <Rich text={answer} />
                </p>
              </details>
            ))}
          </div>
        )}
        {p.sources && (
          <aside className={`${NARROW} pb-10`}>
            <h2 className="text-sm font-medium text-mute">{a.sources}</h2>
            <ul className="mt-3 flex flex-col gap-2 text-[0.95rem]">
              {p.sources.map(([label, href]) => (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener"
                    className="text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </article>
      {p.related && (
        <section className={`${WRAP} py-14 md:py-20`}>
          <h2 className={H2}>{a.related}</h2>
          <div className="mt-10">
            <Cards ids={p.related} action={a.read} />
          </div>
        </section>
      )}
      <section className={`${WRAP} pb-20 md:pb-28`}>
        <div className="flex flex-col items-start gap-6 rounded-3xl bg-tint p-8 md:flex-row md:items-center md:justify-between md:p-12">
          <div>
            <h2 className="text-2xl font-medium tracking-tight md:text-3xl">
              {a.ctaTitle}
            </h2>
            <p className="mt-2 text-lg text-mute">{a.ctaText}</p>
          </div>
          <a href={pagePath("fr", "demo")} className={`${BTN_DARK} shrink-0`}>
            {t.nav.cta}
          </a>
        </div>
      </section>
    </>
  );
}

const NOTICE_KEY = "etepea-cookie-notice";

function CookieNotice({ t, lang }: { t: Copy; lang: Lang }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(!localStorage.getItem(NOTICE_KEY)), []);
  if (!open) {
    return null;
  }
  const close = () => {
    localStorage.setItem(NOTICE_KEY, "1");
    setOpen(false);
  };
  return (
    <aside className="fixed inset-x-4 bottom-4 z-50 rounded-2xl border border-line bg-white p-5 text-sm shadow-xl sm:right-auto sm:w-80">
      <p>{t.cookieNotice.text}</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={close}
          className={`${BTN_DARK} px-3.5 py-1.5`}
        >
          {t.cookieNotice.ok}
        </button>
        <a
          href={pagePath(lang, "cookies")}
          className={`${BTN_LIGHT} px-3.5 py-1.5`}
        >
          {t.cookieNotice.more}
        </a>
      </div>
    </aside>
  );
}
