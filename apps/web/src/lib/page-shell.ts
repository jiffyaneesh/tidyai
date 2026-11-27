/** Layout density from the workspace preview: tight type, soft paper cards. */
export const pageShell = {
  title: "font-serif text-[1.35rem] font-normal leading-tight tracking-[-0.03em]",
  subtitle: "text-[0.79rem] leading-relaxed text-muted-foreground",
  bodyText: "text-[0.8125rem] leading-relaxed",
  controlInput: "h-10 rounded-lg text-[0.79rem]",
  controlButton: "h-9 rounded-lg text-[0.79rem]",
  section: "rounded-[13px] border border-border/80 bg-card p-6 shadow-subtle",
  headerIconButton: "size-8 rounded-lg",
};

export const chatBubble = {
  user: "ml-auto max-w-[min(100%,22rem)] rounded-[11px] border-0 bg-chat-user px-4 py-3 text-[0.8125rem] leading-relaxed shadow-none",
  // Wider than the user bubble so display math and GFM tables can breathe.
  assistant: "relative mr-auto max-w-[min(100%,40rem)] border-0 bg-transparent py-1 pl-7 text-[0.8125rem] leading-relaxed shadow-none",
};
