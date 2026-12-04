import { demoWorkflow } from "@/lib/automation/workflows/demo";
import { genericWorkflow } from "@/lib/automation/workflows/generic";
import { greenhouseWorkflow } from "@/lib/automation/workflows/greenhouse";
import { leverWorkflow } from "@/lib/automation/workflows/lever";
import type { AutomationJob, AutomationWorkflow } from "@/lib/automation/types";

export const WORKFLOWS: AutomationWorkflow[] = [
  demoWorkflow,
  greenhouseWorkflow,
  leverWorkflow,
  genericWorkflow,
];

export function pickWorkflow(url: URL, job: AutomationJob): AutomationWorkflow | null {
  return WORKFLOWS.find((workflow) => workflow.supports(url, job)) ?? null;
}

export function getWorkflow(id: string): AutomationWorkflow | null {
  return WORKFLOWS.find((workflow) => workflow.id === id) ?? null;
}
