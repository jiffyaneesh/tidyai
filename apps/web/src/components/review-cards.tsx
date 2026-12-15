import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChatMarkdown } from "@/components/chat-markdown";
import { friendlyError } from "@/lib/errors";
import { listDueCards, reviewCard, type Flashcard } from "../api";
import { toast } from "sonner";

const RATINGS = [
  { value: 1, label: "Again" },
  { value: 2, label: "Hard" },
  { value: 3, label: "Good" },
  { value: 4, label: "Easy" },
] as const;

export function ReviewCards({
  projectId,
  open,
  onClose,
}: {
  projectId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !projectId) return;
    setLoading(true);
    setRevealed(false);
    setIndex(0);
    void listDueCards(projectId)
      .then((payload) => setCards(payload.cards))
      .catch((err) => toast.error(friendlyError(err, "Could not load cards.")))
      .finally(() => setLoading(false));
  }, [open, projectId]);

  const card = cards[index];

  async function rate(rating: number) {
    if (!card) return;
    try {
      await reviewCard(card.id, rating);
      const next = cards.filter((item) => item.id !== card.id);
      setCards(next);
      setRevealed(false);
      setIndex(0);
      if (!next.length) {
        toast.message("Deck clear for now.");
        onClose();
      }
    } catch (err) {
      toast.error(friendlyError(err, "Could not save the rating."));
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Review</DialogTitle>
          <DialogDescription>
            {loading ? "Loading…" : card ? `${cards.length} due` : "No cards due."}
          </DialogDescription>
        </DialogHeader>
        {card ? (
          <div className="grid gap-4">
            <div className="chat-md rounded-lg border border-border bg-card px-4 py-3">
              <ChatMarkdown>{card.front}</ChatMarkdown>
            </div>
            {revealed ? (
              <>
                <div className="chat-md rounded-lg border border-border bg-note-paper px-4 py-3">
                  <ChatMarkdown>{card.back}</ChatMarkdown>
                </div>
                <div className="flex flex-wrap gap-2">
                  {RATINGS.map((item) => (
                    <Button key={item.value} type="button" variant="outline" size="sm" onClick={() => void rate(item.value)}>
                      {item.label}
                    </Button>
                  ))}
                </div>
              </>
            ) : (
              <Button type="button" onClick={() => setRevealed(true)}>
                Show answer
              </Button>
            )}
          </div>
        ) : (
          !loading && (
            <p className="text-[0.79rem] text-muted-foreground">
              Study in Web mode to create cards from answers. Due cards show here.
            </p>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
