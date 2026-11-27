import { type ComponentProps } from "react";
import { Streamdown } from "streamdown";
import { createMathPlugin } from "@streamdown/math";
import "katex/dist/katex.min.css";
import "streamdown/styles.css";

// STUDY_SYSTEM asks for $inline$ and $$display$$. Streamdown's default math
// plugin leaves single-dollar off, so formulas stayed as raw text.
const chatMath = createMathPlugin({
  singleDollarTextMath: true,
  errorColor: "var(--muted-foreground)",
});

// A rendered remote image is a request the reader never chose: a prompt-injected
// reply could put note text in its URL. Images stay links until clicked.
function ChatImage({ src, alt }: ComponentProps<"img">) {
  const label = alt?.trim() || "image";
  if (typeof src !== "string" || !/^https?:\/\//i.test(src)) {
    return <span className="text-muted-foreground">[{label}]</span>;
  }
  return (
    <a href={src} target="_blank" rel="noopener noreferrer">
      [{label}]
    </a>
  );
}

const chatComponents = { img: ChatImage };

const streamAnimate = {
  animation: "blurIn" as const,
  sep: "word" as const,
  duration: 160,
  stagger: 10,
  easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  maxBacklogMs: 280,
};

type Props = {
  children: string;
  /** Live token stream: word cascade + caret. Finished messages stay static. */
  streaming?: boolean;
};

/** One Streamdown surface for finished and live assistant turns. */
export function ChatMarkdown({ children, streaming = false }: Props) {
  return (
    <div className="chat-md">
      <Streamdown
        plugins={{ math: chatMath }}
        components={chatComponents}
        isAnimating={streaming}
        animated={streaming ? streamAnimate : false}
        caret={streaming ? "block" : undefined}
        className="chat-md-body"
      >
        {children}
      </Streamdown>
    </div>
  );
}
