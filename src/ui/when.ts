// Departure picker: a calendar dropdown for the date plus hour, minute and AM/PM dropdowns.
// Its value is a local 24-hour "YYYY-MM-DDTHH:MM" string, the same shape the rest of the app uses.

export type WhenPicker = {
  element: HTMLElement;
  /** The date input; carries the id the field label points at. */
  dateInput: HTMLInputElement;
  getValue(): string;
  setValue(value: string): void;
  setDisabled(disabled: boolean): void;
};

const pad2 = (n: number) => String(n).padStart(2, '0');

function makeSelect(label: string, options: string[]): HTMLSelectElement {
  const select = document.createElement('select');
  select.setAttribute('aria-label', label);
  for (const text of options) select.add(new Option(text, text));
  return select;
}

export function createWhenPicker(id: string): WhenPicker {
  const dateInput = document.createElement('input');
  dateInput.type = 'date'; // the browser's own calendar dropdown
  dateInput.id = id;
  dateInput.required = true;

  const hour = makeSelect(
    'Hour',
    Array.from({ length: 12 }, (_, i) => String(i + 1)),
  );
  const minute = makeSelect(
    'Minute',
    Array.from({ length: 60 }, (_, i) => pad2(i)),
  );
  const period = makeSelect('AM or PM', ['AM', 'PM']);
  const colon = document.createElement('span');
  colon.textContent = ':';
  colon.setAttribute('aria-hidden', 'true');

  const time = document.createElement('div');
  time.className = 'when-time';
  time.append(hour, colon, minute, period);

  const element = document.createElement('div');
  element.className = 'when-picker';
  element.append(dateInput, time);

  return {
    element,
    dateInput,
    getValue() {
      if (!dateInput.value) return '';
      const h24 = (Number(hour.value) % 12) + (period.value === 'PM' ? 12 : 0);
      return `${dateInput.value}T${pad2(h24)}:${minute.value}`;
    },
    setValue(value) {
      const [date = '', clock = ''] = value.split('T');
      dateInput.value = date;
      const [h = 0, m = 0] = clock.split(':').map(Number);
      period.value = h >= 12 ? 'PM' : 'AM';
      hour.value = String(h % 12 || 12);
      minute.value = pad2(m);
    },
    setDisabled(disabled) {
      [dateInput, hour, minute, period].forEach((el) => (el.disabled = disabled));
    },
  };
}
