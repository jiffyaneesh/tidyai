import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowUpRight, Check, Lock, RotateCw, Search, Sparkles } from "lucide-react";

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

const RAIL_ITEMS = [
  { id: "hero", label: "01_ HOME" },
  { id: "stage", label: "02_ STAGE" },
  { id: "flow", label: "03_ FLOW" },
  { id: "vault", label: "04_ VAULT" },
  { id: "start", label: "05_ START" },
];

function GridNodes({ position = "bottom" }: { position?: "top" | "bottom" }) {
  const pos = position === "top" ? "-top-[3px]" : "-bottom-[3px]";
  return (
    <>
      <span
        aria-hidden
        className={`pointer-events-none absolute ${pos} -left-[3px] z-20 size-[5px] bg-foreground`}
      />
      <span
        aria-hidden
        className={`pointer-events-none absolute ${pos} -right-[3px] z-20 size-[5px] bg-foreground`}
      />
    </>
  );
}

/** Inline geometric block-tree mark embedded inside the hero display headline (Mistral-inspired). */
function InlineBlockGlyph() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 44 36"
      className="mx-2 inline-block h-[0.72em] w-auto align-[-0.06em]"
    >
      <rect x="0" y="0" width="16" height="10" fill="var(--accent)" />
      <rect x="20" y="0" width="24" height="10" fill="var(--lilac)" />
      <rect x="8" y="13" width="28" height="10" fill="var(--foreground)" />
      <rect x="0" y="26" width="18" height="10" fill="var(--lilac)" />
      <rect x="22" y="26" width="14" height="10" fill="var(--accent)" />
    </svg>
  );
}

/** Crisp stepped brand mark for the header cell. */
function BrandMark() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="size-4 shrink-0">
      <rect x="1" y="2" width="10" height="5" fill="var(--foreground)" />
      <rect x="13" y="2" width="6" height="5" fill="var(--accent)" />
      <rect x="1" y="9" width="18" height="4" fill="var(--lilac)" />
      <rect x="1" y="15" width="12" height="3" fill="var(--foreground)" />
    </svg>
  );
}

/** Technical drafting schematic for the hero — automatically uses /art/hero-blueprint.webp if present. */
function HeroBlueprint() {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <div className="relative mt-10 overflow-hidden border border-border/70 bg-background min-[960px]:mt-12">
        <img
          src="/art/hero-blueprint.webp"
          alt="Technical blueprint showing chat nodes passing through an optical lens into a structured notebook block tree"
          fetchPriority="high"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="block w-full select-none object-contain mix-blend-multiply dark:invert dark:mix-blend-screen"
        />
      </div>
    );
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 1200 520"
      fill="none"
      className="pointer-events-none absolute inset-0 size-full select-none opacity-85"
      preserveAspectRatio="xMidYMid slice"
    >
      {/* Subtle architectural drafting hairlines */}
      <g stroke="currentColor" strokeOpacity="0.11" strokeWidth="1">
        <line x1="0" y1="110" x2="1200" y2="110" strokeDasharray="3 6" />
        <line x1="0" y1="390" x2="1200" y2="390" strokeDasharray="3 6" />
        <line x1="780" y1="0" x2="780" y2="520" />
        <line x1="1020" y1="0" x2="1020" y2="520" strokeDasharray="4 4" />
        <circle cx="940" cy="240" r="165" strokeDasharray="2 5" />
        <circle cx="940" cy="240" r="112" />
      </g>

      {/* Isometric schematic: chat stream -> optical lens -> structured block tree */}
      <g transform="translate(730, 74)" stroke="currentColor" strokeOpacity="0.34" strokeWidth="1.15">
        {/* Left stacked prompt frames */}
        <polygon points="40,120 140,70 210,105 110,155" fill="var(--card)" fillOpacity="0.65" />
        <polygon points="40,155 140,105 210,140 110,190" fill="var(--card)" fillOpacity="0.5" />
        <line x1="72" y1="114" x2="136" y2="82" strokeOpacity="0.45" />
        <line x1="88" y1="126" x2="152" y2="94" strokeOpacity="0.3" />

        {/* Lilac optical transformation vector */}
        <path
          d="M 185 128 C 228 128, 240 190, 282 190"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeOpacity="0.9"
        />
        <circle cx="185" cy="128" r="3.5" fill="var(--accent)" stroke="none" />
        <circle cx="282" cy="190" r="3.5" fill="var(--accent)" stroke="none" />

        {/* Right isometric structured notebook sheets */}
        <polygon points="245,210 385,140 465,180 325,250" fill="var(--note-paper)" fillOpacity="0.85" />
        <polygon points="245,250 385,180 465,220 325,290" fill="var(--note-paper)" fillOpacity="0.6" />
        <polygon points="245,290 385,220 465,260 325,330" fill="var(--accent-soft)" fillOpacity="0.55" />

        {/* Dimension callout ticks */}
        <line x1="385" y1="122" x2="385" y2="140" strokeOpacity="0.5" />
        <line x1="465" y1="162" x2="465" y2="180" strokeOpacity="0.5" />
        <line x1="385" y1="126" x2="465" y2="166" strokeOpacity="0.35" />
      </g>

      {/* Coordinate crosshairs */}
      <g stroke="currentColor" strokeOpacity="0.28" strokeWidth="1">
        <path d="M 774 110 H 786 M 780 104 V 116" />
        <path d="M 1014 390 H 1026 M 1020 384 V 396" />
      </g>
    </svg>
  );
}

/** Technical isometric vault schematic — auto-swaps to /art/vault-schematic.webp if present. */
function VaultSchematic() {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <div className="relative mt-8 aspect-[16/10] overflow-hidden border border-border bg-background">
        <img
          src="/art/vault-schematic.webp"
          alt="Technical schematic of tidyai browser WebCrypto vault"
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="size-full object-cover mix-blend-multiply dark:mix-blend-normal"
        />
      </div>
    );
  }

  return (
    <div className="relative mt-8 border border-border bg-background p-4">
      <div className="flex items-center justify-between font-mono text-[0.6875rem] text-muted-foreground">
        <span>FIG_04 // KEY_ISOLATION_BOUNDARY</span>
        <span>AES-GCM · 256</span>
      </div>
      <svg aria-hidden viewBox="0 0 460 150" fill="none" className="mt-3 w-full">
        {/* Browser enclave box */}
        <rect x="10" y="18" width="150" height="114" stroke="var(--foreground)" strokeWidth="1.2" />
        <rect x="10" y="18" width="150" height="22" fill="var(--secondary)" stroke="var(--foreground)" strokeWidth="1.2" />
        <text x="20" y="33" fill="var(--foreground)" fontSize="9" fontFamily="var(--font-mono)">BROWSER_VAULT</text>
        <rect x="26" y="56" width="118" height="28" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
        <text x="36" y="74" fill="var(--accent)" fontSize="9" fontFamily="var(--font-mono)">NON_EXTRACTABLE</text>
        <text x="26" y="106" fill="var(--muted-foreground)" fontSize="8.5" fontFamily="var(--font-mono)">IndexedDB + Cipher</text>

        {/* Wire to ephemeral header */}
        <line x1="160" y1="75" x2="215" y2="75" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 3" />
        <polygon points="215,71 223,75 215,79" fill="var(--accent)" />

        {/* Ephemeral header box */}
        <rect x="225" y="42" width="102" height="66" stroke="var(--border)" strokeWidth="1.2" fill="var(--card)" />
        <text x="235" y="64" fill="var(--foreground)" fontSize="8.5" fontFamily="var(--font-mono)">X-Provider-Key</text>
        <text x="235" y="80" fill="var(--muted-foreground)" fontSize="8" fontFamily="var(--font-mono)">0 disk writes</text>
        <text x="235" y="94" fill="var(--muted-foreground)" fontSize="8" fontFamily="var(--font-mono)">0 log lines</text>

        {/* Wire to provider */}
        <line x1="327" y1="75" x2="368" y2="75" stroke="var(--foreground)" strokeWidth="1.2" />
        <polygon points="368,71 376,75 368,79" fill="var(--foreground)" />

        {/* Provider node */}
        <rect x="378" y="34" width="72" height="82" fill="var(--foreground)" />
        <text x="390" y="68" fill="var(--background)" fontSize="8.5" fontFamily="var(--font-mono)">PROVIDER</text>
        <text x="390" y="84" fill="var(--lilac)" fontSize="8" fontFamily="var(--font-mono)">HTTPS:443</text>
      </svg>
    </div>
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
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 },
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
    <div className="border border-border bg-card">
      {/* Architectural instrument bar (no macOS traffic lights) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/45 px-4 py-2.5 min-[640px]:px-5">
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
      <div
        key={sceneKey}
        className="grid min-h-[380px] min-[860px]:grid-cols-[1.05fr_0.95fr]"
      >
        {/* Left: Chat session */}
        <div className="flex flex-col justify-between border-b border-border p-5 min-[640px]:p-7 min-[860px]:border-b-0 min-[860px]:border-r">
          <div className="space-y-5">
            <div className="flex items-center justify-between font-mono text-[0.6875rem] text-muted-foreground">
              <span>
                SESSION // {mode === "web" ? "WEB_SEARCH + NOTE_OPS" : mode === "notes" ? "NOTES_QA" : "PRACTICE_FSRS"}
              </span>
              <span className="inline-flex items-center gap-1.5 text-accent">
                <span className="size-1.5 bg-accent" aria-hidden />
                LIVE
              </span>
            </div>

            {mode !== "practice" ? (
              <>
                <div
                  className="landing-typeset ml-auto max-w-[88%] border border-accent/25 bg-[var(--chat-user)] px-4 py-3 text-[0.875rem] leading-snug text-foreground"
                  style={{ "--stagger": 0 } as CSSProperties}
                >
                  {mode === "web" ? subject.webPrompt : subject.notesPrompt}
                </div>

                <div
                  className="landing-typeset space-y-3.5 text-[0.9375rem] leading-relaxed text-foreground/90"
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

          <div className="mt-6 flex items-center justify-between border-t border-border pt-3.5 font-mono text-[0.75rem]">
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
        <div className="bg-[var(--note-paper)] p-5 min-[640px]:p-7">
          {mode === "practice" ? (
            <div className="flex h-full flex-col justify-between">
              <div className="flex items-center justify-between font-mono text-[0.6875rem]">
                <span className="text-muted-foreground">FLASHCARD // {subject.pageTitle.toUpperCase()}</span>
                <span className="text-accent">
                  {rated ? `NEXT_DUE: ${rated}` : "DUE_NOW"}
                </span>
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
                    flipped ? "text-[0.9375rem] text-foreground" : "font-serif text-[1.375rem] leading-snug text-foreground"
                  }`}
                >
                  {flipped ? subject.cardBack : subject.cardFront}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[0.75rem] text-accent">
                  <RotateCw className="size-3.5 transition-transform duration-200 group-hover:rotate-45" aria-hidden />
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
              <h3 className="landing-typeset mt-4 font-serif text-[1.75rem] font-normal leading-tight tracking-[-0.025em] text-foreground">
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

const FLOW_CELLS = [
  {
    code: "01_ CAPTURE",
    title: "Every answer typesets itself.",
    body: "Web mode streams the explanation on the left, then validates and merges structured blocks—headings, lists, code, KaTeX math—straight into your notebook.",
    spec: "BlockNote · Autosave · Instant undo",
    art: "/art/chapter-capture.webp",
    alt: "Stacked cotton index cards, open notebook, and lilac translucent ribbon",
  },
  {
    code: "02_ RETRIEVE",
    title: "Query your own notebook.",
    body: "Notes mode searches only your project's Postgres tsvector index. Pure grounded Q&A with strict read-only guarantees—zero silent overwrites.",
    spec: "Postgres tsvector · Project-scoped · Read-only",
    art: "/art/chapter-retrieve.webp",
    alt: "Clear optical glass cylinder refracting lilac light onto stacked archival paper",
  },
  {
    code: "03_ RETAIN",
    title: "Recall scheduled by FSRS.",
    body: "Practice mode quizzes you from your notes without modifying them. Flashcards deduplicate by topic and run server-side FSRS spaced repetition.",
    spec: "Server FSRS · Topic dedupe · Zero bloat",
    art: "/art/chapter-retain.webp",
    alt: "Fanned cotton flashcards with a pale lilac card in the center",
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState("hero");

  // Hacktron-style real keyboard shortcuts: [S] Sign in, [G] Get started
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

  // CuspAI-style scroll-tracking left index rail
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const sections = RAIL_ITEMS.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActiveSection(visible.target.id);
      },
      { root, threshold: [0.2, 0.5] },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  return (
    <div ref={scrollRef} className="relative h-full overflow-y-auto scroll-smooth bg-background text-foreground">
      {/* CuspAI-inspired sticky left mono index rail (wide screens only) */}
      <aside
        aria-label="Page sections"
        className="fixed left-5 top-1/2 z-30 hidden -translate-y-1/2 flex-col gap-1.5 min-[1380px]:flex"
      >
        {RAIL_ITEMS.map((item) => {
          const active = activeSection === item.id;
          return (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`px-2 py-0.5 font-mono text-[0.6875rem] tracking-[0.04em] transition-colors duration-150 ${
                active
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </a>
          );
        })}
      </aside>

      {/* Mistral-inspired celled structural top bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1240px] items-stretch justify-between border-x border-border">
          <div className="flex items-stretch">
            <Link
              to="/"
              className="flex items-center gap-2.5 border-r border-border px-5 py-3.5 text-[0.9375rem] font-bold tracking-[-0.03em]"
            >
              <BrandMark />
              <span>tidyai</span>
            </Link>
            <nav aria-label="Primary" className="hidden items-stretch min-[760px]:flex">
              {[
                { href: "#stage", label: "Workspace" },
                { href: "#flow", label: "Workflow" },
                { href: "#vault", label: "BYOK Vault" },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="flex items-center border-r border-border px-5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex items-stretch">
            <Link
              to="/login"
              className="flex items-center gap-1.5 border-l border-border px-4 text-[0.8125rem] font-medium text-foreground transition-colors hover:bg-secondary/50 min-[640px]:px-5"
            >
              <span>Sign in</span>
              <span className="hidden font-mono text-[0.6875rem] text-muted-foreground min-[640px]:inline">
                [S]
              </span>
            </Link>
            <Link
              to="/signup"
              className="flex items-center gap-2 bg-foreground px-5 text-[0.8125rem] font-medium text-background transition-opacity hover:opacity-90 min-[640px]:px-6"
            >
              <span>Start free</span>
              <span className="hidden font-mono text-[0.6875rem] opacity-70 min-[640px]:inline">[G]</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] border-x border-border">
        {/* Band 01: Architectural Hero (Mistral geometry + Hacktron blueprint + Fortino tight grotesque) */}
        <section
          id="hero"
          className="relative overflow-hidden border-b border-border px-6 pb-20 pt-14 min-[760px]:px-12 min-[960px]:pb-24 min-[960px]:pt-20"
        >
          <GridNodes position="bottom" />

          {/* Mistral-inspired stepped geometric blocks anchored to bottom-left */}
          <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 hidden items-end min-[760px]:flex">
            <div className="flex flex-col">
              <div className="size-10 bg-secondary" />
              <div className="size-10 bg-accent" />
            </div>
            <div className="size-10 bg-[var(--lilac)]" />
            <div className="size-5 bg-foreground" />
          </div>

          {/* Stepped geometric blocks + rotated diamond anchored to bottom-right */}
          <div aria-hidden className="pointer-events-none absolute bottom-0 right-0 hidden items-end min-[900px]:flex">
            <div className="mb-2 mr-2 size-8 rotate-45 bg-[var(--lilac)]" />
            <div className="size-10 bg-foreground" />
            <div className="flex flex-col items-center">
              <div className="mb-1.5 size-8 rotate-45 bg-accent" />
              <div className="size-12 bg-secondary" />
              <div className="size-12 bg-accent" />
            </div>
          </div>

          <div className="relative z-10 grid items-end gap-8 min-[900px]:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <div>
              <div className="inline-flex items-center gap-2 border border-border bg-card/90 px-3 py-1 font-mono text-[0.6875rem] text-muted-foreground">
                <span className="size-1.5 bg-accent" aria-hidden />
                <span>BYOK STUDY WORKSPACE // POSTGRES BLOCK TREE</span>
              </div>

              <h1 className="mt-6 font-sans text-[clamp(2.85rem,6vw,4.9rem)] font-bold leading-[0.95] tracking-[-0.045em] text-foreground">
                Chat fades.
                <br />
                Structured
                <InlineBlockGlyph />
                notes stay.
              </h1>
            </div>

            <div className="flex flex-col items-start min-[900px]:pb-1">
              <p className="max-w-[44ch] text-[1rem] leading-[1.6] text-muted-foreground min-[760px]:text-[1.0625rem]">
                Every study conversation updates an editable block notebook beside you—then turns your pages into FSRS spaced-repetition drills on your own API key.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2.5 bg-accent px-6 py-3 text-[0.9375rem] font-semibold text-accent-foreground transition-opacity hover:opacity-92"
                >
                  <span>Start studying</span>
                  <ArrowUpRight className="size-4" aria-hidden />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 border border-border bg-card px-6 py-3 text-[0.9375rem] font-medium text-foreground transition-colors hover:border-foreground"
                >
                  <span>Sign in</span>
                  <span className="font-mono text-[0.75rem] text-muted-foreground">[S]</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="relative z-10">
            <HeroBlueprint />
          </div>
        </section>

        {/* Band 02: Interactive 3-Mode Workspace Stage */}
        <section id="stage" className="relative border-b border-border px-6 py-20 min-[760px]:px-12 min-[960px]:py-28">
          <GridNodes position="bottom" />
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[0.75rem] text-accent">02_ INTERACTIVE_STAGE</p>
              <h2 className="mt-2 font-sans text-[clamp(1.75rem,3.4vw,2.625rem)] font-bold leading-[1.06] tracking-[-0.035em]">
                One toggle. Three study modes.
              </h2>
            </div>
            <p className="max-w-[38ch] text-[0.875rem] leading-relaxed text-muted-foreground">
              Switch subjects or toggle <strong className="font-semibold text-foreground">Notes / Web / Practice</strong> below to see how tidyai handles each turn.
            </p>
          </div>

          <InteractiveStage />
        </section>

        {/* Band 03: 3-Column Hairline Architectural Workflow Ledger (Fortino x Mistral) */}
        <section id="flow" aria-labelledby="flow-heading" className="landing-band relative border-b border-border">
          <GridNodes position="bottom" />
          <div className="border-b border-border px-6 py-14 min-[760px]:px-12 min-[960px]:py-20">
            <p className="font-mono text-[0.75rem] text-accent">03_ WORKFLOW_ARCHITECTURE</p>
            <h2
              id="flow-heading"
              className="mt-2 max-w-[20ch] font-sans text-[clamp(1.85rem,3.8vw,3rem)] font-bold leading-[1.02] tracking-[-0.04em]"
            >
              Built for durable understanding, not chat transcripts.
            </h2>
          </div>

          <Reveal>
            <div className="grid divide-y divide-border min-[900px]:grid-cols-3 min-[900px]:divide-x min-[900px]:divide-y-0">
              {FLOW_CELLS.map((cell) => (
                <article key={cell.code} className="flex flex-col justify-between p-6 min-[760px]:p-8">
                  <div>
                    <div className="flex items-center justify-between font-mono text-[0.75rem]">
                      <span className="text-accent">{cell.code}</span>
                      <span className="size-2 bg-foreground" aria-hidden />
                    </div>

                    <div className="relative mt-5 aspect-[4/3] overflow-hidden border border-border bg-secondary/40">
                      <img
                        src={cell.art}
                        alt={cell.alt}
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                      />
                    </div>

                    <h3 className="mt-6 font-sans text-[1.375rem] font-bold leading-[1.15] tracking-[-0.03em] text-foreground">
                      {cell.title}
                    </h3>
                    <p className="mt-3 text-[0.9375rem] leading-[1.6] text-muted-foreground">
                      {cell.body}
                    </p>
                  </div>

                  <p className="mt-8 border-t border-border pt-4 font-mono text-[0.75rem] text-muted-foreground">
                    {cell.spec}
                  </p>
                </article>
              ))}
            </div>
          </Reveal>
        </section>

        {/* Band 04: BYOK Vault Technical Split */}
        <section id="vault" aria-labelledby="vault-heading" className="landing-band relative border-b border-border">
          <GridNodes position="bottom" />
          <Reveal>
            <div className="grid divide-y divide-border min-[900px]:grid-cols-12 min-[900px]:divide-x min-[900px]:divide-y-0">
              <div className="p-6 min-[760px]:p-12 min-[900px]:col-span-6">
                <p className="font-mono text-[0.75rem] text-accent">04_ ZERO_TRUST_KEYS</p>
                <h2
                  id="vault-heading"
                  className="mt-2 font-sans text-[clamp(1.85rem,3.4vw,2.75rem)] font-bold leading-[1.04] tracking-[-0.04em]"
                >
                  Bring your own key. Keep your own margin.
                </h2>
                <p className="mt-4 max-w-[46ch] text-[0.9375rem] leading-[1.65] text-muted-foreground">
                  Plug in OpenAI, Gemini, Groq, OpenRouter, or any HTTPS OpenAI-compatible host. Keys live in a non-extractable browser WebCrypto vault and never touch our database.
                </p>

                <div className="mt-6 flex flex-wrap gap-1.5">
                  {["OPENAI", "GEMINI", "GROQ", "OPENROUTER", "CUSTOM_HTTPS"].map((p) => (
                    <span
                      key={p}
                      className="border border-border bg-card px-2.5 py-1 font-mono text-[0.6875rem] text-foreground"
                    >
                      {p}
                    </span>
                  ))}
                </div>

                <VaultSchematic />
              </div>

              <div className="flex flex-col justify-between p-6 min-[760px]:p-12 min-[900px]:col-span-6">
                <dl className="divide-y divide-border border-y border-border">
                  {[
                    {
                      k: "KEY_VAULT",
                      v: "Non-extractable CryptoKey in IndexedDB; AES-GCM ciphertext in localStorage. Sent only in X-Provider-Key, never in JSON bodies.",
                    },
                    {
                      k: "EGRESS_POLICY",
                      v: "Hosted mode enforces HTTPS, DNS-pinned public IP egress, and zero redirects—blocking SSRF and credential leaks by construction.",
                    },
                    {
                      k: "DATA_MODEL",
                      v: "Typed block trees stored in Postgres with full-text search. Edit freely in BlockNote with debounced autosave and instant undo.",
                    },
                    {
                      k: "COST_MODEL",
                      v: "Free workspace with no token resale or seat paywalls. Pay your chosen model provider directly at raw API rates.",
                    },
                  ].map((row) => (
                    <div key={row.k} className="grid gap-2 py-5 min-[560px]:grid-cols-[136px_1fr] min-[560px]:gap-5">
                      <dt className="font-mono text-[0.75rem] font-medium text-accent">{row.k}</dt>
                      <dd className="text-[0.875rem] leading-relaxed text-foreground/90">{row.v}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-8 flex items-center justify-between border border-border bg-secondary/45 px-4 py-3 font-mono text-[0.75rem]">
                  <span className="text-muted-foreground">SELF_HOST_READY</span>
                  <span className="text-foreground">1 DOCKER CONTAINER + POSTGRES</span>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* Band 05: Geometric Architectural Closer */}
        <section
          id="start"
          className="landing-band relative overflow-hidden px-6 py-24 min-[760px]:px-12 min-[960px]:py-32"
        >
          {/* Left stepped geometry */}
          <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 hidden items-end min-[900px]:flex">
            <div className="size-12 bg-foreground" />
            <div className="size-12 bg-accent" />
            <div className="size-6 bg-[var(--lilac)]" />
          </div>

          {/* Right stepped geometry */}
          <div aria-hidden className="pointer-events-none absolute bottom-0 right-0 hidden items-end min-[900px]:flex">
            <div className="size-8 bg-secondary" />
            <div className="size-12 bg-[var(--lilac)]" />
            <div className="size-12 bg-foreground" />
          </div>

          <Reveal>
            <div className="relative z-10 mx-auto max-w-[660px] text-center">
              <p className="font-mono text-[0.75rem] text-accent">05_ GET_STARTED</p>
              <h2 className="mt-4 font-sans text-[clamp(2.25rem,5vw,4rem)] font-bold leading-[0.98] tracking-[-0.045em] text-foreground">
                Open a subject.
                <br />
                Leave with a notebook.
              </h2>
              <p className="mx-auto mt-5 max-w-[44ch] text-[1rem] leading-relaxed text-muted-foreground">
                Create an account, connect your provider key, and turn your next study session into permanent notes.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-2 bg-foreground px-7 py-3.5 text-[0.9375rem] font-semibold text-background transition-opacity hover:opacity-90"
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
            </div>
          </Reveal>
        </section>
      </main>

      {/* Hairline-celled footer */}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 border-x border-border px-6 py-6 text-[0.8125rem] text-muted-foreground min-[760px]:px-12">
          <span className="flex items-center gap-2 font-bold text-foreground">
            <BrandMark />
            tidyai
          </span>
          <div className="flex flex-wrap items-center gap-6 font-mono text-[0.75rem]">
            <a href="#stage" className="transition-colors hover:text-foreground">WORKSPACE</a>
            <a href="#flow" className="transition-colors hover:text-foreground">WORKFLOW</a>
            <a href="#vault" className="transition-colors hover:text-foreground">VAULT</a>
            <Link to="/login" className="transition-colors hover:text-foreground">SIGN_IN</Link>
            <Link to="/signup" className="transition-colors hover:text-foreground">SIGN_UP</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
