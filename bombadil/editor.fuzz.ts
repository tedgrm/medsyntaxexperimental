// The EDITOR's spec for fuzzing (npm run bombadil-fuzz): every property and action of editor.spec.ts, without its
// timing budgets. Fuzzing runs browsers in parallel, which makes the durations longer than the budgets were calibrated
// for (timing.ts); npm run bombadil checks them, with one browser. A local export overrides the one of export *, so
// each budget here is a property that always holds. A new budget in editor.spec.ts belongs here too.

import {noBudget} from './timing.ts';

export * from './editor.spec.ts';

export const visualisationWithinBudget = noBudget();
export const linkWithinBudget = noBudget();
