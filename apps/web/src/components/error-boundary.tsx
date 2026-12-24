import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  children: ReactNode;
  title?: string;
  compact?: boolean;
};

type State = {
  failed: boolean;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI error boundary caught:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const title = this.props.title ?? "Something went wrong";
    if (this.props.compact) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="max-w-xs text-xs text-muted-foreground">
            Your saved data is safe on the server. Reload this view to keep working.
          </p>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => this.setState({ failed: false })}>
              Try again
            </Button>
            <Button type="button" size="sm" onClick={() => window.location.reload()}>
              Reload page
            </Button>
          </div>
        </div>
      );
    }
    return (
      <div className="grid h-full place-items-center bg-background px-6 text-center" role="alert">
        <div className="max-w-sm space-y-3">
          <p className="font-serif text-2xl tracking-tight">{title}</p>
          <p className="text-sm text-muted-foreground">
            An unexpected display error occurred. Your saved notes and chats are unaffected.
          </p>
          <Button type="button" onClick={() => window.location.reload()}>
            Reload tidyai
          </Button>
        </div>
      </div>
    );
  }
}
