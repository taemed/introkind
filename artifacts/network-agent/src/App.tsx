import { useEffect, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ClerkProvider, useAuth, useClerk } from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { Route, Switch, Redirect, useLocation, Router as WouterRouter } from "wouter";
import { ErrorBoundary } from "@/components/error-boundary";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Shell } from "@/components/shell";
import { OrbitMark } from "@/components/bits";
import { useWorkspace } from "@/lib/orbit";
import Landing from "@/pages/landing";
import { SignInPage, SignUpPage } from "@/pages/auth";
import Dashboard from "@/pages/dashboard";
import Onboarding from "@/pages/onboarding";
import Campaigns from "@/pages/campaigns";
import CampaignDetail from "@/pages/campaign-detail";
import People from "@/pages/people";
import Approvals from "@/pages/approvals";
import InboxPage from "@/pages/inbox";
import Connections from "@/pages/connections";
import Settings from "@/pages/settings";

const queryClient = new QueryClient();

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY in .env file");
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "hsl(16 84% 55%)",
    colorForeground: "hsl(232 38% 14%)",
    colorMutedForeground: "hsl(230 12% 40%)",
    colorDanger: "hsl(2 68% 47%)",
    colorBackground: "hsl(42 50% 98%)",
    colorInput: "hsl(42 38% 95%)",
    colorInputForeground: "hsl(232 38% 14%)",
    colorNeutral: "hsl(232 38% 14%)",
    fontFamily: "'Geist', ui-sans-serif, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[hsl(42_50%_98%)] border border-[hsl(36_24%_86%)] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-[0_20px_60px_-30px_hsl(232_40%_20%/0.35)]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "font-['Instrument_Serif'] !font-normal !text-3xl text-[hsl(232_38%_14%)]",
    headerSubtitle: "text-[hsl(230_12%_40%)]",
    socialButtonsBlockButtonText: "text-[hsl(232_38%_14%)] font-medium",
    formFieldLabel: "text-[hsl(232_38%_14%)] font-medium",
    footerActionLink: "text-[hsl(16_84%_50%)] font-medium",
    footerActionText: "text-[hsl(230_12%_40%)]",
    dividerText: "text-[hsl(230_12%_40%)]",
    identityPreviewEditButton: "text-[hsl(16_84%_50%)]",
    formFieldSuccessText: "text-[hsl(158_32%_32%)]",
    alertText: "text-[hsl(232_38%_14%)]",
    logoBox: "h-12 justify-center",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border border-[hsl(36_22%_84%)] bg-[hsl(42_50%_98%)]",
    formButtonPrimary: "bg-[hsl(16_84%_55%)] text-white shadow-none",
    formFieldInput: "bg-[hsl(42_38%_95%)] border border-[hsl(36_20%_80%)] text-[hsl(232_38%_14%)]",
    footerAction: "justify-center",
    dividerLine: "bg-[hsl(36_22%_84%)]",
    alert: "bg-[hsl(2_68%_47%/0.06)] border border-[hsl(2_68%_47%/0.25)]",
    otpCodeFieldInput: "border border-[hsl(36_20%_80%)] text-[hsl(232_38%_14%)]",
    formFieldRow: "gap-3",
    main: "gap-5",
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);
  return null;
}

function Splash() {
  return <div className="flex min-h-[100dvh] items-center justify-center text-primary"><OrbitMark className="h-12 w-12" /></div>;
}

function HomeRedirect() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <Splash />;
  if (isSignedIn) return <Redirect to="/dashboard" />;
  return <Landing />;
}

function OnboardingGate({ children }: { children: ReactNode }) {
  const { data } = useWorkspace();
  if (data && !data.profile.onboardingComplete) return <Redirect to="/onboarding" />;
  return <>{children}</>;
}

function Private({ children, bare }: { children: ReactNode; bare?: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <Splash />;
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  if (bare) return <>{children}</>;
  return <Shell><OnboardingGate><RoutedErrorBoundary>{children}</RoutedErrorBoundary></OnboardingGate></Shell>;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={HomeRedirect} />
        <Route path="/sign-in/*?" component={SignInPage} />
        <Route path="/sign-up/*?" component={SignUpPage} />
        <Route path="/onboarding">{() => <Private bare><Onboarding /></Private>}</Route>
        <Route path="/dashboard">{() => <Private><Dashboard /></Private>}</Route>
        <Route path="/campaigns">{() => <Private><Campaigns /></Private>}</Route>
        <Route path="/campaigns/:id">{() => <Private><CampaignDetail /></Private>}</Route>
        <Route path="/people">{() => <Private><People /></Private>}</Route>
        <Route path="/approvals">{() => <Private><Approvals /></Private>}</Route>
        <Route path="/inbox">{() => <Private><InboxPage /></Private>}</Route>
        <Route path="/connections">{() => <Private><Connections /></Private>}</Route>
        <Route path="/settings">{() => <Private><Settings /></Private>}</Route>
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Welcome back to Orbit", subtitle: "Your conversations are where you left them" } },
        signUp: { start: { title: "Start your orbit", subtitle: "One goal is all you need to begin" } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Router />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
