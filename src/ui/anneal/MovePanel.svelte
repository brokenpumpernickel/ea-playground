<script lang="ts">
  import { moveView } from './move-model';
  import type { AnnealSession } from './session.svelte';
  import { phasesOf, temperatureText } from './words';

  let { session }: { session: AnnealSession } = $props();

  const shown = $derived(session.screen);
  const view = $derived(moveView(shown.setup, shown.params, shown.so));
  const withStatistics = $derived(shown.setup.problem === 'datasaurus');
  /** The phase the cursor stands in, to mark its card. */
  const at = $derived(view.proposal && !session.atCycleEnd ? phasesOf(shown.setup.problem)[session.ribbonAt]?.[0] : undefined);
  const arrow = (angle: number, length: number) => ({ x: 40 + Math.cos(angle) * length, y: 40 + Math.sin(angle) * length });
</script>

<section class="panel sa-move" aria-labelledby="sa-move-title">
  <div class="ph">
    <h2 id="sa-move-title">{view.title}</h2>
    <div class="r">{temperatureText(shown.temperature)}</div>
  </div>
  <div class="sa-steps">
    <div class="sa-step" class:cur={at === 'propose'} class:waiting={!view.proposal} data-testid="sa-propose">
      <h3>1 · A small change is proposed</h3>
      {#if view.proposal}
        <div class="row">
          {#if view.proposal.compass}
            {@const way = arrow(view.proposal.compass.toShape, 33)}
            {@const step = arrow(view.proposal.compass.moved, 27)}
            <svg class="compass" width="68" height="68" viewBox="0 0 80 80" role="img" aria-label="The point's step (solid) against the way to the shape (dashed)">
              <circle class="ring" cx="40" cy="40" r="36" />
              <line class="way" x1="40" y1="40" x2={way.x} y2={way.y} />
              <circle class="waytip" cx={way.x} cy={way.y} r="3.5" />
              <line class="step" x1="40" y1="40" x2={step.x} y2={step.y} />
              <circle class="steptip" cx={step.x} cy={step.y} r="4.5" />
            </svg>
          {/if}
          <p>{view.proposal.text}{#if view.proposal.compass}<span class="small">solid: the step · dashed: the way to the shape</span>{/if}</p>
        </div>
      {/if}
    </div>

    <div class="sa-step" class:cur={at === 'judge'} class:waiting={!view.judge} data-testid="sa-judge">
      <h3>2 · Is it better? The rule decides</h3>
      {#if view.judge}
        <p>
          {view.judge.label}: <span class="mono">{view.judge.before} → {view.judge.after}</span>
          <span class="verdict {view.judge.badge}">{view.judge.badge === 'better' ? '▼ better' : view.judge.badge === 'worse' ? '▲ worse' : '= no change'}</span>
        </p>
        <p>{view.judge.why}</p>
        {#if view.judge.draw}
          <div class="pbar" aria-hidden="true">
            <i style="width:{view.judge.draw.p * 100}%"></i>
            <b style="left:{view.judge.draw.u * 100}%"></b>
          </div>
          <p class="small">The bar is p; the mark is the number drawn, u = <span class="mono">{view.judge.u}</span>. <strong>{view.judge.verdict}</strong></p>
        {/if}
      {/if}
    </div>

    {#if withStatistics}
      <div class="sa-step" class:cur={at === 'statistics'} class:waiting={!view.statistics} data-testid="sa-statistics">
        <h3>3 · Do the five statistics stay the same?</h3>
        {#if view.statistics?.note}
          <p>{view.statistics.note}</p>
        {:else if view.statistics?.rows}
          <table>
            <thead>
              <tr><td></td>{#each view.statistics.rows as row (row.name)}<th scope="col" class:hit={!row.same} title={row.name}>{row.name === 'correlation' ? 'corr.' : row.name}</th>{/each}</tr>
            </thead>
            <tbody>
              <tr><th scope="row">must read</th>{#each view.statistics.rows as row (row.name)}<td class:hit={!row.same}>{row.must}</td>{/each}</tr>
              <tr>
                <th scope="row">after</th>
                {#each view.statistics.rows as row (row.name)}
                  <td class:hit={!row.same}>{row.after} <span aria-hidden="true">{row.same ? '✓' : '✗'}</span><span class="sr-only">{row.same ? 'same' : 'changed'}</span></td>
                {/each}
              </tr>
            </tbody>
          </table>
        {/if}
      </div>
    {/if}
  </div>
  <div class="sa-outcome {view.outcome?.kind ?? 'none'}" data-testid="sa-outcome">
    {view.outcome?.text ?? (view.proposal ? 'Not decided yet' : 'Press → to propose the first move')}
  </div>
</section>
