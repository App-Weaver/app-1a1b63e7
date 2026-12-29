import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { isNeonAuthConfigured } from "@/lib/auth/server";

function safeRedirect(value: string | string[] | undefined) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

export default async function AuthPage({ searchParams }: PageProps<"/auth">) {
  const params = await searchParams;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-[#120E0C] p-6 text-[#FAF5EE]">
      <div className="text-center">
        <p className="text-3xl" aria-hidden="true">
          🏮
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-amber-50">Ember &amp; Umami</h1>
        <p className="mt-1 text-sm text-[#C8B6A6]">
          Sign in to sync your recipe book, chapter progress, and leaderboard rank across devices.
        </p>
      </div>
      <AuthForm
        configured={isNeonAuthConfigured()}
        initialMode={params.mode === "sign-up" ? "sign-up" : "sign-in"}
        redirectTo={safeRedirect(params.redirect)}
      />
      <Link
        href="/"
        className="text-sm font-medium text-amber-300 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-amber-400"
      >
        ← Back to the kitchen (play as guest)
      </Link>
    </main>
  );
}
