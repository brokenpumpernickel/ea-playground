<script lang="ts">
  import { cgpShape } from '../../engine';
  import { childCards, narration, verdictWords } from './children-model';
  import type { CgpSession } from './session.svelte';
  import type { Shown } from './shown';
  import Thumbnail from './Thumbnail.svelte';
  import { thumbModel } from './thumb-model';

  let { session, shown, onpick }: { session: CgpSession; shown: Shown; onpick: (child: number) => void } = $props();

  const shape = $derived.by(() => {
    void session.version;
    return cgpShape(session.run.setup);
  });
  const view = $derived(session.view);
  const children = $derived(childCards(shape, session.run, view, shown.child));
  const said = $derived(narration(shape, session.run, view));
  const many = $derived(children.cards.length > 4);
</script>

<section class="panel cgp-children" aria-labelledby="cgp-children-title">
  <div class="ph">
    <h2 id="cgp-children-title">{children.title}</h2>
    <div class="r">
      {#if session.pending.length > 0}<span class="pendingchip" data-testid="pending-chip" title="Changed settings apply when the next generation starts">● pending: {session.pending.join(', ')}</span>
      {:else}<span class="muted">{children.from}</span>{/if}
    </div>
  </div>
  <div class="cgp-cards" class:many>
    {#each children.cards as card (card.number)}
      {#if card.state === 'not-made'}
        <div class="child future" data-child={card.number} data-state={card.state}>Child {card.number}<span class="sr-only">: not made yet</span></div>
      {:else}
        <button type="button" class="child" class:view={card.viewing} class:win={card.wins} data-child={card.number} data-state={card.state} aria-pressed={card.viewing} aria-label={card.label} onclick={() => onpick(card.number)}>
          <Thumbnail thumb={thumbModel(shape, card.genes!, children.base, many ? 104 : 124, many ? 44 : 84)} />
          <span class="txt">
            <span><b>Child {card.number}</b> · {card.changed} {card.changed === 1 ? 'gene' : 'genes'}</span>
            {#if card.state === 'scored'}
              <span>{card.error}{#if card.wins}<b class="took">&nbsp;→ parent</b>{/if}</span>
              <span class="badge-v {card.verdict}">{verdictWords[card.verdict!].mark} {many && card.verdict === 'equal' ? 'same error' : verdictWords[card.verdict!].text}</span>
            {:else}<span class="muted">not evaluated yet</span>{/if}
          </span>
        </button>
      {/if}
    {/each}
  </div>
  <div id="narr" data-testid="narration" data-long={said.text.length > 150 ? 2 : said.text.length > 100 ? 1 : undefined} aria-live="polite"><span class="m">{said.label}</span><span>{said.text}</span></div>
</section>
