import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowDown, ArrowUp, ArrowUpRight, Check, Lock, RotateCw, Search, Sparkles } from "lucide-react";

type Mode = "web" | "notes" | "practice";
type SubjectId = "mechanics" | "chem" | "systems";

interface SubjectDemo {
  id: SubjectId;
  code: string;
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
    code: "01",
    label: "Mechanics",
    pageTitle: "Torque & Lever Arms",
    webPrompt: "Why does a longer wrench loosen a rusted bolt more easily?",
    webAnswer:
      "Torque scales linearly with perpendicular lever arm distance. Doubling the handle length doubles the rotational moment from the exact same grip force.",
    webFormula: "τ = r × F = rF sin(θ)",
    webDelta: "MERGED → Torque & Lever Arms (+3 blocks)",
    notesPrompt: "When is torque maximized for a given force?",
    notesAnswer:
      "From your Mechanics page: torque peaks when force acts at 90° to the lever arm (sin 90° = 1), eliminating the wasted radial component.",
    notesCitedIndex: 2,
    blocks: [
      { text: "Rotational analog of linear force, measured in N·m.", mono: "τ = r × F" },
      { text: "Increasing lever arm r multiplies turning moment at constant hand force." },
      { text: "Maximized when F acts perpendicular to r (θ = 90°, sin θ = 1)." },
    ],
    practicePrompt: "Active recall drill from Torque & Lever Arms — read-only, zero note writes.",
    cardFront: "You push a 0.4 m wrench at 30° instead of 90°. How does torque change?",
    cardBack: "It drops by half — sin(30°) = 0.5, so only half the force creates rotation.",
  },
  {
    id: "chem",
    code: "02",
    label: "Organic Chem",
    pageTitle: "SN2 Mechanisms",
    webPrompt: "Why do tertiary substrates resist SN2 substitution?",
    webAnswer:
      "SN2 requires backside attack in a single concerted step. Three bulky alkyl groups crowd the α-carbon and sterically block the nucleophile's approach.",
    webFormula: "Rate = k [Substrate][Nucleophile]",
    webDelta: "MERGED → SN2 Mechanisms (+3 blocks)",
    notesPrompt: "What stereochemical outcome did I note for SN2?",
    notesAnswer:
      "Your SN2 page records Walden inversion: backside attack flips the chiral center's configuration in one concerted transition state.",
    notesCitedIndex: 1,
    blocks: [
      { text: "Bimolecular concerted substitution with a pentacoordinate transition state.", mono: "2nd order" },
      { text: "Backside attack causes complete Walden inversion at the stereocenter." },
      { text: "Reactivity order: methyl > 1° > 2° >> 3° (steric hindrance blocks 3°)." },
    ],
    practicePrompt: "Active recall drill from SN2 Mechanisms — scheduled via FSRS.",
    cardFront: "Which solvent class accelerates SN2: polar protic or polar aprotic, and why?",
    cardBack: "Polar aprotic (e.g., DMSO, acetone) — it leaves the nucleophile unsolvated and reactive.",
  },
  {
    id: "systems",
    code: "03",
    label: "Distributed Systems",
    pageTitle: "Raft Consensus",
    webPrompt: "How does Raft guarantee only one leader per term?",
    webAnswer:
      "Each server votes for at most one candidate per term, and winning requires a strict majority quorum. By pigeonhole intersection, two quorums cannot both win.",
    webFormula: "|Q₁ ∩ Q₂| ≥ 1  for  |Q| > N/2",
    webDelta: "MERGED → Raft Consensus (+3 blocks)",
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

const CHAPTERS = [
  { id: "hero", code: "01_", label: "HOME" },
  { id: "stage", code: "02_", label: "STAGE" },
  { id: "flow", code: "03_", label: "FLOW" },
  { id: "vault", code: "04_", label: "VAULT" },
  { id: "start", code: "05_", label: "START" },
] as const;

type ChapterId = (typeof CHAPTERS)[number]["id"];

const MODE_TELEMETRY: Record<Mode, { badge: string; lines: { k: string; v: string }[] }> = {
  web: {
    badge: "WEB_SEARCH + NOTE_OPS",
    lines: [
      { k: "RETRIEVAL", v: "Provider-native or server web search" },
      { k: "NOTE_WRITES", v: "Validated typed blocks (~70%+ substance)" },
      { k: "UNDO", v: "Instant snapshot revert per turn" },
    ],
  },
  notes: {
    badge: "NOTES_QA // READ_ONLY",
    lines: [
      { k: "RETRIEVAL", v: "Postgres tsvector scoped to project" },
      { k: "NOTE_WRITES", v: "Disabled — strict read-only Q&A" },
      { k: "GROUNDING", v: "Cites exact matching notebook blocks" },
    ],
  },
  practice: {
    badge: "PRACTICE // FSRS_V5",
    lines: [
      { k: "RETRIEVAL", v: "Quizzes directly from your saved pages" },
      { k: "SCHEDULER", v: "Server-side FSRS spaced repetition" },
      { k: "DEDUPE", v: "Capped at 3 cards/turn by topic_key" },
    ],
  },
};

const FLOW_STEPS = [
  {
    code: "01 / 03",
    verb: "Capture",
    short: "Stream answers, typeset blocks",
    title: "Every answer typesets itself.",
    body: "Web mode streams the explanation on the left, then validates and merges structured blocks—headings, lists, code, KaTeX math—straight into your BlockNote notebook.",
    spec: "BLOCKNOTE · AUTOSAVE · INSTANT UNDO",
    art: "/art/chapter-capture.webp",
    alt: "Stacked cotton index cards, open notebook, and lilac translucent ribbon",
    cardPos: "bottom-6 left-6 right-6 min-[960px]:right-auto min-[960px]:max-w-[390px]",
  },
  {
    code: "02 / 03",
    verb: "Retrieve",
    short: "Query your own Postgres index",
    title: "Search only what you wrote.",
    body: "Notes mode queries your project's Postgres tsvector index with strict read-only guarantees. Pure grounded Q&A across every page you have built—zero silent overwrites.",
    spec: "POSTGRES TSVECTOR · PROJECT-SCOPED · READ-ONLY",
    art: "/art/chapter-retrieve.webp",
    alt: "Clear optical glass cylinder refracting lilac light onto stacked archival paper",
    cardPos: "top-6 left-6 right-6 min-[960px]:right-auto min-[960px]:max-w-[390px]",
  },
  {
    code: "03 / 03",
    verb: "Retain",
    short: "Schedule recall with FSRS",
    title: "Spaced repetition without card bloat.",
    body: "Practice mode drills you from your notebook without touching a single block. Flashcards deduplicate automatically by topic and run server-side FSRS scheduling.",
    spec: "SERVER FSRS · TOPIC DEDUPE · ZERO BLOAT",
    art: "/art/chapter-retain.webp",
    alt: "Fanned cotton flashcards with a pale lilac card in the center",
    cardPos: "bottom-6 left-6 right-6 min-[960px]:left-auto min-[960px]:right-20 min-[960px]:max-w-[390px]",
  },
];

function BrandMark({ dark = false }: { dark?: boolean }) {
  const fg = dark ? "#f7f6f2" : "#17151f";
  const accent = dark ? "#c6a6ff" : "#7e56cf";
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0">
      <rect x="1" y="2" width="10" height="5" fill={fg} />
      <rect x="13" y="2" width="6" height="5" fill={accent} />
      <rect x="1" y="9" width="18" height="4" fill={accent} fillOpacity="0.65" />
      <rect x="1" y="15" width="12" height="3" fill={fg} />
    </svg>
  );
}

function InlineBlockGlyph() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 44 36"
      className="mx-2 inline-block h-[0.7em] w-auto align-[-0.06em]"
    >
      <rect x="0" y="0" width="16" height="10" fill="var(--accent)" />
      <rect x="20" y="0" width="24" height="10" fill="var(--lilac)" />
      <rect x="8" y="13" width="28" height="10" fill="var(--foreground)" />
      <rect x="0" y="26" width="18" height="10" fill="var(--lilac)" />
      <rect x="22" y="26" width="14" height="10" fill="var(--accent)" />
    </svg>
  );
}

/** Custom CuspAI-inspired geometric matrix icons for the 3 workflow steps. */
function StepGlyph({ index, active }: { index: number; active: boolean }) {
  const fill = active ? "#c6a6ff" : "rgba(247, 246, 242, 0.34)";
  if (index === 0) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 28 28"
        className="size-7 shrink-0 transition-transform duration-300"
        style={{ transform: active ? "scale(1.06)" : "scale(1)" }}
      >
        <rect x="2" y="3" width="10" height="6" rx="1.5" fill={fill} />
        <rect x="15" y="3" width="11" height="6" rx="1.5" fill={fill} fillOpacity="0.55" />
        <rect x="6" y="11" width="18" height="6" rx="1.5" fill={fill} />
        <rect x="2" y="19" width="13" height="6" rx="1.5" fill={fill} fillOpacity="0.7" />
        <rect x="18" y="19" width="8" height="6" rx="1.5" fill={fill} />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 28 28"
        className="size-7 shrink-0 transition-transform duration-300"
        style={{ transform: active ? "scale(1.06)" : "scale(1)" }}
      >
        {[5, 11, 17, 23].map((x) =>
          [5, 11, 17, 23].map((y) => {
            const center = (x === 11 || x === 17) && (y === 11 || y === 17);
            return (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={center ? 2.4 : 1.5}
                fill={fill}
                fillOpacity={center ? 1 : 0.45}
              />
            );
          }),
        )}
      </svg>
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 28 28"
      className="size-7 shrink-0 transition-transform duration-300"
      style={{ transform: active ? "scale(1.06)" : "scale(1)" }}
    >
      <rect x="3" y="16" width="4" height="9" rx="1" fill={fill} fillOpacity="0.45" />
      <rect x="9" y="12" width="4" height="13" rx="1" fill={fill} fillOpacity="0.65" />
      <rect x="15" y="7" width="4" height="18" rx="1" fill={fill} fillOpacity="0.85" />
      <rect x="21" y="3" width="4" height="22" rx="1" fill={fill} />
    </svg>
  );
}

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
      { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return { ref, visible };
}

function Reveal({
  children,
  className = "",
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const { ref, visible } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      data-visible={visible}
      style={{ "--reveal-delay": `${delayMs}ms` } as CSSProperties}
      className={`landing-reveal ${className}`}
    >
      {children}
    </div>
  );
}

function InteractiveStage({
  mode,
  onModeChange,
}: {
  mode: Mode;
  onModeChange: (next: Mode) => void;
}) {
  const [subjectId, setSubjectId] = useState<SubjectId>("mechanics");
  const [flipped, setFlipped] = useState(false);
  const [rated, setRated] = useState<string | null>(null);

  const subject = SUBJECTS.find((s) => s.id === subjectId) ?? SUBJECTS[0];
  const sceneKey = `${mode}-${subject.id}`;

  const selectMode = (next: Mode) => {
    onModeChange(next);
    setFlipped(false);
    setRated(null);
  };

  const selectSubject = (next: SubjectId) => {
    setSubjectId(next);
    setFlipped(false);
    setRated(null);
  };

  return (
    <div className="border border-border bg-card shadow-subtle">
      {/* Instrument bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/50 px-4 py-2.5 min-[640px]:px-5">
        <div className="flex flex-wrap items-center gap-1">
          {SUBJECTS.map((s) => {
            const active = s.id === subject.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectSubject(s.id)}
                className={`border px-2.5 py-1 font-mono text-[0.75rem] transition-colors duration-150 ${
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                {s.code}_{s.label.toUpperCase()}
              </button>
            );
          })}
        </div>

        {/* Real tidyai 3-mode toggle */}
        <div
          role="tablist"
          aria-label="Study mode preview"
          className="inline-flex items-center border border-border bg-card p-0.5 text-[0.75rem] font-medium"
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
                className={`px-3.5 py-1 transition-colors duration-150 ${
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
      </div>

      {/* Split workspace body */}
      <div key={sceneKey} className="grid min-h-[390px] min-[860px]:grid-cols-[1.04fr_0.96fr]">
        {/* Left: Chat session */}
        <div className="flex flex-col justify-between border-b border-border p-5 min-[640px]:p-6 min-[860px]:border-b-0 min-[860px]:border-r">
          <div className="space-y-4">
            <div className="flex items-center justify-between font-mono text-[0.6875rem] text-muted-foreground">
              <span>
                SESSION //{" "}
                {mode === "web" ? "WEB_SEARCH + NOTE_OPS" : mode === "notes" ? "NOTES_QA" : "PRACTICE_FSRS"}
              </span>
              <span className="inline-flex items-center gap-1.5 text-accent">
                <span className="size-1.5 bg-accent" aria-hidden />
                LIVE
              </span>
            </div>

            {mode !== "practice" ? (
              <>
                <div
                  className="landing-typeset ml-auto max-w-[88%] border border-accent/25 bg-[var(--chat-user)] px-4 py-2.5 text-[0.875rem] leading-snug text-foreground"
                  style={{ "--stagger": 0 } as CSSProperties}
                >
                  {mode === "web" ? subject.webPrompt : subject.notesPrompt}
                </div>

                <div
                  className="landing-typeset space-y-3 text-[0.9375rem] leading-relaxed text-foreground/90"
                  style={{ "--stagger": 1 } as CSSProperties}
                >
                  {mode === "notes" && (
                    <div className="inline-flex items-center gap-1.5 border border-border bg-secondary/60 px-2.5 py-1 font-mono text-[0.6875rem] text-muted-foreground">
                      <Search className="size-3 text-accent" aria-hidden />
                      search_notes → 1 match in {subject.pageTitle}
                    </div>
                  )}
                  <p>{mode === "web" ? subject.webAnswer : subject.notesAnswer}</p>
                  {mode === "web" && (
                    <p className="inline-block border border-border bg-secondary/50 px-3 py-1.5 font-mono text-[0.8125rem] text-foreground">
                      {subject.webFormula}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="landing-typeset space-y-4" style={{ "--stagger": 0 } as CSSProperties}>
                <p className="text-[0.875rem] leading-relaxed text-muted-foreground">
                  {subject.practicePrompt}
                </p>
                <div className="border-l-2 border-accent bg-secondary/45 p-4 text-[0.9375rem] leading-relaxed text-foreground">
                  <span className="font-mono text-[0.6875rem] text-accent">QUIZ_PROMPT</span>
                  <p className="mt-1.5 font-medium">{subject.cardFront}</p>
                </div>
                <p className="font-mono text-[0.75rem] text-muted-foreground">
                  Flip card on right → rate recall to compute next FSRS interval.
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-border pt-3 font-mono text-[0.75rem]">
            {mode === "web" ? (
              <span
                className="landing-typeset inline-flex items-center gap-1.5 bg-accent-soft px-2.5 py-1 text-accent"
                style={{ "--stagger": 3 } as CSSProperties}
              >
                <Sparkles className="size-3.5" aria-hidden />
                {subject.webDelta}
              </span>
            ) : mode === "notes" ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Lock className="size-3.5 text-accent" aria-hidden />
                READ_ONLY · NOTES UNTOUCHED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <RotateCw className="size-3.5 text-accent" aria-hidden />
                FSRS_SCHEDULER · NO NOTE WRITES
              </span>
            )}
          </div>
        </div>

        {/* Right: Notes block tree OR clickable FSRS flashcard */}
        <div className="bg-[var(--note-paper)] p-5 min-[640px]:p-6">
          {mode === "practice" ? (
            <div className="flex h-full flex-col justify-between">
              <div className="flex items-center justify-between font-mono text-[0.6875rem]">
                <span className="text-muted-foreground">FLASHCARD // {subject.pageTitle.toUpperCase()}</span>
                <span className="text-accent">{rated ? `NEXT_DUE: ${rated}` : "DUE_NOW"}</span>
              </div>

              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="landing-typeset group my-5 flex min-h-[180px] w-full flex-col justify-between border border-border bg-card p-5 text-left transition-colors duration-150 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span className="font-mono text-[0.6875rem] text-muted-foreground">
                  {flipped ? "BACK // ANSWER" : "FRONT // CLICK TO FLIP"}
                </span>
                <p
                  className={`mt-2 leading-relaxed ${
                    flipped
                      ? "text-[0.9375rem] text-foreground"
                      : "font-serif text-[1.35rem] leading-snug text-foreground"
                  }`}
                >
                  {flipped ? subject.cardBack : subject.cardFront}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[0.75rem] text-accent">
                  <RotateCw
                    className="size-3.5 transition-transform duration-200 group-hover:rotate-45"
                    aria-hidden
                  />
                  {flipped ? "SHOW_QUESTION" : "REVEAL_ANSWER"}
                </span>
              </button>

              <div className="grid grid-cols-4 gap-2">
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
                      className={`border px-2 py-2 text-center transition-colors duration-150 ${
                        active
                          ? "border-accent bg-accent text-accent-foreground"
                          : "border-border bg-card text-foreground hover:border-foreground"
                      }`}
                    >
                      <span className="block text-[0.75rem] font-semibold">{r.label}</span>
                      <span
                        className={`block font-mono text-[0.625rem] ${
                          active ? "text-accent-foreground/85" : "text-muted-foreground"
                        }`}
                      >
                        {r.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between font-mono text-[0.6875rem]">
                <span className="text-muted-foreground">NOTEBOOK // TYPED_BLOCKS</span>
                <span className="inline-flex items-center gap-1 text-accent">
                  <Check className="size-3" aria-hidden />
                  {mode === "web" ? "SYNCED" : "CITED"}
                </span>
              </div>

              {/* Note headings keep Source Serif 4 per AGENTS.md */}
              <h3 className="landing-typeset mt-4 font-serif text-[1.7rem] font-normal leading-tight tracking-[-0.025em] text-foreground">
                {subject.pageTitle}
              </h3>

              <ul className="mt-5 space-y-2.5">
                {subject.blocks.map((block, idx) => {
                  const highlighted = mode === "notes" && idx === subject.notesCitedIndex;
                  return (
                    <li
                      key={block.text}
                      style={{ "--stagger": idx + 1 } as CSSProperties}
                      className={`landing-typeset flex gap-3 px-3 py-2.5 text-[0.875rem] leading-snug transition-colors ${
                        highlighted
                          ? "border-l-2 border-accent bg-accent-soft/80 text-foreground"
                          : "border-l-2 border-transparent text-foreground/90"
                      }`}
                    >
                      <span className="mt-0.5 font-mono text-[0.6875rem] text-muted-foreground">
                        0{idx + 1}
                      </span>
                      <span>
                        {block.text}
                        {block.mono && (
                          <span className="ml-1.5 inline-block border border-border bg-secondary px-1.5 py-0.5 font-mono text-[0.75rem] text-foreground">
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
  );
}

export function LandingPage() {
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const flowRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);

  const [activeChapter, setActiveChapter] = useState<ChapterId>("hero");
  const [scrollProgress, setScrollProgress] = useState(0);
  const [stageProgress, setStageProgress] = useState(0);
  const [flowStep, setFlowStep] = useState(0);
  const [stageMode, setStageMode] = useState<Mode>("web");
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const scrollToChapter = useCallback((id: ChapterId) => {
    const scroller = scrollRef.current;
    const target = document.getElementById(id);
    if (!scroller || !target) return;
    scroller.scrollTo({
      top: target.offsetTop,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, []);

  const jumpToFlowStep = useCallback((stepIdx: number) => {
    setFlowStep(stepIdx);
    const scroller = scrollRef.current;
    const flowEl = flowRef.current;
    if (!scroller || !flowEl) return;
    if (window.innerWidth < 1024) return;
    const scrollableSpan = Math.max(1, flowEl.offsetHeight - scroller.clientHeight);
    const targetY = flowEl.offsetTop + (scrollableSpan * (stepIdx + 0.15)) / FLOW_STEPS.length;
    scroller.scrollTo({
      top: targetY,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, []);

  const stepChapter = useCallback(
    (dir: -1 | 1) => {
      const idx = CHAPTERS.findIndex((c) => c.id === activeChapter);
      const next = Math.min(CHAPTERS.length - 1, Math.max(0, idx + dir));
      scrollToChapter(CHAPTERS[next].id);
    },
    [activeChapter, scrollToChapter],
  );

  // Keyboard shortcuts: [S] Sign in, [G] Start free
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "s" || e.key === "S") navigate("/login");
      if (e.key === "g" || e.key === "G") navigate("/signup");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  // Single rAF-throttled scroll engine for CuspAI block transitions, rail color shift, curtain slide & sticky steps
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = scroller.scrollTop;
      const vh = scroller.clientHeight || 1;
      const maxScroll = Math.max(1, scroller.scrollHeight - vh);
      setScrollProgress(Math.min(1, Math.max(0, y / maxScroll)));

      const probe = y + vh * 0.36;
      let current: ChapterId = "hero";
      for (const ch of CHAPTERS) {
        const el = document.getElementById(ch.id);
        if (el && el.offsetTop <= probe) {
          current = ch.id;
        }
      }
      setActiveChapter(current);

      const stageEl = stageRef.current;
      if (stageEl) {
        const raw = (y + vh * 0.65 - stageEl.offsetTop) / (vh * 0.75);
        setStageProgress(Math.min(1, Math.max(0, raw)));
      }

      const flowEl = flowRef.current;
      if (flowEl && window.innerWidth >= 1024) {
        const span = Math.max(1, flowEl.offsetHeight - vh);
        const rel = (y - flowEl.offsetTop) / span;
        if (rel >= -0.15 && rel <= 1.15) {
          const clamped = Math.min(0.999, Math.max(0, rel));
          const nextStep = Math.min(FLOW_STEPS.length - 1, Math.floor(clamped * FLOW_STEPS.length));
          setFlowStep(nextStep);
        }
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const railSolid = activeChapter !== "hero";
  const activeChapterIdx = CHAPTERS.findIndex((c) => c.id === activeChapter);
  const heroParallax = reducedMotion ? 0 : Math.min(48, scrollProgress * 180);
  const stageCurtainShift = reducedMotion ? 0 : (1 - stageProgress) * 24;
  const telemetry = MODE_TELEMETRY[stageMode];

  return (
    <div ref={scrollRef} className="relative h-full overflow-y-auto bg-background text-foreground">
      {/* Mobile / tablet compact top bar (< 1024px) */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <Link to="/" className="flex items-center gap-2 text-[0.9375rem] font-bold tracking-[-0.03em]">
          <BrandMark />
          <span>tidyai</span>
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/login"
            className="border border-border bg-card px-3 py-1.5 text-[0.75rem] font-medium text-foreground"
          >
            Sign in
          </Link>
          <Link
            to="/signup"
            className="inline-flex items-center gap-1 bg-foreground px-3.5 py-1.5 text-[0.75rem] font-semibold text-background"
          >
            <span>Start free</span>
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </header>

      {/* CuspAI-inspired fixed left navigation slab (desktop >= 1024px) */}
      <aside
        aria-label="Workspace chapters"
        className={`fixed inset-y-0 left-0 z-40 hidden w-[216px] flex-col justify-between border-r px-6 py-7 transition-colors duration-500 lg:flex ${
          railSolid
            ? "border-[#17151f]/15 bg-[#c6a6ff] text-[#17151f]"
            : "border-border bg-background text-foreground"
        }`}
      >
        <div>
          <Link to="/" className="inline-flex items-center gap-2.5 text-[1rem] font-bold tracking-[-0.035em]">
            <BrandMark dark={false} />
            <span>tidyai</span>
          </Link>

          <div className="mt-3 flex items-center gap-2 font-mono text-[0.625rem] opacity-70">
            <span>BLOCK</span>
            <span>
              0{activeChapterIdx + 1} / 0{CHAPTERS.length}
            </span>
          </div>
          <div className="mt-2 h-[2px] w-full bg-[#17151f]/15">
            <div
              className="h-full origin-left bg-[#17151f] transition-transform duration-150"
              style={{ transform: `scaleX(${Math.max(0.06, scrollProgress)})` }}
            />
          </div>
        </div>

        <nav className="flex flex-col items-start gap-1.5">
          {CHAPTERS.map((ch) => {
            const active = activeChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollToChapter(ch.id)}
                className={`px-2.5 py-1 text-left font-mono text-[0.75rem] tracking-[0.04em] transition-colors duration-200 ${
                  active
                    ? "bg-[#17151f] text-[#f7f6f2]"
                    : railSolid
                      ? "text-[#17151f]/75 hover:bg-[#17151f]/10 hover:text-[#17151f]"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {ch.code} {ch.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 font-mono text-[0.6875rem] tracking-[0.03em]">
          <div className="flex flex-col gap-1.5">
            <Link to="/signup" className="inline-flex items-center gap-1.5 hover:underline">
              <span>↗ START FREE</span>
              <span className="opacity-60">[G]</span>
            </Link>
            <Link to="/login" className="inline-flex items-center gap-1.5 hover:underline">
              <span>↗ SIGN IN</span>
              <span className="opacity-60">[S]</span>
            </Link>
          </div>
          <div className="h-px w-5 bg-current opacity-30" aria-hidden />
          <div className="flex flex-col gap-1 opacity-75">
            <button type="button" onClick={() => scrollToChapter("stage")} className="text-left hover:opacity-100">
              ↓ 3 STUDY MODES
            </button>
            <button type="button" onClick={() => scrollToChapter("vault")} className="text-left hover:opacity-100">
              ↓ BYOK SECURITY
            </button>
          </div>
        </div>
      </aside>

      {/* CuspAI-style floating top-right CTA pill (desktop >= 1024px) */}
      <div className="fixed right-6 top-5 z-40 hidden items-center gap-2 lg:flex">
        <Link
          to="/login"
          className="rounded-full border border-border bg-background/90 px-4 py-2 font-mono text-[0.75rem] font-medium text-foreground backdrop-blur-sm transition-colors hover:border-foreground"
        >
          SIGN IN [S]
        </Link>
        <Link
          to="/signup"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#c6a6ff] px-5 py-2 font-mono text-[0.75rem] font-semibold text-[#17151f] shadow-subtle transition-transform duration-150 hover:scale-[1.02]"
        >
          <span>START FREE</span>
          <span aria-hidden>→</span>
        </Link>
      </div>

      {/* Bottom-right CuspAI-style block stepper pills (desktop >= 1024px) */}
      <div className="fixed bottom-6 right-6 z-40 hidden flex-col gap-1.5 lg:flex">
        <button
          type="button"
          onClick={() => stepChapter(-1)}
          disabled={activeChapterIdx === 0}
          aria-label="Previous section"
          className="flex h-7 w-9 items-center justify-center rounded-full border border-[#17151f]/20 bg-[#17151f] text-[#f7f6f2] transition-opacity hover:opacity-90 disabled:opacity-30"
        >
          <ArrowUp className="size-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => stepChapter(1)}
          disabled={activeChapterIdx === CHAPTERS.length - 1}
          aria-label="Next section"
          className="flex h-7 w-9 items-center justify-center rounded-full border border-[#17151f]/20 bg-[#17151f] text-[#f7f6f2] transition-opacity hover:opacity-90 disabled:opacity-30"
        >
          <ArrowDown className="size-3.5" aria-hidden />
        </button>
      </div>

      {/* Main canvas offset to the right of the 216px left rail on desktop */}
      <main className="lg:pl-[216px]">
        {/* BLOCK 01 // HOME */}
        <section
          id="hero"
          className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden border-b border-border bg-background px-6 pb-12 pt-10 min-[760px]:px-12 lg:px-14 lg:pb-14 lg:pt-20"
        >
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 border border-border bg-card px-3 py-1 font-mono text-[0.6875rem] text-muted-foreground">
                <span className="size-1.5 bg-accent" aria-hidden />
                <span>01_ HOME // BYOK STUDY WORKSPACE</span>
              </div>

              <h1 className="mt-6 font-sans text-[clamp(2.9rem,6.1vw,5.25rem)] font-bold leading-[0.94] tracking-[-0.048em] text-foreground">
                <span className="landing-line-in block" style={{ "--line": 0 } as CSSProperties}>
                  Chat fades.
                </span>
                <span className="landing-line-in block" style={{ "--line": 1 } as CSSProperties}>
                  Structured
                  <InlineBlockGlyph />
                </span>
                <span className="landing-line-in block" style={{ "--line": 2 } as CSSProperties}>
                  notes stay.
                </span>
              </h1>

              <p
                className="landing-line-in mt-7 max-w-[46ch] text-[1.0625rem] leading-[1.6] text-muted-foreground"
                style={{ "--line": 3 } as CSSProperties}
              >
                Every study turn updates an editable Postgres block tree beside you—then converts your pages into FSRS spaced-repetition drills on your own API key.
              </p>

              <div
                className="landing-line-in mt-8 flex flex-wrap items-center gap-3"
                style={{ "--line": 4 } as CSSProperties}
              >
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2.5 bg-[#17151f] px-6 py-3.5 text-[0.9375rem] font-semibold text-[#f7f6f2] transition-opacity hover:opacity-90"
                >
                  <span>Start studying</span>
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
                <button
                  type="button"
                  onClick={() => scrollToChapter("stage")}
                  className="inline-flex items-center gap-2 border border-border bg-card px-6 py-3.5 font-mono text-[0.8125rem] font-medium text-foreground transition-colors hover:border-foreground"
                >
                  <span>TRY LIVE STAGE</span>
                  <span aria-hidden>↓</span>
                </button>
              </div>
            </div>

            <div className="hidden lg:col-span-5 lg:mt-16 lg:flex lg:flex-col lg:items-end">
              <div className="w-full max-w-[300px] border border-border bg-card p-2.5 shadow-subtle">
                <div className="relative aspect-[4/5] overflow-hidden bg-secondary">
                  <img
                    src="/art/hero-desk.webp"
                    alt="Frosted lilac glass prism refracting light on warm alabaster paper"
                    fetchPriority="high"
                    decoding="async"
                    className="size-full object-cover"
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between font-mono text-[0.625rem] text-muted-foreground">
                  <span>FIG_00 // PAPER_AND_INK</span>
                  <span className="text-accent">01_HOME</span>
                </div>
              </div>
            </div>
          </div>

          <div
            className="relative mt-10 overflow-hidden border border-border bg-card will-change-transform lg:mt-12"
            style={{ transform: `translate3d(0, ${-heroParallax}px, 0)` }}
          >
            <img
              src="/art/hero-blueprint.webp"
              alt="Technical blueprint showing chat nodes passing through an optical lens into a structured notebook block tree"
              fetchPriority="high"
              decoding="async"
              className="block max-h-[340px] w-full select-none object-cover object-center mix-blend-multiply dark:invert dark:mix-blend-screen"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/45 px-4 py-2 font-mono text-[0.6875rem] text-muted-foreground">
              <span>PIPELINE // CHAT_STREAM → OPTICAL_PARSE → TYPED_BLOCKS</span>
              <button
                type="button"
                onClick={() => scrollToChapter("stage")}
                className="inline-flex items-center gap-1.5 text-foreground hover:text-accent"
              >
                <span>ENTER 02_ STAGE</span>
                <ArrowDown className="size-3" aria-hidden />
              </button>
            </div>
          </div>
        </section>

        {/* BLOCK 02 // STAGE — CuspAI Sticky Ink Curtain (34%) + Paper Stage (66%) */}
        <section id="stage" ref={stageRef} className="relative border-b border-border lg:min-h-[135vh]">
          <div className="grid lg:sticky lg:top-0 lg:min-h-screen lg:grid-cols-12">
            <div
              className="flex flex-col justify-between bg-[#17151f] px-6 py-12 text-[#f7f6f2] will-change-transform min-[760px]:px-10 lg:col-span-4 lg:py-16"
              style={{ transform: `translate3d(${-stageCurtainShift}px, 0, 0)` }}
            >
              <div>
                <p className="font-mono text-[0.75rem] tracking-[0.06em] text-[#c6a6ff]">
                  02_ INTERACTIVE_STAGE
                </p>
                <h2 className="mt-4 font-sans text-[clamp(2rem,3.1vw,2.75rem)] font-bold leading-[1.02] tracking-[-0.04em] text-[#c6a6ff]">
                  One toggle.
                  <br />
                  Three study modes.
                </h2>
                <p className="mt-5 text-[0.9375rem] leading-[1.6] text-[#f7f6f2]/80">
                  Switch subjects or flip <strong className="font-semibold text-[#f7f6f2]">Notes / Web / Practice</strong> to inspect how each turn writes—or refuses to write—to your notebook.
                </p>
              </div>

              <div className="mt-10 border-t border-[#f7f6f2]/15 pt-6">
                <div className="flex items-center justify-between font-mono text-[0.6875rem] text-[#c6a6ff]">
                  <span>ACTIVE_INVARIANT</span>
                  <span>{telemetry.badge}</span>
                </div>
                <dl className="mt-4 space-y-3">
                  {telemetry.lines.map((row) => (
                    <div key={row.k} className="border-l border-[#c6a6ff]/40 pl-3">
                      <dt className="font-mono text-[0.625rem] text-[#f7f6f2]/55">{row.k}</dt>
                      <dd className="mt-0.5 text-[0.8125rem] text-[#f7f6f2]/92">{row.v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>

            <div className="flex flex-col justify-center bg-background px-5 py-12 min-[760px]:px-10 lg:col-span-8 lg:px-12 lg:py-16">
              <InteractiveStage mode={stageMode} onModeChange={setStageMode} />
            </div>
          </div>
        </section>

        {/* BLOCK 03 // FLOW — CuspAI "Our Approach" 240vh Sticky Scroll-Scrubbed Chapter */}
        <section
          id="flow"
          ref={flowRef}
          aria-labelledby="flow-heading"
          className="relative border-b border-border lg:min-h-[240vh]"
        >
          <div className="grid lg:sticky lg:top-0 lg:h-screen lg:grid-cols-12">
            <div className="flex flex-col justify-between bg-[#17151f] px-6 py-12 text-[#f7f6f2] min-[760px]:px-10 lg:col-span-5 lg:py-16">
              <div>
                <p className="font-mono text-[0.75rem] tracking-[0.06em] text-[#c6a6ff]">
                  03_ WORKFLOW_ARCHITECTURE
                </p>
                <h2
                  id="flow-heading"
                  className="mt-3 font-sans text-[clamp(2rem,3.4vw,3rem)] font-bold leading-[1.0] tracking-[-0.042em] text-[#c6a6ff]"
                >
                  Built for durable understanding.
                </h2>
                <p className="mt-3 text-[0.9375rem] text-[#f7f6f2]/75">
                  Scroll or select a stage to step through the loop.
                </p>

                <div className="mt-9 space-y-2">
                  {FLOW_STEPS.map((step, idx) => {
                    const active = flowStep === idx;
                    return (
                      <button
                        key={step.verb}
                        type="button"
                        onClick={() => jumpToFlowStep(idx)}
                        aria-current={active ? "step" : undefined}
                        className={`group flex w-full items-center gap-4 border px-4 py-4 text-left transition-all duration-300 ${
                          active
                            ? "border-[#c6a6ff]/60 bg-[#f7f6f2]/[0.07] text-[#f7f6f2]"
                            : "border-transparent text-[#f7f6f2]/55 hover:border-[#f7f6f2]/15 hover:text-[#f7f6f2]/85"
                        }`}
                      >
                        <StepGlyph index={idx} active={active} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[1.125rem] font-bold tracking-[-0.02em]">{step.verb}</span>
                            <span className="font-mono text-[0.6875rem] text-[#c6a6ff]">{step.code}</span>
                          </div>
                          <p className="mt-0.5 text-[0.8125rem] opacity-80">{step.short}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-8 hidden items-center justify-between border-t border-[#f7f6f2]/15 pt-4 font-mono text-[0.6875rem] text-[#f7f6f2]/60 lg:flex">
                <span>SCROLL_DRIVEN_CHAPTER</span>
                <span>
                  STEP 0{flowStep + 1} / 0{FLOW_STEPS.length}
                </span>
              </div>
            </div>

            <div className="relative min-h-[480px] overflow-hidden bg-secondary lg:col-span-7 lg:h-screen">
              {FLOW_STEPS.map((step, idx) => {
                const active = flowStep === idx;
                return (
                  <div
                    key={step.verb}
                    data-active={active}
                    aria-hidden={!active}
                    className={`landing-art-plate absolute inset-0 ${active ? "z-20" : "pointer-events-none z-10"}`}
                  >
                    <img
                      src={step.art}
                      alt={step.alt}
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover"
                    />
                    <div
                      aria-hidden
                      className="absolute inset-0 bg-gradient-to-t from-[#17151f]/40 via-transparent to-transparent"
                    />
                    <div
                      className={`absolute ${step.cardPos} border border-foreground/20 bg-background/95 p-5 shadow-md backdrop-blur-md`}
                    >
                      <div className="flex items-center justify-between font-mono text-[0.6875rem] text-accent">
                        <span>
                          {step.code} // {step.verb.toUpperCase()}
                        </span>
                        <span className="size-2 bg-foreground" aria-hidden />
                      </div>
                      <h3 className="mt-2.5 font-sans text-[1.375rem] font-bold leading-[1.12] tracking-[-0.03em] text-foreground">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-[0.875rem] leading-[1.55] text-muted-foreground">{step.body}</p>
                      <p className="mt-4 border-t border-border pt-3 font-mono text-[0.6875rem] text-foreground/80">
                        {step.spec}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* BLOCK 04 // VAULT — CuspAI Asymmetric 58/42 Split + Modular Random-Accent Tile Grid */}
        <section id="vault" aria-labelledby="vault-heading" className="relative border-b border-border">
          <div className="grid lg:min-h-screen lg:grid-cols-12">
            <div className="flex flex-col justify-between bg-[#17151f] px-6 py-16 text-[#f7f6f2] min-[760px]:px-12 lg:col-span-7 lg:py-20">
              <Reveal>
                <p className="font-mono text-[0.75rem] tracking-[0.06em] text-[#c6a6ff]">
                  04_ ZERO_TRUST_KEYS
                </p>
                <h2
                  id="vault-heading"
                  className="mt-4 max-w-[16ch] font-sans text-[clamp(2.15rem,4vw,3.35rem)] font-bold leading-[0.98] tracking-[-0.044em] text-[#c6a6ff]"
                >
                  Bring your own key. Keep your own margin.
                </h2>
                <p className="mt-5 max-w-[50ch] text-[1rem] leading-[1.65] text-[#f7f6f2]/80">
                  Connect OpenAI, Gemini, Groq, OpenRouter, or any HTTPS OpenAI-compatible host. Provider keys stay sealed in a non-extractable browser WebCrypto vault and never touch our database.
                </p>
              </Reveal>

              <div className="mt-12 grid gap-x-8 gap-y-7 border-t border-[#f7f6f2]/15 pt-8 sm:grid-cols-2">
                {[
                  {
                    k: "KEY_VAULT",
                    v: "Non-extractable CryptoKey in IndexedDB; AES-GCM ciphertext in localStorage. Sent solely via X-Provider-Key.",
                    delay: 0,
                  },
                  {
                    k: "EGRESS_POLICY",
                    v: "Hosted mode enforces HTTPS, DNS-pinned public IP egress, and zero redirects—blocking SSRF by construction.",
                    delay: 90,
                  },
                  {
                    k: "DATA_MODEL",
                    v: "Typed block trees stored in Postgres with full-text search. Edit freely in BlockNote with autosave and undo.",
                    delay: 45,
                  },
                  {
                    k: "COST_MODEL",
                    v: "Free workspace with zero token markup or seat paywalls. Pay your chosen model provider at raw API rates.",
                    delay: 140,
                  },
                ].map((spec) => (
                  <Reveal key={spec.k} delayMs={spec.delay}>
                    <h3 className="font-mono text-[0.75rem] font-semibold tracking-[0.04em] text-[#c6a6ff]">
                      {spec.k}
                    </h3>
                    <p className="mt-2 text-[0.875rem] leading-[1.6] text-[#f7f6f2]/82">{spec.v}</p>
                  </Reveal>
                ))}
              </div>

              <div className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-[#f7f6f2]/15 pt-5 font-mono text-[0.75rem] text-[#f7f6f2]/70">
                <span>SELF_HOST_READY</span>
                <span className="text-[#f7f6f2]">1 DOCKER CONTAINER + POSTGRES</span>
              </div>
            </div>

            <div className="grid grid-cols-3 border-t border-border bg-secondary lg:col-span-5 lg:border-l lg:border-t-0">
              <div className="flex min-h-[120px] flex-col justify-end gap-1 border-b border-r border-border bg-background p-4 pt-16">
                <span className="font-mono text-[0.625rem] text-muted-foreground">01</span>
                <span className="font-mono text-[0.8125rem] font-semibold tracking-[0.02em]">OPENAI</span>
              </div>
              <div className="flex min-h-[120px] flex-col justify-end gap-1 border-b border-r border-border bg-background p-4 pt-16">
                <span className="font-mono text-[0.625rem] text-muted-foreground">02</span>
                <span className="font-mono text-[0.8125rem] font-semibold tracking-[0.02em]">GEMINI</span>
              </div>
              <div className="flex min-h-[120px] flex-col justify-end gap-1 border-b border-border bg-background p-4 pt-16">
                <span className="font-mono text-[0.625rem] text-muted-foreground">03</span>
                <span className="font-mono text-[0.8125rem] font-semibold tracking-[0.02em]">GROQ</span>
              </div>

              <div className="col-span-3 border-b border-border bg-card p-4">
                <div className="flex items-center justify-between font-mono text-[0.625rem] text-muted-foreground">
                  <span>FIG_04 // WEBCRYPTO_ENCLAVE</span>
                  <span className="text-accent">AES-GCM · 256</span>
                </div>
                <div className="mt-3 aspect-[16/10] overflow-hidden border border-border bg-background">
                  <img
                    src="/art/vault-schematic.webp"
                    alt="Exploded isometric schematic of tidyai browser WebCrypto vault and three model providers"
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover mix-blend-multiply dark:mix-blend-normal"
                  />
                </div>
              </div>

              <div className="flex min-h-[108px] flex-col justify-between border-b border-r border-border bg-[#c6a6ff] p-4 text-[#17151f]">
                <span className="font-mono text-[0.625rem]">PROTOCOL</span>
                <span className="font-mono text-[0.75rem] font-bold leading-tight">
                  BYOK
                  <br />
                  HEADER →
                </span>
              </div>
              <div className="flex min-h-[108px] flex-col justify-between border-b border-r border-border bg-background p-4">
                <span className="font-mono text-[0.625rem] text-muted-foreground">04</span>
                <span className="font-mono text-[0.75rem] font-semibold">OPENROUTER</span>
              </div>
              <div className="flex min-h-[108px] flex-col justify-between border-b border-border bg-background p-4">
                <span className="font-mono text-[0.625rem] text-muted-foreground">05</span>
                <span className="font-mono text-[0.75rem] font-semibold">CUSTOM_HTTPS</span>
              </div>

              <div className="flex min-h-[112px] flex-col justify-between border-r border-border bg-[#17151f] p-4 text-[#f7f6f2]">
                <span className="font-mono text-[0.625rem] text-[#c6a6ff]">INVARIANT</span>
                <span className="font-mono text-[0.75rem] font-semibold leading-tight">
                  0 SERVER
                  <br />
                  KEY LOGS
                </span>
              </div>
              <div className="flex min-h-[112px] flex-col justify-between border-r border-border bg-background p-4">
                <span className="font-mono text-[0.625rem] text-muted-foreground">06</span>
                <span className="font-mono text-[0.75rem] font-semibold">LOCAL / OLLAMA</span>
              </div>
              <div aria-hidden className="landing-dot-grid min-h-[112px] bg-secondary/55" />
            </div>
          </div>
        </section>

        {/* BLOCK 05 // START — CuspAI Peel-Away Closer (52px Ink Stripe + Wide Paper) */}
        <section id="start" className="relative flex min-h-screen flex-col justify-between bg-background">
          <div className="grid flex-1 lg:grid-cols-[52px_1fr]">
            <div aria-hidden className="hidden bg-[#17151f] lg:block" />

            <div className="flex flex-col justify-between px-6 py-16 min-[760px]:px-12 lg:px-16 lg:py-24">
              <div className="grid items-end gap-12 lg:grid-cols-12">
                <Reveal className="lg:col-span-8">
                  <p className="font-mono text-[0.75rem] tracking-[0.06em] text-accent">
                    05_ GET_STARTED
                  </p>
                  <h2 className="mt-4 font-sans text-[clamp(2.5rem,5.6vw,4.75rem)] font-bold leading-[0.95] tracking-[-0.048em] text-foreground">
                    Open a subject.
                    <br />
                    Leave with a notebook.
                  </h2>
                  <p className="mt-6 max-w-[44ch] text-[1.0625rem] leading-[1.6] text-muted-foreground">
                    Create an account, drop in your provider key, and turn your next study session into structured blocks and FSRS drills.
                  </p>
                  <div className="mt-9 flex flex-wrap items-center gap-3">
                    <Link
                      to="/signup"
                      className="inline-flex items-center gap-2.5 bg-[#17151f] px-7 py-3.5 text-[0.9375rem] font-semibold text-[#f7f6f2] transition-opacity hover:opacity-90"
                    >
                      <span>Create free account</span>
                      <ArrowUpRight className="size-4" aria-hidden />
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-2 border border-border bg-card px-7 py-3.5 text-[0.9375rem] font-medium text-foreground transition-colors hover:border-foreground"
                    >
                      <span>Sign in</span>
                      <span className="font-mono text-[0.75rem] text-muted-foreground">[S]</span>
                    </Link>
                  </div>
                </Reveal>

                <Reveal delayMs={110} className="lg:col-span-4 lg:flex lg:flex-col lg:items-end">
                  <div className="flex items-end" aria-hidden>
                    <div className="size-8 bg-secondary" />
                    <div className="size-12 bg-[#c6a6ff]" />
                    <div className="size-12 bg-[#17151f]" />
                    <div className="size-6 bg-accent" />
                  </div>
                  <p className="mt-4 font-mono text-[0.75rem] text-muted-foreground lg:text-right">
                    POSTGRES BLOCKS · BLOCKNOTE · FSRS · BYOK
                  </p>
                </Reveal>
              </div>

              <footer className="mt-20 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-[0.8125rem] text-muted-foreground">
                <span className="flex items-center gap-2 font-bold text-foreground">
                  <BrandMark />
                  tidyai
                </span>
                <div className="flex items-center gap-6 font-mono text-[0.75rem]">
                  <Link to="/login" className="hover:text-foreground">
                    SIGN IN
                  </Link>
                  <Link to="/signup" className="hover:text-foreground">
                    START FREE
                  </Link>
                  <button
                    type="button"
                    onClick={() => scrollToChapter("hero")}
                    className="hover:text-foreground"
                  >
                    ↑ TOP
                  </button>
                </div>
              </footer>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
