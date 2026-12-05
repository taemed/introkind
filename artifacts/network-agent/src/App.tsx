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
import { DocumentMetadata } from "@/components/document-metadata";
import { ProductActivityTracker } from "@/components/product-activity-tracker";
import { OrbitMark } from "@/components/bits";
import { useWorkspace } from "@/lib/orbit";
import Landing from "@/pages/landing";
import { SignInPage, SignUpPage } from "@/pages/auth";
import Dashboard from "@/pages/dashboard";
import Onboarding from "@/pages/onboarding";
import Campaigns from "@/pages/campaigns";
import CampaignDetail from "@/pages/campaign-detail";
import People from "@/pages/people";
import Network from "@/pages/network";
import Approvals from "@/pages/approvals";
import InboxPage from "@/pages/inbox";
import Connections from "@/pages/connections";
import Settings from "@/pages/settings";
import Admin from "@/pages/admin";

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
    colorPrimary: "#176b59",
    colorForeground: "#173c3a",
    colorMutedForeground: "#58736b",
    colorDanger: "hsl(2 68% 47%)",
    colorBackground: "#fbfcf7",
    colorInput: "#f3f5ed",
    colorInputForeground: "#173c3a",
    colorNeutral: "#173c3a",
    fontFamily: "'DM Sans', ui-sans-serif, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-card border border-border rounded-2xl w-[440px] max-w-full overflow-hidden shadow-xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "font-display !font-medium !text-3xl text-foreground",
    headerSubtitle: "text-muted-foreground",
    socialButtonsBlockButtonText: "text-foreground font-medium",
    formFieldLabel: "text-foreground font-medium",
    footerActionLink: "text-primary font-medium",
    footerActionText: "text-muted-foreground",
    dividerText: "text-muted-foreground",
    identityPreviewEditButton: "text-primary",
    formFieldSuccessText: "text-[hsl(158_32%_32%)]",
    alertText: "text-foreground",
    logoBox: "h-12 justify-center",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border border-border bg-card",
    formButtonPrimary: "bg-primary text-white shadow-none",
    formFieldInput: "bg-background border border-input text-foreground",
    footerAction: "justify-center",
    dividerLine: "bg-border",
    alert: "bg-[hsl(2_68%_47%/0.06)] border border-[hsl(2_68%_47%/0.25)]",
    otpCodeFieldInput: "border border-input text-foreground",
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
        <Route path="/network">{() => <Private><Network /></Private>}</Route>
        <Route path="/approvals">{() => <Private><Approvals /></Private>}</Route>
        <Route path="/inbox">{() => <Private><InboxPage /></Private>}</Route>
        <Route path="/connections">{() => <Private><Connections /></Private>}</Route>
        <Route path="/settings">{() => <Private><Settings /></Private>}</Route>
        <Route path="/admin">{() => <Private bare><Admin /></Private>}</Route>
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
        signIn: { start: { title: "Welcome back to Introkind", subtitle: "Your conversations are where you left them" } },
        signUp: { start: { title: "Start with Introkind", subtitle: "One goal is all you need to begin" } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <DocumentMetadata />
          <ProductActivityTracker />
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
