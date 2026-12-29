import { LoaderCircle } from "lucide-react";

export default function AdminLoading() {
  return (
    <main className="grid min-h-screen place-content-center p-8">
      <LoaderCircle className="size-30 animate-spin stroke-1 text-accent-foreground" />
    </main>
  );
}
