// The page skeleton: the map behind, the bottom sheet over it, and the status pill.
export type SheetParts = {
  sheet: HTMLElement;
  handle: HTMLElement;
  compactSummary: HTMLButtonElement;
  /** Holds the trip form. */
  formContainer: HTMLElement;
  /** Holds the result. */
  result: HTMLElement;
};

export type Layout = { mapHost: HTMLElement; status: HTMLElement; parts: SheetParts };

export function buildLayout(app: HTMLElement): Layout {
  const mapHost = document.createElement('div');
  mapHost.className = 'map-host';
  mapHost.setAttribute('aria-label', 'Trip map');

  const sheet = document.createElement('section');
  sheet.className = 'bottom-sheet';
  sheet.dataset.state = 'input';

  const handle = document.createElement('div');
  handle.className = 'sheet-handle';
  handle.setAttribute('aria-label', 'Resize journey sheet');
  handle.append(document.createElement('span'));

  const compactSummary = document.createElement('button');
  compactSummary.type = 'button';
  compactSummary.className = 'compact-summary';
  compactSummary.hidden = true;
  compactSummary.setAttribute('aria-label', 'Open journey results');

  const formContainer = document.createElement('div');
  formContainer.className = 'sheet-form';

  const result = document.createElement('div');
  result.className = 'sheet-result';
  result.hidden = true;

  const body = document.createElement('div');
  body.className = 'sheet-body';
  body.append(formContainer, result);

  const status = document.createElement('p');
  status.className = 'status';
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;

  sheet.append(handle, compactSummary, body);
  app.replaceChildren(mapHost, sheet, status);
  return { mapHost, status, parts: { sheet, handle, compactSummary, formContainer, result } };
}

/** The loading line on the map. Errors and the empty prompt live in the sheet (ui/state.ts). */
export function setLoadingStatus(status: HTMLElement, text: string | null): void {
  status.hidden = text === null;
  status.textContent = text ?? '';
  status.className = text === null ? 'status' : 'status status-loading';
}
