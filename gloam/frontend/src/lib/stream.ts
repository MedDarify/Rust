import type { Piece } from "@/gen/views";
import type { Problem } from "./problem";

/** Cuts a stream of text into pieces. A piece can arrive in several parts, or several at once. */
export function reader(onPiece: (piece: Piece) => void) {
  let rest = "";
  return (text: string) => {
    rest += text;
    const lines = rest.split("\n\n");
    rest = lines.pop() ?? "";
    for (const line of lines) if (line.startsWith("data: ")) onPiece(JSON.parse(line.slice(6)) as Piece);
  };
}

/** Sends a question and hands out the answer piece by piece. Throws a Problem when the server says no. */
export async function streamAnswer(path: string, body: unknown, signal: AbortSignal, onPiece: (piece: Piece) => void) {
  const lost: Problem = { status: 0, message: "The connection to the server is gone. What was written is saved in the chat." };
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (signal.aborted) throw e;
    throw { status: 0, message: "No connection to the server. Check your network and try again." } satisfies Problem;
  }
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => null)) as { message?: string; field?: string } | null;
    throw { status: res.status, message: data?.message ?? "The server is not answering right now. Try again in a moment.", ...(data?.field && { field: data.field }) } satisfies Problem;
  }
  const decode = new TextDecoder();
  const read = reader(onPiece);
  const from = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await from.read();
      if (done) break;
      read(decode.decode(value, { stream: true }));
    }
  } catch (e) {
    if (signal.aborted) throw e;
    throw lost;
  }
}
