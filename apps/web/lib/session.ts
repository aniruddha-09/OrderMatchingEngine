import { getServerSession } from "next-auth";
import { authOptions } from "./auth";

export async function requireUserId(): Promise<string> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) {
    throw new Error("UNAUTHENTICATED");
  }
  return id;
}
