import { ATTRIBUTE_META } from '../data/attributes';
import { SCRIPTURES } from '../data/scriptures';
import type { SavedProgress, Scripture } from '../core/types';

function requireEl<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required codex element: #${id}`);
  }
  return el as unknown as T;
}

function createAttributeChip(scripture: Scripture): HTMLSpanElement {
  const chip = document.createElement('span');
  chip.className = 'card-attr-chip';

  if (scripture.attribute === 'refuge') {
    chip.textContent = '✦ 避難所';
    chip.style.background = '#b45309';
    return chip;
  }

  const meta = ATTRIBUTE_META[scripture.attribute];
  chip.textContent = `${meta.symbol} ${meta.shortLabel}`;
  chip.style.background = meta.color;
  return chip;
}

function createCodexItem(scripture: Scripture, unlocked: boolean): HTMLElement {
  const item = document.createElement('article');
  item.className = unlocked ? 'codex-item' : 'codex-item locked';

  const top = document.createElement('div');
  top.className = 'codex-item-top';

  const ref = document.createElement('span');
  ref.className = 'codex-ref';
  ref.textContent = scripture.reference;
  top.appendChild(ref);
  top.appendChild(createAttributeChip(scripture));
  item.appendChild(top);

  if (unlocked) {
    const quote = document.createElement('p');
    quote.className = 'codex-quote';
    quote.textContent = `「${scripture.text}」`;
    item.appendChild(quote);

    const reflection = document.createElement('p');
    reflection.className = 'codex-reflection';
    reflection.textContent = scripture.reflection;
    item.appendChild(reflection);
  } else {
    const hint = document.createElement('p');
    hint.className = 'codex-reflection';
    hint.textContent = '「ゲーム内でこの聖句を使うと解放されます」';
    item.appendChild(hint);
  }

  return item;
}

export class CodexModal {
  private readonly modal: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly progressEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;

  constructor() {
    this.modal = requireEl<HTMLElement>('modal-codex');
    this.listEl = requireEl<HTMLElement>('codex-list');
    this.progressEl = requireEl<HTMLElement>('codex-progress-text');
    this.closeBtn = requireEl<HTMLButtonElement>('btn-close-codex');

    this.closeBtn.addEventListener('click', () => {
      this.close();
    });

    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) {
        this.close();
      }
    });
  }

  open(progress: SavedProgress): void {
    const unlockedSet = new Set(progress.unlockedScriptureIds);
    const fragment = document.createDocumentFragment();
    let unlockedCount = 0;

    for (const scripture of SCRIPTURES) {
      const unlocked = unlockedSet.has(scripture.id);
      if (unlocked) {
        unlockedCount += 1;
      }
      fragment.appendChild(createCodexItem(scripture, unlocked));
    }

    this.listEl.replaceChildren(fragment);
    this.progressEl.textContent = `解放済み：${unlockedCount} / ${SCRIPTURES.length}`;
    this.modal.classList.remove('hidden');
    this.listEl.scrollTop = 0;
  }

  close(): void {
    this.modal.classList.add('hidden');
  }

  isOpen(): boolean {
    return !this.modal.classList.contains('hidden');
  }
}
