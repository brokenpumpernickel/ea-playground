<script lang="ts">
  import { annealRules, type AnnealRule } from '../../engine';
  import { ruleView } from './rule-model';
  import type { AnnealSession } from './session.svelte';
  import { count, ruleNames, sig } from './words';

  let { session }: { session: AnnealSession } = $props();

  const shown = $derived(session.screen);
  /** At the start the first block's temperature is the one on show. */
  const view = $derived(ruleView(shown.setup, shown.params, Math.max(1, shown.cycle), shown.so));
  const chosen = $derived(session.parameters.rule);
  const waiting = $derived(session.pending.includes('rule'));

  /** The list shows what is set: a change that first has to be confirmed has set nothing yet. */
  function choose(event: Event & { currentTarget: HTMLSelectElement }) {
    session.setRule(event.currentTarget.value as AnnealRule);
    event.currentTarget.value = session.parameters.rule;
  }

  const X = (fraction: number) => 40 + fraction * 462;
  const Y = (p: number) => 150 - p * 112;
  const line = (points: readonly (readonly [number, number])[]) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('');

  const top = $derived(view.schedule ? Math.max(...view.schedule.values) || 1 : 1);
  const blocks = $derived(view.schedule?.values.length ?? 1);
  const tx = (block: number) => 40 + (blocks > 1 ? (block - 1) / (blocks - 1) : 0) * 462;
  const ty = (value: number) => 78 - (value / top) * 68;
  const total = $derived(view.tally.reduce((sum, t) => sum + t.count, 0));
</script>

<section class="panel sa-rule" aria-labelledby="sa-rule-title">
  <div class="ph">
    <h2 id="sa-rule-title">Chance of a worse move</h2>
    <div class="sa-controls">
      <select data-testid="sa-rule" aria-label="Acceptance rule" value={chosen} onchange={choose}>
        {#each annealRules as rule (rule)}<option value={rule}>{ruleNames[rule]}</option>{/each}
      </select>
    </div>
  </div>

  <svg class="sa-chart" data-testid="sa-chance" width="516" height="190" viewBox="0 0 516 190" role="img" aria-label="The chance of taking a move against how much worse it is, under each of the three rules">
    {#each view.curves as curve, k (curve.rule)}
      <g class="legend" class:running={curve.running}>
        <line class={curve.running ? 'curve' : `other ${curve.rule}`} x1={8 + k * 172} y1="13" x2={34 + k * 172} y2="13" />
        <text x={40 + k * 172} y="18">{curve.name}</text>
      </g>
    {/each}
    {#each [0, 0.5, 1] as p (p)}
      <line class="grid" x1="40" x2="502" y1={Y(p)} y2={Y(p)} />
      <text x="34" y={Y(p) + 5} text-anchor="end">{p}</text>
    {/each}
    <line class="axis" x1="40" y1={Y(0)} x2="502" y2={Y(0)} />
    {#each [0, 0.5, 1] as f (f)}<text x={X(f)} y="168" text-anchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>{sig(f * view.worst)}</text>{/each}
    <text x={X(0.5)} y="186" text-anchor="middle">how much worse the move is →</text>
    {#each view.curves as curve (curve.rule)}<path class={curve.running ? 'curve' : `other ${curve.rule}`} d={line(curve.points)} />{/each}
    {#if view.mark}
      <g data-testid="sa-mark">
        <line class="mark" x1={X(view.mark.x)} y1={Y(0)} x2={X(view.mark.x)} y2={Y(view.mark.p)} />
        <circle class="dot" cx={X(view.mark.x)} cy={Y(view.mark.p)} r="6" />
        <text class="strong" x={view.mark.x > 0.55 ? X(view.mark.x) - 9 : X(view.mark.x) + 9} y={Math.min(Y(0) - 8, Math.max(46, Y(view.mark.p) - 9))} text-anchor={view.mark.x > 0.55 ? 'end' : 'start'}>{view.mark.label}</text>
      </g>
    {/if}
  </svg>
  {#if waiting}<p class="sa-wait" role="status">{ruleNames[chosen]} from the next block.</p>{/if}

  <h3>{view.schedule?.title ?? 'Temperature: this rule has none'}</h3>
  {#if view.schedule}
    <svg class="sa-chart" data-testid="sa-cooling" width="516" height="116" viewBox="0 0 516 116" role="img" aria-label="Temperature over the blocks of the run">
      {#each [0, top] as v (v)}
        <line class="grid" x1="40" x2="502" y1={ty(v)} y2={ty(v)} />
        <text x="34" y={ty(v) + 5} text-anchor="end">{sig(v)}</text>
      {/each}
      <path class="curve" d={view.schedule.values.map((v, k) => `${k ? 'L' : 'M'}${tx(k + 1).toFixed(1)},${ty(v).toFixed(1)}`).join('')} />
      <line class="mark" x1={tx(view.schedule.at)} y1="6" x2={tx(view.schedule.at)} y2="78" />
      <circle class="dot" cx={tx(view.schedule.at)} cy={ty(view.schedule.values[view.schedule.at - 1]!)} r="5" />
      <text x="40" y="96">0</text>
      <text x="502" y="96" text-anchor="end">{view.schedule.moves}</text>
      <text x="271" y="113" text-anchor="middle">{view.schedule.note}</text>
    </svg>
  {:else}
    <p class="sa-none">Only better moves are taken, so there is nothing to cool.</p>
  {/if}

  <h3>{shown.cycle === 0 ? 'This block' : `Block ${shown.cycle} so far`}</h3>
  <div class="sa-tally" data-testid="sa-tally">
    <div class="stack" aria-hidden="true">
      {#each view.tally as part (part.key)}<i class="o-{part.key}" style="width:{total ? (part.count / total) * 100 : 0}%"></i>{/each}
    </div>
    <ul>
      {#each view.tally as part (part.key)}<li><i class="o-{part.key}" aria-hidden="true"></i><span>{part.name}</span><b>{count(part.count)}</b></li>{/each}
    </ul>
  </div>
</section>
