import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Catches a crash in one part of the launcher (a machine, a panel) so the rest stays usable (roadmap 8.4).
 * React only supports this as a class component.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; label: string; onReset(): void },
  { error: Error | undefined }
> {
  state: { error: Error | undefined } = { error: undefined };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`${this.props.label} crashed`, error, info.componentStack);
  }

  reset = () => {
    this.setState({ error: undefined });
    this.props.onReset();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <p className="crash-title">Something went wrong in {this.props.label}.</p>
        <p>The rest of RetroOS still works.</p>
        <button type="button" className="power" onClick={this.reset}>
          Back to the launcher
        </button>
      </div>
    );
  }
}
