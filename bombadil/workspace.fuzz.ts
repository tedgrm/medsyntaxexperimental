// The WORKSPACE's spec for fuzzing (npm run bombadil-fuzz-workspace): every property and action of workspace.spec.ts,
// without its timing budgets. Fuzzing runs browsers in parallel, which makes the durations longer than the budgets
// were calibrated for (timing.ts); npm run bombadil-workspace checks them, with one browser. A local export overrides
// the one of export *, so each budget here is a property that always holds. A new budget in workspace.spec.ts belongs
// here too.

import {noBudget} from './timing.ts';

export * from './workspace.spec.ts';

export const itemReadyWithinBudget = noBudget();
export const itemStateWithinBudget = noBudget();
export const referencesWithinBudget = noBudget();
export const databaseWarningsWithinBudget = noBudget();
export const visualisationWithinBudget = noBudget();
