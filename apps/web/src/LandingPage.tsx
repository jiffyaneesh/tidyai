import { Link } from "react-router";
import { ArrowRight, BookOpen, Globe, KeyRound, Layers, Sparkles } from "lucide-react";

function WorkspacePreview() {
  return (
    <div
      aria-label="tidyai workspace preview"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-lg)]"
    >
      <div className="flex items-center justify-between border-b border-border bg-secondary/50 px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-0.5 text-[0.6875rem] font-medium">
          <span className="rounded-full px-2.5 py-0.5 text-muted-foreground">Notes</span>
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-accent-foreground">Web</span>
          <span className="rounded-full px-2.5 py-0.5 text-muted-foreground">Practice</span>
        </div>
        <span className="font-mono text-[0.625rem] uppercase tracking-[0.12em] text-muted-foreground">
          Mechanics
        </span>
      </div>

      <div className="grid min-[640px]:grid-cols-[1.05fr_0.95fr]">
        {/* Chat pane */}
        <div className="flex flex-col gap-3 border-b border-border p-4 min-[640px]:border-b-0 min-[640px]:border-r">
          <p className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
            Session 4 · Chat
          </p>
          <div className="ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-[var(--chat-user)] px-3.5 py-2 text-[0.8125rem] leading-snug text-foreground">
            Why does a longer wrench loosen a bolt more easily?
          </div>
          <div className="space-y-2 text-[0.8125rem] leading-relaxed text-foreground/90">
            <p>
              Torque scales with lever arm length: <span className="font-mono text-[0.75rem]">τ = r × F</span>.
              Doubling the wrench length doubles the turning moment for the same hand force.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[0.6875rem] font-medium text-accent">
              <Sparkles className="size-3" aria-hidden />
              Updated Torque page · +2 blocks
            </div>
          </div>
        </div>

        {/* Notes pane */}
        <div className="bg-[var(--note-paper)] p-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-muted-foreground">
              Notes · Block tree
            </p>
            <span className="font-mono text-[0.625rem] text-accent">Synced</span>
          </div>
          <h3 className="mt-2 font-serif text-[1.375rem] leading-tight tracking-[-0.025em] text-foreground">
            Torque
          </h3>
          <ul className="mt-3 space-y-2 text-[0.8125rem] leading-snug text-foreground/90">
            <li className="flex gap-2">
              <span aria-hidden className="mt-[0.42rem] size-1.5 shrink-0 rounded-full bg-accent" />
              <span>
                Rotational analog of force: <span className="font-mono text-[0.75rem]">τ = r × F</span> (N·m).
              </span>
            </li>
            <li className="flex gap-2">
              <span aria-hidden className="mt-[0.42rem] size-1.5 shrink-0 rounded-full bg-accent" />
              <span>Longer lever arm <span className="font-mono text-[0.75rem]">r</span> increases torque at constant force.</span>
            </li>
            <li className="flex gap-2">
              <span aria-hidden className="mt-[0.42rem] size-1.5 shrink-0 rounded-full bg-accent" />
              <span>Maximized when force acts perpendicular to the lever arm.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

const MODES = [
  {
    icon: Globe,
    name: "Web",
    tag: "Learn & capture",
    body: "Streams answers with live web search and writes structured blocks straight into your subject's notes.",
  },
  {
    icon: BookOpen,
    name: "Notes",
    tag: "Pure Q&A",
    body: "Searches your own pages via Postgres full-text search and answers strictly from what you already studied.",
  },
  {
    icon: Layers,
    name: "Practice",
    tag: "Recall & FSRS",
    body: "Quizzes you from your notes without overwriting them, and schedules flashcards with spaced repetition.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-full overflow-y-auto bg-background text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2 text-[0.9375rem] font-bold tracking-[-0.03em]">
          <span className="wordmark-dot" aria-hidden />
          <span>tidyai</span>
        </Link>
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link
            to="/login"
            className="rounded-lg px-3.5 py-2 text-[0.875rem] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            to="/signup"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 pb-20 pt-8 min-[900px]:pt-14">
        {/* Hero */}
        <section className="grid items-center gap-10 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] min-[900px]:gap-12">
          <div>
            <p className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.14em] text-accent">
              Study workspace · Bring your own key
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2.35rem,4.6vw,3.5rem)] leading-[1.04] tracking-[-0.035em] text-foreground">
              Every answer leaves a <em className="italic">note.</em>
            </h1>
            <p className="mt-4 max-w-[44ch] text-[1rem] leading-relaxed text-muted-foreground">
              Chat about a subject on the left while tidyai maintains a clean, editable block tree on the right — then quiz yourself from what you built.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-[0.9375rem] font-medium text-accent-foreground transition-opacity hover:opacity-92"
              >
                Start studying
                <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center rounded-xl border border-border bg-card px-5 py-2.5 text-[0.9375rem] font-medium text-foreground transition-colors hover:bg-secondary/60"
              >
                Sign in
              </Link>
            </div>
            <p className="mt-5 flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
              <KeyRound className="size-3.5 shrink-0 text-accent" aria-hidden />
              <span>OpenAI, Gemini, Groq, or any OpenAI-compatible host. Keys stay encrypted in your browser.</span>
            </p>
          </div>

          <WorkspacePreview />
        </section>

        {/* Three modes */}
        <section aria-labelledby="modes-heading" className="mt-20">
          <div className="flex flex-col gap-1">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-muted-foreground">
              Three modes, one toggle
            </p>
            <h2 id="modes-heading" className="font-serif text-[1.75rem] tracking-[-0.025em]">
              Built for how studying actually works.
            </h2>
          </div>
          <div className="mt-6 grid gap-4 min-[760px]:grid-cols-3">
            {MODES.map(({ icon: Icon, name, tag, body }) => (
              <div key={name} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="font-mono text-[0.625rem] uppercase tracking-[0.12em] text-muted-foreground">
                    {tag}
                  </span>
                </div>
                <h3 className="mt-4 text-[1rem] font-semibold tracking-[-0.015em]">{name}</h3>
                <p className="mt-1.5 text-[0.875rem] leading-relaxed text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* BYOK / Ownership strip */}
        <section className="mt-16 rounded-2xl border border-border bg-card p-6 min-[760px]:flex min-[760px]:items-center min-[760px]:justify-between min-[760px]:p-8">
          <div className="max-w-[54ch]">
            <h2 className="font-serif text-[1.5rem] leading-snug tracking-[-0.025em]">
              Your key, your notes, zero token markup.
            </h2>
            <p className="mt-2 text-[0.875rem] leading-relaxed text-muted-foreground">
              Provider keys live in a non-extractable WebCrypto vault in your browser and are never stored in our database. Notes are saved as typed blocks you can edit anytime.
            </p>
          </div>
          <div className="mt-5 shrink-0 min-[760px]:mt-0">
            <Link
              to="/signup"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-[0.875rem] font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              Create free account
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5 text-[0.8125rem] text-muted-foreground">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <span className="wordmark-dot" aria-hidden />
            tidyai
          </span>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-foreground">Sign in</Link>
            <Link to="/signup" className="hover:text-foreground">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
