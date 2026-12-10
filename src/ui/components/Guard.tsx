/**
 * Error boundary for one panel. A panel that throws while rendering is logged
 * (Settings > Diagnostics) and drops out instead of leaving its parent screen
 * half-updated, which on the Mine stopped the tap feedback for good. It tries
 * again after `retryMs`, since most of these come from one bad frame of state.
 */
import { Component, type ComponentChildren } from 'preact';
import { describeError, logDiag } from '../diagnostics';

interface GuardProps {
  /** Shown in the log. */
  name: string;
  children: ComponentChildren;
  retryMs?: number;
}

export class Guard extends Component<GuardProps, { failed: boolean }> {
  override state = { failed: false };
  private timer: ReturnType<typeof setTimeout> | null = null;

  override componentDidCatch(error: unknown) {
    logDiag('render', `${this.props.name}: ${describeError(error)}`);
    this.setState({ failed: true });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.setState({ failed: false });
    }, this.props.retryMs ?? 2000);
  }

  override componentWillUnmount() {
    if (this.timer) clearTimeout(this.timer);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
