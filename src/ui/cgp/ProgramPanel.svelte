<script lang="ts">
  import { cgpShape } from '../../engine';
  import Genotype from './Genotype.svelte';
  import { genotypeModel } from './genotype-model';
  import { graphModel, nodeSentence } from './graph-model';
  import { nameOf } from './lines';
  import ProgramGraph from './ProgramGraph.svelte';
  import type { CgpSession } from './session.svelte';
  import type { Shown } from './shown';

  let { session, shown }: { session: CgpSession; shown: Shown } = $props();

  const shape = $derived.by(() => {
    void session.version;
    return cgpShape(session.run.setup);
  });
  let unused = $state(false);
  let highlight = $state<number | null>(null);
  const graph = $derived(graphModel(shape, shown.genes, shown.base, { unused }));
  const groups = $derived(genotypeModel(shape, shown.genes, shown.base));
  const inUse = $derived(`${graph.inUse} of ${shape.nodes} ${shape.nodes === 1 ? 'node' : 'nodes'} in use`);
</script>

<section class="panel cgp-program" aria-labelledby="cgp-program-title">
  <div class="ph">
    <h2 id="cgp-program-title" data-testid="cgp-who">{shown.who} <span class="muted">· {inUse}</span></h2>
    <label class="cgp-check"><input type="checkbox" bind:checked={unused} /> show unused wiring</label>
  </div>
  <div class="cgp-anim" class:on={session.animate.stage}>
    <ProgramGraph model={graph} label="{shown.who}: {inUse}" {highlight} onhighlight={(node) => (highlight = node)} />
  </div>
  <div class="cgp-legend">
    <span><i class="k used"></i> in use</span>
    <span><i class="k idle"></i> not in use</span>
    <span><i class="k changed"></i> ✱ gene changed</span>
    <span><b class="plus" aria-hidden="true">＋</b> now in use</span>
    <span><i class="k dropped"></i> <b class="minus" aria-hidden="true">−</b> dropped</span>
    <span><i class="k newwire"></i> new wire</span>
    <span><i class="k oldwire"></i> removed wire</span>
  </div>
  <Genotype {groups} {highlight} onhighlight={(node) => (highlight = node)} />
  <ul class="sr-only" aria-label="The program, node by node">
    {#each graph.nodes as node (node.node)}<li>{nodeSentence(node)}</li>{/each}
    {#each graph.outputs as output (output.name)}<li>output {output.name} = {nameOf(shape, output.address)}{output.changed ? ', changed' : ''}</li>{/each}
  </ul>
</section>
