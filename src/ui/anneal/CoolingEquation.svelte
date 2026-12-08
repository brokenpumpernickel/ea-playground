<script lang="ts">
  import type { CoolingCurve } from '../../engine';

  /** What `temperatureAt` does for the chosen curve, written out. */
  let { curve }: { curve: CoolingCurve } = $props();
</script>

<div class="sa-equation" data-testid="sa-equation">
  {#if curve === 'geometric'}
    <p class="eq">T = T<sub>start</sub> × (T<sub>end</sub> / T<sub>start</sub>)<sup><i>u</i></sup></p>
  {:else if curve === 'linear'}
    <p class="eq">T = T<sub>start</sub> + (T<sub>end</sub> − T<sub>start</sub>) × <i>u</i></p>
  {:else if curve === 'smooth'}
    <p class="eq">T = T<sub>start</sub> + (T<sub>end</sub> − T<sub>start</sub>) × <i>s</i>(<i>u</i>)</p>
    <p class="eq"><i>s</i>(<i>u</i>) = 2<i>u</i>² if <i>u</i> &lt; ½, otherwise 1 − 2(1 − <i>u</i>)²</p>
  {:else}
    <p class="eq">T = T<sub>start</sub></p>
  {/if}
  {#if curve === 'constant'}
    <p class="where">The end value is not used.</p>
  {:else}
    <p class="where"><i>u</i> = (<i>k</i> − 1) / (<i>B</i> − 1) goes from 0 in block <i>k</i> = 1 to 1 in block <i>k</i> = <i>B</i> (the number of blocks, below), and stays 1 after it.</p>
  {/if}
</div>
