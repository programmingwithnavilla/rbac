export type Compensation = () => void | Promise<void>;

export interface WorkflowStep<C> {
  readonly name: string;
  readonly dependsOn: readonly string[];
  execute(context: C): void | Compensation | Promise<void | Compensation>;
}

export class StepRejected extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export interface CompensationOutcome {
  step: string;
  status: 'compensated' | 'failed';
}

export type WorkflowResult =
  | { status: 'completed'; completed: string[] }
  | {
      status: 'rolled-back' | 'compensation-failed';
      completed: string[];
      failure: { step: string; code: string };
      compensation: CompensationOutcome[];
    };
