import {
  Compensation,
  CompensationOutcome,
  StepRejected,
  WorkflowResult,
  WorkflowStep,
} from './workflow.contract';

/** Compile and validate the dependency graph before accepting a request. */
export class WorkflowEngine<C> {
  private readonly ordered: readonly WorkflowStep<C>[];

  constructor(steps: readonly WorkflowStep<C>[]) {
    const byName = new Map<string, WorkflowStep<C>>();
    for (const step of steps) {
      if (!step.name || byName.has(step.name))
        throw new Error(`Invalid or duplicate workflow step: ${step.name}`);
      byName.set(step.name, step);
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const plan: WorkflowStep<C>[] = [];
    const visit = (name: string, path: readonly string[]) => {
      if (visited.has(name)) return;
      if (visiting.has(name))
        throw new Error(
          `Workflow dependency cycle: ${[...path, name].join(' -> ')}`,
        );
      const step = byName.get(name);
      if (!step)
        throw new Error(
          `Missing workflow dependency: ${name} (from ${path.at(-1)})`,
        );
      visiting.add(name);
      for (const dependency of step.dependsOn)
        visit(dependency, [...path, name]);
      visiting.delete(name);
      visited.add(name);
      plan.push(step);
    };
    for (const name of byName.keys()) visit(name, []);
    this.ordered = plan;
  }

  plan() {
    return this.ordered.map((step) => step.name);
  }

  async run(context: C): Promise<WorkflowResult> {
    const completed: string[] = [];
    const undo: { step: string; compensate: Compensation }[] = [];

    for (const step of this.ordered) {
      try {
        const compensate = await step.execute(context);
        completed.push(step.name);
        if (compensate) undo.push({ step: step.name, compensate });
      } catch (error: unknown) {
        const compensation: CompensationOutcome[] = [];
        for (const effect of undo.reverse()) {
          try {
            await effect.compensate();
            compensation.push({ step: effect.step, status: 'compensated' });
          } catch {
            // Attempt every remaining compensation even when one fails.
            compensation.push({ step: effect.step, status: 'failed' });
          }
        }
        return {
          status: compensation.some((result) => result.status === 'failed')
            ? 'compensation-failed'
            : 'rolled-back',
          completed,
          failure: {
            step: step.name,
            code: error instanceof StepRejected ? error.code : 'STEP_FAILED',
          },
          compensation,
        };
      }
    }
    return { status: 'completed', completed };
  }
}
