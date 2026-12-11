// Empty and error states: one plain sentence, plus a retry action when trying again can help.

export type StateMessage =
  | { kind: 'empty'; text: string }
  | { kind: 'error' | 'partial'; text: string; onRetry?: () => void };

export function renderState(container: HTMLElement, message: StateMessage | null): void {
  container.replaceChildren();
  container.hidden = message === null;
  container.className = 'state';
  container.removeAttribute('role');
  if (!message) return;

  container.classList.add(`state-${message.kind}`);
  // Errors interrupt; the empty prompt is just there.
  if (message.kind !== 'empty') container.setAttribute('role', 'alert');

  const text = document.createElement('p');
  text.textContent = message.text;
  container.append(text);

  if (message.kind !== 'empty' && message.onRetry) {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'chip';
    retry.textContent = 'Try again';
    retry.addEventListener('click', message.onRetry);
    container.append(retry);
  }
}
