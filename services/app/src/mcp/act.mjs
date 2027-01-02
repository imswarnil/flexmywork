// The one way a call from outside becomes a tool being run, for the connector (mcp.mjs) and for the REST
// addresses (rest.mjs) alike: what the person allows, what this token may do, today's count, then the gate.
import { readNames, used } from "./settings.mjs";
import { isOn } from "./tools.mjs";
import { run } from "./gate.mjs";
import { called } from "../usage.mjs";

/** What the person lets Claude and other tools do, less what this token may not. A token can never add to it. */
export async function allowedFor(base, who) {
  const all = await readNames(base);
  return who.write ? all : { ...all, settings: { ...all.settings, write: false }, readOnly: all.settings.write };
}
const OFF = "The person has switched this off in Flexmywork, under Connect your AI.";
const READ_ONLY = "This connection may only read. To add or change things, connect again and allow it.";

/** `{ isError, data, text, status, code }`. Throws Refused when today's requests are used up. */
export async function act(base, allowed, tool, args, via) {
  if (!isOn(tool, allowed.settings)) {
    const scope = tool.writes && allowed.readOnly === true, line = scope ? READ_ONLY : OFF;
    return { isError: true, data: line, text: line, status: 422, code: scope ? "insufficient_scope" : "switched_off" };
  }
  await used(base, allowed.row);
  const out = await run(base, tool, args, allowed);
  if (!out.isError) called(`${via} ${tool.name}`);
  return out;
}
