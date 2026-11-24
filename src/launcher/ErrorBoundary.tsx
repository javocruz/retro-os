import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Catches a crash in one part of the launcher (a machine, a panel) so the rest stays usable (roadmap 8.4).
 * React only supports this as a class component. It is reset through `resetKey` rather than a React `key`,
 * because remounting the stage would throw the visitor out of full screen on every era switch.
 */
export class ErrorBoundary extends Component<
  {
    children: ReactNode;
    label: string;
    /** When this changes (e.g. another system is chosen), a shown error is cleared without remounting. */
    resetKey: string;
    /** Text of the recovery button. */
    action: string;
    onReset(): void;
  },
  { error: Error | undefined }
> {
  state: { error: Error | undefined } = { error: undefined };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: undefined });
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
        <p>The rest of RetroOS still works; you can pick another era on the timeline.</p>
        <button type="button" className="power" onClick={this.reset}>
          {this.props.action}
        </button>
      </div>
    );
  }
}
