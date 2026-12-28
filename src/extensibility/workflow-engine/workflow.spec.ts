import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  DemoPayments,
  MemoryCheckoutOrders,
  MemoryInventory,
} from './checkout.adapters';
import { CheckoutContext } from './checkout.contract';
import { CheckoutService } from './checkout.service';
import { WorkflowEngine } from './workflow-engine';
import { StepRejected, WorkflowStep } from './workflow.contract';
import { WorkflowModule } from './workflow.module';

@Injectable()
class RejectAfterSave implements WorkflowStep<CheckoutContext> {
  readonly name = 'quality-gate';
  readonly dependsOn = ['save-order'];

  execute() {
    throw new StepRejected('QUALITY_GATE_REJECTED');
  }
}

describe('Dependency-aware saga workflow', () => {
  it('executes dependencies in order and persists a checkout', async () => {
    const app = await Test.createTestingModule({
      imports: [WorkflowModule.register()],
    }).compile();
    try {
      const checkout = app.get(CheckoutService);
      const result = await checkout.checkout({
        sku: 'book',
        quantity: 2,
        payment: 'approved',
      });
      expect(result).toMatchObject({
        status: 'completed',
        completed: ['reserve-stock', 'charge-payment', 'save-order'],
        order: { sku: 'book', quantity: 2, totalCents: 3000 },
      });
      expect(app.get(MemoryInventory).available('book')).toBe(8);
      expect(app.get(MemoryCheckoutOrders).count()).toBe(1);
    } finally {
      await app.close();
    }
  });

  it('restores stock if charging fails, without pretending a payment happened', async () => {
    const app = await Test.createTestingModule({
      imports: [WorkflowModule.register()],
    }).compile();
    try {
      const result = await app
        .get(CheckoutService)
        .checkout({ sku: 'book', quantity: 2, payment: 'declined' });
      expect(result).toEqual({
        status: 'rolled-back',
        completed: ['reserve-stock'],
        failure: { step: 'charge-payment', code: 'PAYMENT_DECLINED' },
        compensation: [{ step: 'reserve-stock', status: 'compensated' }],
      });
      expect(app.get(MemoryInventory).available('book')).toBe(10);
      expect(app.get(DemoPayments).capturedCount()).toBe(0);
      expect(app.get(MemoryCheckoutOrders).count()).toBe(0);
    } finally {
      await app.close();
    }
  });

  it('adds a new step with no engine changes and rolls back persisted effects in reverse order', async () => {
    const app = await Test.createTestingModule({
      imports: [WorkflowModule.register([RejectAfterSave])],
    }).compile();
    try {
      const result = await app
        .get(CheckoutService)
        .checkout({ sku: 'book', quantity: 2, payment: 'approved' });
      expect(result).toMatchObject({
        status: 'rolled-back',
        failure: { step: 'quality-gate', code: 'QUALITY_GATE_REJECTED' },
        compensation: [
          { step: 'save-order', status: 'compensated' },
          { step: 'charge-payment', status: 'compensated' },
          { step: 'reserve-stock', status: 'compensated' },
        ],
      });
      expect(app.get(MemoryInventory).available('book')).toBe(10);
      expect(app.get(DemoPayments).capturedCount()).toBe(0);
      expect(app.get(MemoryCheckoutOrders).count()).toBe(0);
    } finally {
      await app.close();
    }
  });

  it('rejects missing and circular dependencies at construction', () => {
    const step = (name: string, dependsOn: string[]): WorkflowStep<object> => ({
      name,
      dependsOn,
      execute: () => undefined,
    });
    expect(() => new WorkflowEngine([step('a', ['missing'])])).toThrow(
      'Missing workflow dependency',
    );
    expect(
      () => new WorkflowEngine([step('a', ['b']), step('b', ['a'])]),
    ).toThrow('Workflow dependency cycle');
    expect(() => new WorkflowEngine([step('a', []), step('a', [])])).toThrow(
      'duplicate workflow step',
    );
  });

  it('continues compensation and reports partial rollback if a compensation fails', async () => {
    const undo = jest.fn();
    const engine = new WorkflowEngine<object>([
      {
        name: 'first',
        dependsOn: [],
        execute: () => () => {
          undo();
        },
      },
      {
        name: 'second',
        dependsOn: ['first'],
        execute: () => () => {
          throw new Error('refund offline');
        },
      },
      {
        name: 'third',
        dependsOn: ['second'],
        execute: () => {
          throw new Error('private error');
        },
      },
    ]);
    await expect(engine.run({})).resolves.toEqual({
      status: 'compensation-failed',
      completed: ['first', 'second'],
      failure: { step: 'third', code: 'STEP_FAILED' },
      compensation: [
        { step: 'second', status: 'failed' },
        { step: 'first', status: 'compensated' },
      ],
    });
    expect(undo).toHaveBeenCalledTimes(1);
  });
});
