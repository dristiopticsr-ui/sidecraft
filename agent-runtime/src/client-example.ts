import { AgentClient } from "agents/client";

type SessionResponse = {
  token: string;
  userId: string;
  expiresIn: number;
};

export async function connectBrevimoAgent(
  runtimeOrigin: string,
  supabaseAccessToken: string
): Promise<AgentClient> {
  const sessionResponse = await fetch(new URL("/session", runtimeOrigin), {
    method: "POST",
    headers: {
      Authorization: "Bearer " + supabaseAccessToken,
      "Content-Type": "application/json"
    }
  });

  if (!sessionResponse.ok) {
    throw new Error("Could not start a BREVIMO Agent session (" + sessionResponse.status + ").");
  }

  const session = await sessionResponse.json() as SessionResponse;
  const client = new AgentClient({
    agent: "BrevimoAgent",
    name: session.userId,
    host: runtimeOrigin,
    query: { session: session.token }
  });

  await client.ready;
  return client;
}