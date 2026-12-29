import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * The last-resort safety net (spec section 30/48, production hardening)
 * -- catches a render crash that happens OUTSIDE react-router's own
 * per-route error boundaries (RouteError, wired as `errorElement` on
 * every route), e.g. a bug in a provider that wraps <RouterProvider>
 * itself (see App.tsx). React Router's errorElement only catches errors
 * thrown while rendering a matched route's own element tree; anything
 * above that needs a real class-component boundary, since React has no
 * hook-based equivalent. Never a stack trace on screen, same rule as
 * every other error surface in this app.
 */
export class RootErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) console.error(error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-center">
          <h1 className="text-lg font-semibold text-slate-900">Something went wrong</h1>
          <p className="max-w-sm text-sm text-slate-500">
            The application hit an unexpected error and couldn't recover on its own. Reloading usually fixes this.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-1 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
