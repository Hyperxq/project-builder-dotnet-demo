import { find, invoke } from "@pbuilder/sdk/commons";
import { assertPascal, paths, readModel, table } from "../_hex/lib.ts";
import type { Findings } from "../hex-docs-coverage/schema.generated.ts";
import type { Input } from "./schema.generated.ts";

const bare = (cell: string): string => cell.replace(/`/g, "").trim();

export interface Plan {
  ports: string[];
  useCases: string[];
  routes: string[];
}

/** What a domain model documents: its driven ports, its use cases and the use case behind each route. */
export const plan = (model: string): Plan => ({
  ports: table(model, "Driven ports").map(([port]) => bare(port)),
  useCases: table(model, "Use cases").map(([name]) => bare(name)),
  routes: [...new Set(table(model, "Driving adapters").map(([, useCase]) => bare(useCase)))],
});

const EVALUATIONS = ["default:hex-docs-coverage", "default:hex-domain-isolation"];

export default async (input: Input) => {
  const context = assertPascal(input.context, "context");
  const p = paths(context);
  const { ports, useCases, routes } = plan(await readModel(context));
  const missing = async (file: string) => (await find(file).read()) === undefined;

  if (await missing(`${p.application}/${context}.Application.csproj`)) await invoke("default:hex-context", { context });
  for (const port of ports) {
    if (await missing(`${p.application}/Ports/I${port}.cs`)) await invoke("default:hex-driven-port", { context, port });
  }
  for (const name of useCases) {
    if (await missing(`${p.application}/${name}.cs`)) await invoke("default:hex-use-case", { context, name });
  }
  for (const useCase of routes) {
    if (await missing(`${p.api}/${useCase}Endpoint.cs`)) await invoke("default:hex-endpoint", { context, use_case: useCase });
  }

  const errors: Findings["items"] = [];
  for (const evaluation of EVALUATIONS) {
    const { items } = (await invoke(evaluation, {})) as Findings;
    errors.push(...items.filter((item) => item.severity === "error"));
  }
  if (errors.length > 0) {
    const lines = errors.map((e) => `- ${e.message}${e.path ? ` (${e.path}${e.range ? `:${e.range.start.line}` : ""})` : ""}`);
    throw new Error(`${context} breaks the hexagon rules, nothing was written:\n${lines.join("\n")}`);
  }
};
