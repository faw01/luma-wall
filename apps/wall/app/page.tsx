import { redirect } from "next/navigation";
import { Board } from "@/board/board";
import { ConvexClientProvider } from "@/board/convex-provider";
import { hasSession } from "@/server/auth/session";
export default async function Home() {
  if (!(await hasSession())) {
    redirect("/login");
  }
  // Read on the server and handed to the client as a prop. It must never be a
  // NEXT_PUBLIC_* variable: that would inline it into the static bundle, which
  // is served to unauthenticated visitors too, and the whole point of the
  // token is that only someone past the wall password holds it.
  const token = process.env.WALL_VIEW_TOKEN ?? "";
  return (
    <ConvexClientProvider>
      <Board token={token} />
    </ConvexClientProvider>
  );
}
