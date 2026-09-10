import { redirect } from "next/navigation";
import { Board } from "@/board/Board";
import { hasSession } from "@/server/session";
export default async function Home() {
  if (!(await hasSession())) redirect("/login");
  return <Board />;
}
