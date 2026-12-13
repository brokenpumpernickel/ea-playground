<script lang="ts">
  import type { AcoSession } from './session.svelte';
  import { stepView } from './step-model';

  let { session }: { session: AcoSession } = $props();

  const view = $derived(stepView(session.screen));
  const ROWS = 9;
  /** Nine deposits at most, with the one being made among them. */
  const shownRows = $derived.by(() => {
    if (view.kind !== 'deposit') return [];
    const now = Math.max(0, view.rows.findIndex((row) => row.state === 'now'));
    const first = Math.min(Math.max(0, now - Math.floor(ROWS / 2)), Math.max(0, view.rows.length - ROWS));
    return view.rows.slice(first, first + ROWS);
  });
</script>

<section class="panel aco-step" aria-labelledby="aco-step-title" data-testid="aco-step" data-kind={view.kind}>
  <div class="ph">
    <h2 id="aco-step-title">{view.title}</h2>
    {#if view.note}<span class="aco-note">{view.note}</span>{/if}
  </div>
  <div class="aco-step-body" aria-live="polite">
    {#if view.kind === 'start' || view.kind === 'ant'}
      <div class="formula">{view.formula}</div>
      {#each view.lines as line, k (k)}<p>{line}</p>{/each}
    {:else if view.kind === 'choice'}
      <div class="formula">{view.formula}</div>
      {#if view.u !== null}
        <div class="strip" role="img" aria-label="The candidates' shares in order, and where the draw u = {view.u.toFixed(3)} falls">
          {#each view.strip as part, k (k)}
            <i class:pick={part.chosen} style="left:{(part.from * 100).toFixed(3)}%;width:{(part.share * 100).toFixed(3)}%">{part.share > 0.07 ? part.label : ''}</i>
          {/each}
          <b class="u" style="left:{(view.u * 100).toFixed(2)}%"></b>
          <span class="ul" style="left:{Math.min(92, Math.max(8, view.u * 100)).toFixed(2)}%">u = {view.u.toFixed(3)}</span>
        </div>
        <table class="t" data-testid="aco-choice-table">
          <thead><tr><th>{view.rows[0]?.distance === null ? 'value' : 'city'}</th>{#if view.rows[0]?.distance !== null}<th>distance</th>{/if}<th>τ</th>{#if view.rows[0]?.eta !== null}<th>η = 1/d</th>{/if}<th>{view.rows[0]?.eta !== null ? 'τᵅ · ηᵝ' : 'τᵅ'}</th><th>p</th></tr></thead>
          <tbody>
            {#each view.rows as row (row.label)}
              <tr class:pick={row.chosen}><td>{row.label}{row.chosen ? ' ◀' : ''}</td>{#if row.distance !== null}<td>{row.distance}</td>{/if}<td>{row.tau}</td>{#if row.eta !== null}<td>{row.eta}</td>{/if}<td>{row.weight}</td><td>{row.p}</td></tr>
            {/each}
            {#if view.more}<tr class="more"><td colspan="6">{view.more}</td></tr>{/if}
          </tbody>
        </table>
      {/if}
      <div class="outcome" data-testid="aco-outcome">{view.outcome}</div>
      {#if view.after}<p class="muted">{view.after}</p>{/if}
    {:else if view.kind === 'evaporate' || view.kind === 'clamp'}
      <div class="formula">{#if view.kind === 'evaporate'}{view.formula}{:else}{#each view.formula as line, k (k)}<div>{line}</div>{/each}{/if}</div>
      <div class="pair">
        {#each view.boxes as [name, value] (name)}<div class="sa-stat"><div class="n">{name}</div><div class="v">{value}</div></div>{/each}
      </div>
      {#each view.lines as line, k (k)}<p class:muted={k > 0}>{line}</p>{/each}
    {:else}
      <p class="muted">{view.rule}</p>
      <table class="t" data-testid="aco-deposit-table">
        <thead><tr>{#each view.head as name (name)}<th>{name}</th>{/each}</tr></thead>
        <tbody>
          {#each shownRows as row, k (k)}
            <tr class:now={row.state === 'now'} class:done={row.state === 'done'}><td>{row.who}</td><td>{row.value}</td><td>{row.weight}</td><td>{row.amount}</td></tr>
          {/each}
          {#if view.rows.length > ROWS}<tr class="more"><td colspan="4">{view.rows.length} deposits in all</td></tr>{/if}
        </tbody>
      </table>
      {#if view.outcome}<div class="outcome dep" data-testid="aco-outcome">{view.outcome}</div>{/if}
    {/if}
  </div>
</section>
