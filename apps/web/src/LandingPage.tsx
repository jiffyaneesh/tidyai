import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, Check, KeyRound, Lock, RotateCw, Search, ShieldCheck, Sparkles } from "lucide-react";

type Mode = "web" | "notes" | "practice";
type SubjectId = "mechanics" | "chem" | "systems";

interface SubjectDemo {
  id: SubjectId;
  label: string;
  pageTitle: string;
  webPrompt: string;
  webAnswer: string;
  webFormula: string;
  webDelta: string;
  notesPrompt: string;
  notesAnswer: string;
  notesCitedIndex: number;
  blocks: { text: string; mono?: string }[];
  practicePrompt: string;
  cardFront: string;
  cardBack: string;
}

const SUBJECTS: SubjectDemo[] = [
  {
    id: "mechanics",
    label: "Mechanics",
    pageTitle: "Torque & Lever Arms",
    webPrompt: "Why does a longer wrench loosen a rusted bolt more easily?",
    webAnswer:
      "Torque scales linearly with perpendicular lever arm distance. Doubling the handle length doubles the rotational moment from the exact same grip force.",
    webFormula: "τ = r × F = rF sin(θ)",
    webDelta: "Updated Torque & Lever Arms · +3 blocks",
    notesPrompt: "When is torque maximized for a given force?",
    notesAnswer:
      "From your Mechanics page: torque peaks when force acts at 90° to the lever arm (sin 90° = 1), eliminating the wasted radial component.",
    notesCitedIndex: 2,
    blocks: [
      { text: "Rotational analog of linear force, measured in N·m.", mono: "τ = r × F" },
      { text: "Increasing lever arm r multiplies turning moment at constant hand force." },
      { text: "Maximized when F acts perpendicular to r (θ = 90°, sin θ = 1)." },
    ],
    practicePrompt: "Quick check from Torque & Lever Arms — no notes will be modified.",
    cardFront: "You push a 0.4 m wrench at 30° instead of 90°. How does torque change?",
    cardBack: "It drops by half — sin(30°) = 0.5, so only half the force creates rotation.",
  },
  {
    id: "chem",
    label: "Organic Chem",
    pageTitle: "SN2 Mechanisms",
    webPrompt: "Why do tertiary substrates resist SN2 substitution?",
    webAnswer:
      "SN2 requires backside attack in a single concerted step. Three bulky alkyl groups crowd the α-carbon and sterically block the nucleophile's approach.",
    webFormula: "Rate = k [Substrate][Nucleophile]",
    webDelta: "Updated SN2 Mechanisms · +3 blocks",
    notesPrompt: "What stereochemical outcome did I note for SN2?",
    notesAnswer:
      "Your SN2 page records Walden inversion: backside attack flips the chiral center's configuration in one concerted transition state.",
    notesCitedIndex: 1,
    blocks: [
      { text: "Bimolecular concerted substitution with a pentacoordinate transition state.", mono: "2nd order" },
      { text: "Backside attack causes complete Walden inversion at the stereocenter." },
      { text: "Reactivity order: methyl > 1° > 2° >> 3° (steric hindrance blocks 3°)." },
    ],
    practicePrompt: "Active recall from SN2 Mechanisms — rated with FSRS.",
    cardFront: "Which solvent class accelerates SN2: polar protic or polar aprotic, and why?",
    cardBack: "Polar aprotic (e.g., DMSO, acetone) — it leaves the nucleophile unsolvated and reactive.",
  },
  {
    id: "systems",
    label: "Distributed Systems",
    pageTitle: "Raft Consensus",
    webPrompt: "How does Raft guarantee only one leader per term?",
    webAnswer:
      "Each server votes for at most one candidate per term, and winning requires a strict majority quorum. By pigeonhole intersection, two quorums cannot both win.",
    webFormula: "|Q₁ ∩ Q₂| ≥ 1  for  |Q| > N/2",
    webDelta: "Updated Raft Consensus · +3 blocks",
    notesPrompt: "What stops a stale node from winning an election?",
    notesAnswer:
      "Your Raft page notes the log up-to-date check: voters reject candidates whose last log term or index trails their own.",
    notesCitedIndex: 2,
    blocks: [
      { text: "Election safety: at most one leader can be elected in a given term.", mono: "Quorum > N/2" },
      { text: "Each follower persists votedFor per term so it never splits its vote." },
      { text: "Log completeness check rejects candidates with a less up-to-date log." },
    ],
    practicePrompt: "Recall drill from Raft Consensus — spaced repetition card.",
    cardFront: "Why must a Raft leader commit an entry from its current term before old-term entries?",
    cardBack: "Counting replicas alone can't prove safety for older-term entries; a current-term commit seals all prior entries via Log Matching.",
  },
];

const FSRS_RATINGS = [
  { label: "Again", hint: "10m" },
  { label: "Hard", hint: "1d" },
  { label: "Good", hint: "4d" },
  { label: "Easy", hint: "9d" },
];

function useInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return { ref, visible };
}

function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const { ref, visible } = useInView<HTMLDivElement>();
  return (
    <div ref={ref} data-visible={visible} className={`landing-reveal ${className}`}>
      {children}
    </div>
  );
}

function ArtPlate({
  src,
  fallback,
  alt,
  priority = false,
  className = "",
}: {
  src: string;
  fallback: string;
  alt: string;
  priority?: boolean;
  className?: string;
}) {
  const [currentSrc, setCurrentSrc] = useState(src);
  return (
    <img
      src={currentSrc}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={() => {
        if (currentSrc !== fallback) setCurrentSrc(fallback);
      }}
      className={className}
    />
  );
}

function InteractiveStage() {
  const [mode, setMode] = useState<Mode>("web");
  const [subjectId, setSubjectId] = useState<SubjectId>("mechanics");
  const [flipped, setFlipped] = useState(false);
  const [rated, setRated] = useState<string | null>(null);

  const subject = SUBJECTS.find((s) => s.id === subjectId) ?? SUBJECTS[0];
  const sceneKey = `${mode}-${subject.id}`;

  const selectMode = (next: Mode) => {
    setMode(next);
    setFlipped(false);
    setRated(null);
  };

  const selectSubject = (next: SubjectId) => {
    setSubjectId(next);
    setFlipped(false);
    setRated(null);
  };

  return (
    <div id="stage" className="relative mt-12 min-[900px]:mt-16">
      {/* Layered art backdrop (Granola-inspired frame; swaps automatically when hero-desk.webp is added) */}
      <div className="relative overflow-hidden rounded-[28px] border border-border/80 bg-secondary/40 p-3 shadow-[var(--shadow-lg)] min-[640px]:p-6 min-[960px]:p-8">
        <ArtPlate
          src="/art/hero-desk.webp"
          fallback="/art/haze.webp"
          alt=""
          priority
          className="pointer-events-none absolute inset-0 size-full select-none object-cover opacity-85 dark:opacity-35"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/10 via-transparent to-background/30 dark:from-background/50 dark:to-background/70"
        />

        {/* Subject switcher floating over backdrop */}
        <div className="relative z-10 mb-3 flex flex-wrap items-center justify-between gap-2 min-[640px]:mb-4">
          <div className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-card/90 p-1 backdrop-blur-md">
            {SUBJECTS.map((s) => {
              const active = s.id === subject.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectSubject(s.id)}
                  className={`rounded-full px-3 py-1 text-[0.75rem] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
          <span className="hidden rounded-full border border-border/70 bg-card/85 px-3 py-1 font-mono text-[0.6875rem] text-muted-foreground backdrop-blur-md min-[640px]:inline-block">
            Try switching modes below
          </span>
        </div>

        {/* Crisp product window */}
        <div className="relative z-10 overflow-hidden rounded-[20px] border border-border bg-card shadow-[var(--shadow-lg)]">
          {/* Window top bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/45 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="size-2.5 rounded-full bg-border" />
                <span className="size-2.5 rounded-full bg-border" />
                <span className="size-2.5 rounded-full bg-border" />
              </div>
              <span className="ml-1 font-mono text-[0.6875rem] text-muted-foreground">
                {subject.label} / {subject.pageTitle}
              </span>
            </div>

            {/* Real tidyai 3-mode segmented control */}
            <div
              role="tablist"
              aria-label="Study mode preview"
              className="inline-flex items-center gap-0.5 rounded-full border border-border bg-card p-0.5 text-[0.75rem] font-medium"
            >
              {(["notes", "web", "practice"] as const).map((m) => {
                const active = mode === m;
                const label = m === "web" ? "Web" : m === "notes" ? "Notes" : "Practice";
                return (
                  <button
                    key={m}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => selectMode(m)}
                    className={`rounded-full px-3 py-1 transition-colors duration-150 ${
                      active
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <span className="hidden font-mono text-[0.6875rem] text-muted-foreground min-[860px]:inline">
              BYOK · Browser Vault
            </span>
          </div>

          {/* Split workspace body */}
          <div
            key={sceneKey}
            className="grid min-h-[340px] min-[800px]:grid-cols-[1.02fr_0.98fr]"
          >
            {/* Left: Chat session */}
            <div className="flex flex-col justify-between border-b border-border p-5 min-[640px]:p-6 min-[800px]:border-b-0 min-[800px]:border-r">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[0.6875rem] text-muted-foreground">
                    Session · {mode === "web" ? "Web + Note Ops" : mode === "notes" ? "Notes Q&A" : "Practice Quiz"}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[0.6875rem] text-muted-foreground">
                    <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                    Live
                  </span>
                </div>

                {mode !== "practice" ? (
                  <>
                    <div
                      className="landing-typeset ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-[var(--chat-user)] px-4 py-2.5 text-[0.875rem] leading-snug text-foreground"
                      style={{ "--stagger": 0 } as CSSProperties}
                    >
                      {mode === "web" ? subject.webPrompt : subject.notesPrompt}
                    </div>

                    <div
                      className="landing-typeset space-y-3 text-[0.875rem] leading-relaxed text-foreground/90"
                      style={{ "--stagger": 1 } as CSSProperties}
                    >
                      {mode === "notes" && (
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-2.5 py-0.5 font-mono text-[0.6875rem] text-muted-foreground">
                          <Search className="size-3 text-accent" aria-hidden />
                          search_notes → 1 match in {subject.pageTitle}
                        </div>
                      )}
                      <p>{mode === "web" ? subject.webAnswer : subject.notesAnswer}</p>
                      {mode === "web" && (
                        <p className="inline-block rounded-lg border border-border bg-secondary/50 px-3 py-1.5 font-mono text-[0.8125rem] text-foreground">
                          {subject.webFormula}
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  <div
                    className="landing-typeset space-y-3"
                    style={{ "--stagger": 0 } as CSSProperties}
                  >
                    <p className="text-[0.875rem] leading-relaxed text-muted-foreground">
                      {subject.practicePrompt}
                    </p>
                    <div className="rounded-xl border border-border bg-secondary/40 p-4 text-[0.875rem] leading-relaxed text-foreground">
                      <span className="font-mono text-[0.6875rem] text-accent">Quiz prompt</span>
                      <p className="mt-1.5 font-medium">{subject.cardFront}</p>
                    </div>
                    <p className="text-[0.75rem] text-muted-foreground">
                      Flip the card on the right to check recall and schedule the next FSRS review.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-border/70 pt-3">
                {mode === "web" ? (
                  <span
                    className="landing-typeset inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[0.75rem] font-medium text-accent"
                    style={{ "--stagger": 3 } as CSSProperties}
                  >
                    <Sparkles className="size-3.5" aria-hidden />
                    {subject.webDelta}
                  </span>
                ) : mode === "notes" ? (
                  <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-muted-foreground">
                    <Lock className="size-3.5 text-accent" aria-hidden />
                    Read-only mode · Notes untouched
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-muted-foreground">
                    <RotateCw className="size-3.5 text-accent" aria-hidden />
                    FSRS scheduler · No note writes
                  </span>
                )}
              </div>
            </div>

            {/* Right: Notes block tree OR interactive FSRS flashcard */}
            <div className="bg-[var(--note-paper)] p-5 min-[640px]:p-6">
              {mode === "practice" ? (
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[0.6875rem] text-muted-foreground">
                      Flashcard · {subject.pageTitle}
                    </span>
                    <span className="font-mono text-[0.6875rem] text-accent">
                      {rated ? `Scheduled · ${rated}` : "Due now"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFlipped((f) => !f)}
                    className="landing-typeset group my-5 flex min-h-[168px] w-full flex-col justify-between rounded-2xl border border-border bg-card p-5 text-left transition-colors duration-150 hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="font-mono text-[0.6875rem] text-muted-foreground">
                      {flipped ? "Answer" : "Front — click to flip"}
                    </span>
                    <p
                      className={`mt-2 text-[0.9375rem] leading-relaxed ${
                        flipped ? "text-foreground" : "font-serif text-[1.25rem] leading-snug text-foreground"
                      }`}
                    >
                      {flipped ? subject.cardBack : subject.cardFront}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[0.75rem] font-medium text-accent">
                      <RotateCw className="size-3.5 transition-transform duration-200 group-hover:rotate-45" aria-hidden />
                      {flipped ? "Show question" : "Reveal answer"}
                    </span>
                  </button>

                  <div className="grid grid-cols-4 gap-1.5">
                    {FSRS_RATINGS.map((r) => {
                      const active = rated === r.hint;
                      return (
                        <button
                          key={r.label}
                          type="button"
                          onClick={() => {
                            setFlipped(true);
                            setRated(r.hint);
                          }}
                          className={`rounded-xl border px-2 py-2 text-center transition-colors duration-150 ${
                            active
                              ? "border-accent bg-accent-soft text-accent"
                              : "border-border bg-card text-foreground hover:border-accent/50"
                          }`}
                        >
                          <span className="block text-[0.75rem] font-medium">{r.label}</span>
                          <span className="block font-mono text-[0.625rem] text-muted-foreground">
                            {r.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[0.6875rem] text-muted-foreground">
                      Notebook · Typed blocks
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[0.6875rem] text-accent">
                      <Check className="size-3" aria-hidden />
                      {mode === "web" ? "Synced" : "Cited"}
                    </span>
                  </div>

                  <h3 className="landing-typeset mt-3 font-serif text-[1.625rem] font-normal leading-tight tracking-[-0.025em] text-foreground">
                    {subject.pageTitle}
                  </h3>

                  <ul className="mt-4 space-y-2.5">
                    {subject.blocks.map((block, idx) => {
                      const highlighted = mode === "notes" && idx === subject.notesCitedIndex;
                      return (
                        <li
                          key={block.text}
                          style={{ "--stagger": idx + 1 } as CSSProperties}
                          className={`landing-typeset flex gap-2.5 rounded-xl px-3 py-2 text-[0.875rem] leading-snug transition-colors ${
                            highlighted
                              ? "border-l-2 border-accent bg-accent-soft/70 text-foreground"
                              : "text-foreground/90"
                          }`}
                        >
                          <span
                            aria-hidden
                            className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-accent"
                          />
                          <span>
                            {block.text}
                            {block.mono && (
                              <span className="ml-1.5 inline-block rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.75rem] text-foreground">
                                {block.mono}
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const CHAPTERS = [
  {
    num: "01",
    label: "Web → Notes",
    title: "Every answer typesets itself.",
    body: "Stop copy-pasting chat paragraphs into a blank doc. In Web mode, tidyai streams the explanation on the left, then validates and merges structured blocks—headings, bullets, callouts, KaTeX equations—directly into your subject's notebook.",
    detail: "BlockNote editor · Debounced autosave · Instant undo",
    art: "/art/chapter-capture.webp",
    fallback: "/art/orb.webp",
    artAlt: "Minimalist studio paper cards and translucent lilac ribbon representing structured note capture",
  },
  {
    num: "02",
    label: "Notes Q&A",
    title: "Ask your own notebook, not the noise.",
    body: "Switch to Notes mode when you want answers strictly from what you already studied. Postgres full-text search pulls exact blocks from your project—no silent note edits, no hallucinated tangents.",
    detail: "Postgres tsvector retrieval · Strict project scoping · Read-only",
    art: "/art/chapter-retrieve.webp",
    fallback: "/art/haze.webp",
    artAlt: "Glass prism refracting lilac light over stacked archival sheets representing targeted search",
  },
  {
    num: "03",
    label: "Practice & FSRS",
    title: "Turn today's page into next month's recall.",
    body: "Flip to Practice mode to quiz yourself from your notes without touching the page. Flashcards deduplicate by topic and run server-side FSRS scheduling so hard concepts resurface right before you forget them.",
    detail: "Server-side FSRS · Exact topic deduplication · Zero bloat",
    art: "/art/chapter-retain.webp",
    fallback: "/art/orb.webp",
    artAlt: "Fanned matte cotton flashcards with a pale lilac center card representing spaced repetition",
  },
];

export function LandingPage() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setScrolled(el.scrollTop > 24);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto scroll-smooth bg-background text-foreground">
      {/* Floating pill navigation (lifts smoothly on scroll) */}
      <div className="sticky top-0 z-30 px-4 pt-3 min-[640px]:px-6">
        <header
          className={`mx-auto flex max-w-5xl items-center justify-between rounded-full px-4 py-2.5 transition-all duration-200 min-[640px]:px-5 ${
            scrolled
              ? "border border-border/90 bg-card/85 shadow-[var(--shadow-sm)] backdrop-blur-md"
              : "border border-transparent bg-transparent"
          }`}
        >
          <Link to="/" className="flex items-center gap-2 text-[0.9375rem] font-bold tracking-[-0.03em]">
            <span className="wordmark-dot" aria-hidden />
            <span>tidyai</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-6 text-[0.875rem] text-muted-foreground min-[720px]:flex">
            <a href="#stage" className="transition-colors hover:text-foreground">Workspace</a>
            <a href="#workflow" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#vault" className="transition-colors hover:text-foreground">BYOK Vault</a>
          </nav>

          <div className="flex items-center gap-1.5">
            <Link
              to="/login"
              className="rounded-full px-3.5 py-1.5 text-[0.875rem] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Start free
            </Link>
          </div>
        </header>
      </div>

      <main className="mx-auto max-w-5xl px-6">
        {/* Band 1: Editorial Hero + Interactive Product Stage */}
        <section className="pb-24 pt-12 min-[900px]:pb-32 min-[900px]:pt-20">
          <div className="max-w-[68ch]">
            <h1 className="font-serif text-[clamp(3rem,6.5vw,5.25rem)] font-normal leading-[0.96] tracking-[-0.035em] text-foreground">
              Chat fades. <br className="hidden min-[520px]:inline" />
              Your notes <em className="italic text-accent">stay.</em>
            </h1>
            <p className="mt-6 max-w-[48ch] text-[1.0625rem] leading-[1.6] text-muted-foreground min-[720px]:text-[1.125rem]">
              A calm study workspace where every conversation builds a structured, editable notebook beside you—then turns it into spaced-repetition practice on your own model key.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-[0.9375rem] font-medium text-accent-foreground transition-opacity hover:opacity-92"
              >
                Start studying
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center rounded-full border border-border bg-card px-6 py-3 text-[0.9375rem] font-medium text-foreground transition-colors hover:bg-secondary/60"
              >
                Sign in
              </Link>
            </div>
          </div>

          <InteractiveStage />
        </section>

        {/* Band 2: 3-Chapter Editorial Workflow Spine (No generic card grid) */}
        <section id="workflow" aria-labelledby="workflow-heading" className="landing-band border-t border-border py-24 min-[900px]:py-32">
          <Reveal>
            <div className="max-w-[56ch]">
              <p className="font-mono text-[0.75rem] text-accent">How a study session flows</p>
              <h2
                id="workflow-heading"
                className="mt-3 font-serif text-[clamp(2.125rem,4.2vw,3.375rem)] font-normal leading-[1.02] tracking-[-0.03em]"
              >
                One workspace. Three disciplined gears.
              </h2>
            </div>
          </Reveal>

          <div className="mt-16 space-y-24 min-[900px]:mt-24 min-[900px]:space-y-32">
            {CHAPTERS.map((ch, idx) => {
              const reversed = idx % 2 === 1;
              return (
                <Reveal key={ch.num}>
                  <article className="grid items-center gap-10 min-[860px]:grid-cols-12 min-[860px]:gap-12">
                    <div
                      className={`min-[860px]:col-span-5 ${reversed ? "min-[860px]:order-2" : ""}`}
                    >
                      <div className="flex items-baseline gap-3">
                        <span className="font-serif text-[2.25rem] font-normal leading-none tracking-[-0.03em] text-accent">
                          {ch.num}
                        </span>
                        <span className="font-mono text-[0.75rem] text-muted-foreground">
                          {ch.label}
                        </span>
                      </div>
                      <h3 className="mt-4 font-serif text-[clamp(1.75rem,2.8vw,2.375rem)] font-normal leading-[1.08] tracking-[-0.025em] text-foreground">
                        {ch.title}
                      </h3>
                      <p className="mt-4 text-[0.9375rem] leading-[1.68] text-muted-foreground">
                        {ch.body}
                      </p>
                      <p className="mt-6 border-t border-border pt-4 font-mono text-[0.75rem] text-muted-foreground">
                        {ch.detail}
                      </p>
                    </div>

                    <div
                      className={`min-[860px]:col-span-7 ${reversed ? "min-[860px]:order-1" : ""}`}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden rounded-[24px] border border-border bg-secondary/40">
                        <ArtPlate
                          src={ch.art}
                          fallback={ch.fallback}
                          alt={ch.artAlt}
                          className="size-full object-cover transition-transform duration-500 hover:scale-[1.02]"
                        />
                      </div>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* Band 3: BYOK Architecture & Privacy Ledger */}
        <section id="vault" aria-labelledby="vault-heading" className="landing-band border-t border-border py-24 min-[900px]:py-32">
          <Reveal>
            <div className="grid gap-12 min-[860px]:grid-cols-12">
              <div className="min-[860px]:col-span-5">
                <p className="font-mono text-[0.75rem] text-accent">Bring your own key</p>
                <h2
                  id="vault-heading"
                  className="mt-3 font-serif text-[clamp(2rem,3.6vw,3rem)] font-normal leading-[1.04] tracking-[-0.03em]"
                >
                  Zero token markup. Zero stored secrets.
                </h2>
                <p className="mt-4 text-[0.9375rem] leading-[1.68] text-muted-foreground">
                  Connect OpenAI, Gemini, Groq, or any OpenAI-compatible endpoint. Your API key stays encrypted in a non-extractable WebCrypto vault inside your browser—never persisted in Postgres, never logged.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {["OpenAI", "Gemini", "Groq", "OpenRouter", "Custom HTTPS"].map((p) => (
                    <span
                      key={p}
                      className="rounded-full border border-border bg-card px-3 py-1 font-mono text-[0.75rem] text-muted-foreground"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              </div>

              <div className="min-[860px]:col-span-7">
                {/* Architectural key-flow strip */}
                <div className="rounded-[24px] border border-border bg-card p-6 min-[640px]:p-8">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[0.75rem]">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-3 py-1.5 text-accent">
                      <KeyRound className="size-3.5" aria-hidden />
                      Browser WebCrypto Vault
                    </span>
                    <span aria-hidden className="text-muted-foreground">→</span>
                    <span className="rounded-lg border border-border bg-secondary/50 px-3 py-1.5 text-foreground">
                      X-Provider-Key header
                    </span>
                    <span aria-hidden className="text-muted-foreground">→</span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-foreground">
                      <ShieldCheck className="size-3.5 text-accent" aria-hidden />
                      Your Provider
                    </span>
                  </div>

                  <dl className="mt-8 divide-y divide-border">
                    <div className="grid gap-1 py-4 min-[560px]:grid-cols-[120px_1fr] min-[560px]:gap-4">
                      <dt className="font-mono text-[0.75rem] text-muted-foreground">Key storage</dt>
                      <dd className="text-[0.875rem] leading-relaxed text-foreground">
                        Non-extractable CryptoKey in IndexedDB; AES-GCM ciphertext in localStorage. Never sent in JSON bodies or saved on disk server-side.
                      </dd>
                    </div>
                    <div className="grid gap-1 py-4 min-[560px]:grid-cols-[120px_1fr] min-[560px]:gap-4">
                      <dt className="font-mono text-[0.75rem] text-muted-foreground">Note format</dt>
                      <dd className="text-[0.875rem] leading-relaxed text-foreground">
                        Typed block trees in Postgres—headings, lists, code, callouts, and KaTeX math—editable anytime in BlockNote.
                      </dd>
                    </div>
                    <div className="grid gap-1 py-4 min-[560px]:grid-cols-[120px_1fr] min-[560px]:gap-4">
                      <dt className="font-mono text-[0.75rem] text-muted-foreground">Cost</dt>
                      <dd className="text-[0.875rem] leading-relaxed text-foreground">
                        Free workspace with no subscription tiers. You pay only your chosen model provider directly at raw API rates.
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Band 4: Editorial Closing Band */}
        <section className="landing-band border-t border-border py-24 text-center min-[900px]:py-32">
          <Reveal>
            <h2 className="mx-auto max-w-[16ch] font-serif text-[clamp(2.5rem,5.5vw,4.5rem)] font-normal leading-[0.98] tracking-[-0.035em] text-foreground">
              Open a subject. Leave with a <em className="italic text-accent">notebook.</em>
            </h2>
            <p className="mx-auto mt-5 max-w-[42ch] text-[1rem] leading-relaxed text-muted-foreground">
              Create an account in seconds, plug in your provider key, and start your first session.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-7 py-3 text-[0.9375rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
              >
                Create free account
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center rounded-full border border-border bg-card px-7 py-3 text-[0.9375rem] font-medium text-foreground transition-colors hover:bg-secondary/60"
              >
                Sign in
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-[0.8125rem] text-muted-foreground">
          <span className="flex items-center gap-2 font-semibold text-foreground">
            <span className="wordmark-dot" aria-hidden />
            tidyai
          </span>
          <div className="flex items-center gap-6">
            <a href="#stage" className="transition-colors hover:text-foreground">Workspace</a>
            <a href="#workflow" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#vault" className="transition-colors hover:text-foreground">Privacy</a>
            <Link to="/login" className="transition-colors hover:text-foreground">Sign in</Link>
            <Link to="/signup" className="transition-colors hover:text-foreground">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
