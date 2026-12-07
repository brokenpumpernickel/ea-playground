<script lang="ts">
  import type { GraphModel } from './graph-model';

  let { model, label, highlight, onhighlight }: { model: GraphModel; label: string; highlight: number | null; onhighlight: (node: number | null) => void } = $props();
</script>

<svg class="cgp-graph" viewBox="0 0 {model.width} {model.height}" width={model.width} height={model.height} role="img" aria-label={label} data-testid="cgp-graph">
  <defs>
    <pattern id="cgp-dropped" class="hatch" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(45)">
      <rect class="ground" width="9" height="9" />
      <rect class="stripe" width="4" height="9" />
    </pattern>
  </defs>
  {#each model.wires as wire (wire.key)}
    <path class="wire {wire.kind}" class:hi={highlight !== null && wire.into === highlight && wire.kind !== 'removed'} d={wire.d} data-from={wire.from} data-to={wire.to} data-kind={wire.kind} />
  {/each}
  {#each model.wires.filter((w) => w.kind === 'removed') as wire (wire.key)}
    <text class="xmark" x={wire.mx} y={wire.my + 7}>✕</text>
  {/each}
  {#each model.inputs as input, k (k)}
    <g class="io">
      <rect x={input.x - input.w / 2} y={input.y - input.h / 2} width={input.w} height={input.h} rx="10" />
      <text x={input.x} y={input.y}>{input.name}</text>
      <text class="addr" x={input.x} y={input.y + input.h / 2 + 13}>input {k}</text>
    </g>
  {/each}
  {#each model.nodes as n (n.node)}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <g class="node" class:idle={!n.used} class:changed={n.changed} class:left={n.left} class:hi={highlight === n.node} data-node={n.node} data-used={n.used} data-changed={n.changed} onpointerenter={() => onhighlight(n.node)} onpointerleave={() => onhighlight(null)}>
      <rect x={n.x - n.w / 2} y={n.y - n.h / 2} width={n.w} height={n.h} rx="10" />
      <text class="fn" x={n.x} y={n.y + n.labelDy} style="font-size:{n.labelSize}px">{n.symbol}</text>
      <text class="addr" x={n.x - n.w / 2 + 5} y={n.y - n.h / 2 + 13}>{n.address}</text>
      {#if n.changed}<text class="star" x={n.x + n.w / 2 - 3} y={n.y - n.h / 2 + 5}>✱</text>{/if}
      {#if n.joined}<text class="mark plus" data-testid="joined" x={n.x + n.w / 2} y={n.y + n.h / 2 + 6}>＋</text>{/if}
      {#if n.left}
        <g class="gone" data-testid="left">
          <circle cx={n.x + n.w / 2} cy={n.y + n.h / 2} r="10" />
          <path d="M{n.x + n.w / 2 - 5},{n.y + n.h / 2}h10" />
        </g>
      {/if}
    </g>
  {/each}
  {#each model.outputs as output, k (k)}
    <g class="io out" class:changed={output.changed}>
      <rect x={output.x - output.w / 2} y={output.y - output.h / 2} width={output.w} height={output.h} rx="10" />
      <text class="name" x={output.x} y={output.y}>{output.name}</text>
      <text class="addr" x={output.x} y={output.y + output.h / 2 + 13}>output</text>
    </g>
  {/each}
</svg>
