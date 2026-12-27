import type { Operation } from "./types";

// Verbs the path cannot give.
const NAMED_VERBS: Record<string, string> = { saveContact: "save" };
const SINGLETONS = new Set(["balance"]);

/** An operation's command: the path's first segment as the noun, the verb from the method and the rest of the path. */
export function commandName(op: Pick<Operation, "operationId" | "method" | "path">) {
  const segments = op.path.replace(/^\/api\/v1\//, "").split("/");
  const noun = segments[0] ?? "";
  const named = NAMED_VERBS[op.operationId];
  if (named !== undefined) return `${noun}:${named}`;
  const rest = segments.slice(1);
  const hasId = rest.some((segment) => segment.startsWith("{"));
  const action = rest.find((segment) => !segment.startsWith("{"));
  const method = op.method.toLowerCase();
  let verb: string;
  if (action !== undefined) verb = action;
  else if (method === "get" && !hasId) verb = op.operationId.startsWith("search") ? "search" : SINGLETONS.has(noun) ? "get" : "list";
  else if (method === "post" && !hasId) verb = "create";
  else if (method === "get") verb = "get";
  else verb = method;
  return `${noun}:${verb}`;
}
