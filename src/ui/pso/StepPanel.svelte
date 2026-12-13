<script lang="ts">
  import type { PsoSession } from './session.svelte';
  import { stepView } from './step-model';

  let { session }: { session: PsoSession } = $props();

  const view = $derived(stepView(session.screen));
  const ROWS = 9;
</script>

<section class="panel pso-step" aria-labelledby="pso-step-title" data-testid="pso-step" data-kind={view.kind}>
  <div class="ph">
    <h2 id="pso-step-title">{view.title}</h2>
    {#if view.note}<span class="aco-note">{view.note}</span>{/if}
  </div>
  <div class="pso-step-body" aria-live="polite">
    {#if view.kind === 'start' || view.kind === 'moves' || view.kind === 'moved'}
      <div class="formula">{view.formula}</div>
      {#each view.lines as line, k (k)}<p class:muted={k > 0 && view.kind !== 'start'}>{line}</p>{/each}
    {:else if view.kind === 'move'}
      <div class="formula">{view.formula}</div>
      <table class="t" data-testid="pso-move-table">
        <thead><tr><th></th><th>x</th><th>y</th></tr></thead>
        <tbody>
          {#each view.rows as row (row.name)}<tr class:now={row.now}><td>{row.name}</td><td>{row.x}</td><td>{row.y}</td></tr>{/each}
        </tbody>
      </table>
      {#each view.events as event, k (k)}<div class="event" data-testid="pso-event">{event}</div>{/each}
      {#if view.r1}<p class="muted">{view.r1}</p>{/if}
      <div class="outcome" data-testid="pso-outcome">{view.outcome}</div>
    {:else if view.kind === 'evaluate'}
      <table class="t" data-testid="pso-eval-table">
        <thead><tr><th></th><th>place</th><th>fitness</th></tr></thead>
        <tbody>
          {#each view.rows as row (row.name)}<tr><td>{row.name}</td><td>{row.place}</td><td class="f">{row.fitness}</td></tr>{/each}
        </tbody>
      </table>
      <p class="muted">{view.rule}</p>
      <div class="outcome" class:dep={view.improved} class:quiet={!view.improved} data-testid="pso-outcome">{view.outcome}</div>
    {:else if view.kind === 'share'}
      {#each view.lines as line, k (k)}<p>{line}</p>{/each}
      {#if view.changes.length > 0}
        <table class="t" data-testid="pso-share-table">
          <thead><tr><th>particle</th><th>followed</th><th>now follows</th></tr></thead>
          <tbody>
            {#each view.changes.slice(0, ROWS) as change (change.particle)}<tr><td>{change.particle + 1}</td><td>{change.was + 1}</td><td>{change.now + 1}</td></tr>{/each}
            {#if view.changes.length > ROWS}<tr class="more"><td colspan="3">and {view.changes.length - ROWS} more</td></tr>{/if}
          </tbody>
        </table>
      {/if}
      <div class="outcome" class:dep={view.improved} class:quiet={!view.improved} data-testid="pso-outcome">{view.outcome}</div>
    {/if}
  </div>
</section>
