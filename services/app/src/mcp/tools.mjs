// Every tool, and which of them a person's settings leave on.
import overview from "./overview.mjs";
import find from "./find.mjs";
import log from "./log.mjs";
import projects from "./projects.mjs";
import learning from "./learning.mjs";
import jobs from "./jobs.mjs";
import resumes from "./resumes.mjs";

export const TOOLS = [...overview, ...find, ...log, ...projects, ...learning, ...jobs, ...resumes];
export const isOn = (t, settings) => (t.area === null || settings.areas[t.area]) && (!t.writes || settings.write);

/** A tool as a client gets it. The hints are true: only a tool that changes something says so, and one that can replace or remove what is there says that too. */
export const listed = (t) => ({
  name: t.name, title: t.title, description: t.description,
  inputSchema: { type: "object", properties: t.input, ...(t.required ? { required: t.required } : {}), additionalProperties: false },
  ...(t.output ? { outputSchema: t.output } : {}),
  annotations: { title: t.title, readOnlyHint: !t.writes, ...(t.writes ? { destructiveHint: t.destructive === true, idempotentHint: t.idempotent === true } : {}), openWorldHint: false },
});
