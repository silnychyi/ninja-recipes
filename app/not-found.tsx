import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-5xl">🍳</p>
      <h1 className="text-xl font-bold">Recipe not found</h1>
      <Link href="/" className="rounded-full bg-fg px-5 py-2.5 text-sm font-medium text-bg">
        Browse recipes
      </Link>
    </main>
  );
}
