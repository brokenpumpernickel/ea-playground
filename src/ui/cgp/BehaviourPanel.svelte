<script lang="ts">
  import { cgpShape, scoreProgram } from '../../engine';
  import { curveModel, truthModel, type CurvePoint } from './behaviour-model';
  import { codeModel } from './code-model';
  import { errorNumber, errorText } from './lines';
  import type { CgpSession } from './session.svelte';
  import type { Shown } from './shown';

  let { session, shown }: { session: CgpSession; shown: Shown } = $props();

  const shape = $derived.by(() => {
    void session.version;
    return cgpShape(session.run.setup);
  });
  const code = $derived(codeModel(shape, shown.genes, shown.base));
  const error = $derived(shown.evaluated ? errorText(shape, scoreProgram(shape, shown.genes).error) : 'not evaluated yet');
  const errorBefore = $derived(shown.base ? errorNumber(shape, scoreProgram(shape, shown.base).error) : null);
  const curve = $derived(shape.task.kind === 'curve' ? curveModel(shape, shown) : null);
  const table = $derived(shape.task.kind === 'circuit' ? truthModel(shape, shown) : null);

  const W = 628;
  const H = 268;
  const left = 44;
  const X = (x: number) => left + ((x + 1) / 2) * (W - left - 10);
  const Y = (y: number) => (curve ? 8 + ((curve.yMax - y) / (curve.yMax - curve.yMin)) * (H - 32) : 0);
  const path = (points: readonly CurvePoint[], value: (p: CurvePoint) => number) => points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(value(p)).toFixed(1)}`).join('');
  const levels = $derived(curve ? Array.from({ length: Math.floor(curve.yMax) - Math.ceil(curve.yMin) + 1 }, (_, k) => Math.ceil(curve.yMin) + k) : []);
  const minus = (n: number) => String(n).replace('-', '−');
  const isChild = $derived(shown.child !== null);
  const marks = { '': '', added: '+', removed: '−', changed: '~' } as const;
  const words = { '': '', added: 'added', removed: 'removed', changed: 'changed' } as const;
</script>

<section class="panel cgp-behaviour" aria-labelledby="cgp-behaviour-title">
  <div class="ph">
    <h2 id="cgp-behaviour-title">{curve ? 'Behaviour' : 'Truth table'}</h2>
    <div class="r" data-testid="cgp-error"><b>{error}</b>{#if errorBefore !== null}<span class="muted">&nbsp;· parent before: {errorBefore}</span>{/if}</div>
  </div>
  <div class="cgp-show">
    {#if curve}
      <svg width={W} height={H} viewBox="0 0 {W} {H}" role="img" aria-label="The target curve and the program's curve: {error}" data-testid="cgp-curve">
        {#each levels as y (y)}
          <line class={y === 0 ? 'axis' : 'gridline'} x1={left} x2={W - 10} y1={Y(y)} y2={Y(y)} />
          <text class="tick" x={left - 8} y={Y(y) + 5} text-anchor="end">{minus(y)}</text>
        {/each}
        {#each [-1, -0.5, 0, 0.5, 1] as x (x)}<text class="tick" x={X(x)} y={H - 6} text-anchor="middle">{minus(x)}</text>{/each}
        {#each curve.points as p (p.x)}
          {#if p.drawn.program !== null}<line class="gap" x1={X(p.x)} x2={X(p.x)} y1={Y(p.drawn.program)} y2={Y(p.target)} />{/if}
        {/each}
        {#if shown.base}<path class="before" d={path(curve.points, (p) => p.drawn.before!)} data-testid="curve-before" />{/if}
        <path class="target" d={path(curve.points, (p) => p.target)} />
        {#each curve.points as p (p.x)}<circle class="dot" cx={X(p.x)} cy={Y(p.target)} r="3" />{/each}
        {#if shown.evaluated}<path class="program" class:child={isChild} d={path(curve.points, (p) => p.drawn.program!)} data-testid="curve-program" />{/if}
        <text class="tick note" x={left + 10} y="24">dashed: target{shown.evaluated ? ` · solid: ${isChild ? 'this child' : 'parent'}` : ' · this child: not evaluated yet'}{shown.base ? ' · faint: parent before' : ''}</text>
        {#if curve.clipped}<text class="tick note" x={left + 10} y="42">values beyond the frame are drawn at its edge</text>{/if}
      </svg>
      <table class="sr-only">
        <caption>The curves at the {curve.points.length} points</caption>
        <thead><tr><th>x</th><th>wanted</th><th>the program gives</th></tr></thead>
        <tbody>
          {#each curve.points as p (p.x)}<tr><td>{p.x}</td><td>{p.target.toFixed(3)}</td><td>{p.program === null ? 'not evaluated yet' : p.program.toFixed(3)}</td></tr>{/each}
        </tbody>
      </table>
    {:else if table}
      <table class="cgp-truth" data-testid="cgp-truth">
        <thead>
          <tr>
            {#each table.inputs as name (name)}<th scope="col">{name}</th>{/each}
            {#each table.outputs as name (name)}<th scope="col" class="sep">{name} wanted</th><th scope="col">gives</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each table.rows as row, i (i)}
            <tr>
              {#each row.inputs as value, k (k)}<td>{value}</td>{/each}
              {#each row.cells as cell, k (k)}
                <td class="sep">{cell.want}</td>
                {#if cell.got === null}<td aria-label="not evaluated yet">?</td>
                {:else}<td class={cell.ok ? 'right' : 'wrong'}>{cell.got} <span aria-hidden="true">{cell.ok ? '✓' : '✕'}</span><span class="sr-only">{cell.ok ? 'right' : 'wrong'}</span></td>{/if}
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
  <div class="cgp-codehead"><b>The program as code</b><span data-testid="cgp-codenote">{code.note}</span></div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="cgp-code" tabindex="0" role="group" aria-label="The program as code">
    <ol data-testid="cgp-code">
      {#each code.lines as line (line.key)}
        <li class={line.mark} data-mark={line.mark}><span class="m" aria-hidden="true">{marks[line.mark]}</span><span class="t">{line.text}</span>{#if line.mark}<span class="sr-only">, {words[line.mark]}</span>{/if}</li>
      {/each}
    </ol>
  </div>
</section>
