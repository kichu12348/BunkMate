import { darkTheme, lightTheme } from "@bunkmate/core/theme";
import {
  bootThemeScript,
  initializeWebTheme,
  paletteCss,
} from "../client/theme";
import {
  createRootRoute,
  HeadContent,
  Link,
  Outlet,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { AppProvider, useApp } from "../client/app-state";
import { Login } from "../screens/Login";
import {
  ActionButton,
  Icon,
  Notice,
  Spinner,
  textButtonClasses,
  type IconName,
} from "../components/Ui";
import stylesheet from "../styles.css?url";

const tabs = [
  { to: "/", label: "Home", icon: "home", outline: "home-outline" },
  {
    to: "/alerts",
    label: "Alerts",
    icon: "notifications",
    outline: "notifications-outline",
  },
  {
    to: "/surveys",
    label: "Surveys",
    icon: "document-text",
    outline: "document-text-outline",
  },
  {
    to: "/report",
    label: "Report",
    icon: "calendar",
    outline: "calendar-outline",
  },
  { to: "/settings", label: "Settings", icon: "cog", outline: "cog-outline" },
] as const satisfies readonly {
  to: string;
  label: string;
  icon: IconName;
  outline: IconName;
}[];

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      { title: "BunkMate" },
      {
        name: "description",
        content: "Track your attendance and stay above 75%.",
      },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "BunkMate" },
      {
        name: "theme-color",
        content: lightTheme.background,
        media: "(prefers-color-scheme: light)",
      },
      {
        name: "theme-color",
        content: darkTheme.background,
        media: "(prefers-color-scheme: dark)",
      },
    ],
    links: [
      { rel: "stylesheet", href: stylesheet },
      { rel: "manifest", href: "/manifest.webmanifest" },
      {
        rel: "icon",
        href: "/favicon-light.png",
        type: "image/png",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "icon",
        href: "/favicon-dark.png",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        rel: "apple-touch-icon",
        href: "/icons/apple-touch-icon.png",
      },
      {
        rel: "apple-touch-icon",
        href: "/icons/apple-touch-icon-light.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "apple-touch-icon",
        href: "/icons/apple-touch-icon-dark.png",
        media: "(prefers-color-scheme: dark)",
      },
    ],
  }),
  shellComponent: Document,
  component: Root,
  notFoundComponent: () => (
    <main className="center-state">
      <p>This page could not be found.</p>
      <Link className={textButtonClasses()} to="/">
        Back to Home
      </Link>
    </main>
  ),
});

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootThemeScript }} />
        <style>{paletteCss}</style>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function Root() {
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      // Register after hydration so boot remains independent of service worker state.
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return initializeWebTheme();
  }, []);
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

function AppShell() {
  const { profile, sessionError, retrySession } = useApp();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  useEffect(() => {
    if (
      !import.meta.env.PROD ||
      !profile ||
      !navigator.onLine ||
      !("serviceWorker" in navigator)
    )
      return;
    // Save the public HTML shell for a route opened via client-side navigation.
    const controller = navigator.serviceWorker.controller;
    controller?.postMessage({ type: "cache-page", pathname });
  }, [profile, pathname]);

  if (sessionError && profile === undefined)
    return (
      <main className="center-state">
        <Notice error>{sessionError}</Notice>
        <ActionButton
          type="button"
          className="center-state-action"
          onClick={() => void retrySession()}
        >
          Try again
        </ActionButton>
      </main>
    );
  if (profile === undefined)
    return (
      <main className="center-state" aria-busy="true">
        <Spinner />
        <span className="sr-only">Opening BunkMate</span>
      </main>
    );
  if (!profile) return <Login />;

  const showTabs = tabs.some((tab) => tab.to === pathname);
  return (
    <div className={"app" + (showTabs ? " app-with-tabs" : "")}>
      <Outlet />
      {showTabs && (
        <nav className="tab-bar" aria-label="Main navigation">
          {tabs.map((tab) => (
            <Link
              key={tab.to}
              to={tab.to}
              aria-label={tab.label}
              activeOptions={{ exact: true }}
              className="tab-link"
            >
              <Icon
                name={tab.to === pathname ? tab.icon : tab.outline}
                size={24}
              />
              <span className="tab-label">{tab.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
