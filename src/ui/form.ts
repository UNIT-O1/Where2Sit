// Trip input form. Whitepaper 6.4, 6.6.
import { DEPARTURE_PRESET_SOON_MIN, DEPARTURE_PRESET_TOMORROW_HOUR } from '../config';
import { createWhenPicker } from './when';
import { departurePreset, type DeparturePreset } from '../core/tz';
import type { LatLon } from '../core/types';
import { createSuggester, isSearchable, type GeocodeResult } from '../services/geocode';
import type { TripInput } from '../trip';

export type { TripInput };

export type FormHandle = {
  setBusy(busy: boolean): void;
  /** Fills the form (e.g. from a shared link) without submitting it. */
  setValues(values: TripInput): void;
};

type LocationField = {
  wrapper: HTMLElement;
  input: HTMLInputElement;
  getValue(): string;
  getResolved(): GeocodeResult | undefined;
  setValue(value: string, resolved: GeocodeResult | undefined): void;
};

let nextId = 0;

/** An accessible combobox: free text with a debounced, keyboard-navigable place list. */
function textSpan(className: string, text: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function createLocationField(labelText: string, getBias?: () => LatLon | undefined): LocationField {
  const id = `sunside-loc-${nextId++}`;

  const wrapper = document.createElement('div');
  wrapper.className = 'location-field';

  const input = document.createElement('input');
  input.type = 'text';
  input.id = id;
  input.autocomplete = 'off';
  input.required = true;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', `${id}-listbox`);
  input.setAttribute('aria-label', labelText);
  input.setAttribute('aria-busy', 'false');

  // A ring that turns while a search is queued or in flight.
  const spinner = document.createElement('span');
  spinner.className = 'input-spinner';
  spinner.hidden = true;
  spinner.setAttribute('aria-hidden', 'true');

  const listbox = document.createElement('ul');
  listbox.id = `${id}-listbox`;
  listbox.className = 'listbox';
  listbox.role = 'listbox';
  listbox.hidden = true;

  wrapper.append(input, spinner, listbox);

  let results: GeocodeResult[] = [];
  let activeIndex = -1;
  let resolved: GeocodeResult | undefined;

  const closeList = () => {
    listbox.hidden = true;
    listbox.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    activeIndex = -1;
  };

  const setActive = (index: number) => {
    activeIndex = index;
    [...listbox.children].forEach((li, i) => li.classList.toggle('active', i === index));
    if (index >= 0) input.setAttribute('aria-activedescendant', `${id}-opt-${index}`);
    else input.removeAttribute('aria-activedescendant');
  };

  const select = (index: number) => {
    const place = results[index];
    if (!place) return;
    resolved = place;
    input.value = place.displayName;
    closeList();
  };

  const showNotice = (text: string) => {
    results = [];
    const li = document.createElement('li');
    li.className = 'listbox-notice';
    li.textContent = text;
    listbox.replaceChildren(li);
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
    activeIndex = -1;
  };

  const openList = (found: GeocodeResult[]) => {
    // A debounced search can resolve after the user has already moved on (e.g. clicked
    // Check); don't pop the list open over content that's no longer related to this field.
    if (document.activeElement !== input) return;
    if (found.length === 0) {
      showNotice('No places found. Check the spelling, or add a city or country.');
      return;
    }
    results = found;
    listbox.replaceChildren();
    found.forEach((place, i) => {
      const li = document.createElement('li');
      li.id = `${id}-opt-${i}`;
      li.role = 'option';
      li.append(textSpan('place-name', place.name ?? place.displayName));
      if (place.detail) li.append(textSpan('place-detail', place.detail));
      li.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus on input
      li.addEventListener('click', () => select(i));
      listbox.append(li);
    });
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    setActive(-1);
  };

  const suggester = createSuggester(
    (query, found) => (isSearchable(query) ? openList(found) : closeList()),
    () => {
      if (document.activeElement === input) {
        showNotice('Place search is unavailable right now. You can still press Check.');
      }
    },
    {
      getBias,
      onBusy(busy) {
        spinner.hidden = !busy;
        input.setAttribute('aria-busy', String(busy));
      },
    },
  );

  input.addEventListener('input', () => {
    resolved = undefined;
    suggester.input(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (listbox.hidden) return;
    if (e.key === 'Escape') closeList();
    if (results.length === 0) return; // only a notice is showing
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((activeIndex + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((activeIndex - 1 + results.length) % results.length);
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      select(activeIndex);
    }
  });

  wrapper.addEventListener('focusout', (e) => {
    if (!wrapper.contains(e.relatedTarget as Node | null)) closeList();
  });

  return {
    wrapper,
    input,
    getValue: () => input.value.trim(),
    getResolved: () => resolved,
    setValue(value, place) {
      // Drop any pending or open suggestions: they belong to what was in the field before.
      suggester.cancel();
      closeList();
      input.value = value;
      resolved = place;
    },
  };
}

/** A form row: label on the left, control on the right. */
function fieldRow(
  labelText: string,
  controlId: string,
  control: HTMLElement,
  extraClass = '',
): HTMLDivElement {
  const row = document.createElement('div');
  row.className = `field ${extraClass}`.trim();
  const label = document.createElement('label');
  label.htmlFor = controlId;
  label.textContent = labelText;
  row.append(label, control);
  return row;
}

function modeOption(value: TripInput['mode'], text: string, checked: boolean) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'sunside-mode';
  input.value = value;
  input.checked = checked;
  label.append(input, document.createTextNode(text));
  return { label, input };
}

export type FormOptions = {
  /** Where the user is, if known: places near it rank first in the start field. */
  getUserLocation?: () => LatLon | null;
};

export function initForm(
  container: HTMLElement,
  onSubmit: (input: TripInput) => void,
  onModeChange: (mode: TripInput['mode']) => void = () => {},
  { getUserLocation = () => null }: FormOptions = {},
): FormHandle {
  const form = document.createElement('form');

  const fromField = createLocationField('From', () => getUserLocation() ?? undefined);
  // Places near the start rank first when searching for the destination, else near the user.
  const toField = createLocationField(
    'To',
    () => fromField.getResolved() ?? getUserLocation() ?? undefined,
  );
  const fromRow = fieldRow('From', fromField.input.id, fromField.wrapper);
  const toRow = fieldRow('To', toField.input.id, toField.wrapper);

  // Screen-reader confirmation; the swap is otherwise silent.
  const swapNotice = document.createElement('p');
  swapNotice.className = 'sr-only';
  swapNotice.setAttribute('aria-live', 'polite');

  const swapButton = document.createElement('button');
  swapButton.type = 'button';
  swapButton.className = 'swap-button';
  swapButton.textContent = '⇆'; // ⇆, whitepaper 6.2's one allowed non-marker icon
  swapButton.setAttribute('aria-label', 'Swap from and to');
  swapButton.addEventListener('click', () => {
    const fromValue = fromField.getValue();
    const fromPlace = fromField.getResolved();
    fromField.setValue(toField.getValue(), toField.getResolved());
    toField.setValue(fromValue, fromPlace);
    swapNotice.textContent = `Swapped. From: ${fromField.getValue() || 'empty'}. To: ${toField.getValue() || 'empty'}.`;
  });

  const when = createWhenPicker('sunside-when');
  when.setValue(departurePreset('now', new Date())); // opens on the device's current date and time

  const modeGroup = document.createElement('div');
  modeGroup.className = 'mode-group';
  modeGroup.setAttribute('role', 'radiogroup');
  modeGroup.setAttribute('aria-label', 'Sun preference');
  const avoid = modeOption('avoid', 'Avoid sun', true);
  const seek = modeOption('seek', 'Seek sun', false);
  const avoidInput = avoid.input;
  const seekInput = seek.input;
  modeGroup.append(avoid.label, seek.label);

  const whenControls = document.createElement('div');
  whenControls.className = 'when-row';
  whenControls.append(when.element, modeGroup);

  // Presets read the clock of the From place's zone once it is picked (A13), else the device's.
  const presets = document.createElement('div');
  presets.className = 'presets';
  presets.setAttribute('role', 'group');
  presets.setAttribute('aria-label', 'Departure presets');
  const presetButtons = (
    [
      ['now', 'Now'],
      ['soon', `+${DEPARTURE_PRESET_SOON_MIN}m`],
      ['tomorrow', `Tomorrow ${DEPARTURE_PRESET_TOMORROW_HOUR} AM`],
    ] as [DeparturePreset, string][]
  ).map(([preset, text]) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.textContent = text;
    chip.addEventListener('click', () => {
      when.setValue(departurePreset(preset, new Date(), fromField.getResolved()));
    });
    presets.append(chip);
    return chip;
  });

  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.textContent = 'Time at the starting point.';

  const whenStack = document.createElement('div');
  whenStack.append(whenControls, presets, hint);
  const whenRow = fieldRow('When', when.dateInput.id, whenStack, 'field-when');

  const submitRow = document.createElement('div');
  submitRow.className = 'submit-row';
  const submitButton = document.createElement('button');
  submitButton.type = 'submit';
  submitButton.textContent = 'Check';
  submitRow.append(submitButton);

  form.append(fromRow, swapButton, swapNotice, toRow, whenRow, submitRow);
  container.append(form);

  const currentMode = (): TripInput['mode'] =>
    (form.querySelector('input[name="sunside-mode"]:checked') as HTMLInputElement).value === 'seek'
      ? 'seek'
      : 'avoid';

  // Switching modes never needs a new route: the caller just re-renders its result.
  modeGroup.addEventListener('change', () => onModeChange(currentMode()));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onSubmit({
      from: fromField.getValue(),
      to: toField.getValue(),
      fromPlace: fromField.getResolved(),
      toPlace: toField.getResolved(),
      departureLocal: when.getValue(),
      mode: currentMode(),
    });
  });

  return {
    setBusy(busy) {
      [
        fromField.input,
        toField.input,
        avoidInput,
        seekInput,
        submitButton,
        swapButton,
        ...presetButtons,
      ].forEach((el) => (el.disabled = busy));
      when.setDisabled(busy);
      submitButton.textContent = busy ? 'Checking…' : 'Check';
    },
    setValues(values) {
      fromField.setValue(values.from, values.fromPlace);
      toField.setValue(values.to, values.toPlace);
      when.setValue(values.departureLocal);
      (values.mode === 'seek' ? seekInput : avoidInput).checked = true;
    },
  };
}
