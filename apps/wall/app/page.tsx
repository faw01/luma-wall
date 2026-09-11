import { redirect } from "next/navigation";
import { Board } from "@/board/board";
import { hasSession } from "@/server/auth/session";
export default async function Home() {
  if (!(await hasSession())) {
    redirect("/login");
  }
  return <Board />;
}
