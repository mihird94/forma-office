export function field(parent, label, { min, max, step = 1, defaultValue = 0 }, change) {
  const row = document.createElement('div');
  row.className = 'develop-field';
  const heading = document.createElement('div');
  heading.className = 'develop-field-heading';
  const caption = document.createElement('span');
  caption.textContent = label;
  const readout = document.createElement('output');
  heading.append(caption, readout);
  const input = document.createElement('input');
  input.type = 'range';
  input.setAttribute('aria-label', label);
  input.title = 'Double-click to reset';
  Object.assign(input, { min, max, step });
  input.oninput = () => change(Number(input.value), false);
  input.onchange = () => change(Number(input.value), true);
  input.ondblclick = () => {
    input.value = String(defaultValue);
    change(defaultValue, true);
  };
  caption.ondblclick = () => {
    input.value = String(defaultValue);
    change(defaultValue, true);
  };
  row.append(heading, input);
  parent.append(row);
  return {
    input,
    sync(value, disabled) {
      input.value = String(value);
      input.disabled = disabled;
      readout.textContent = Number(value.toFixed(2)).toString();
    },
  };
}

export function button(parent, label, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.onclick = action;
  parent.append(element);
  return element;
}

export function toolbar(parent) {
  const row = document.createElement('div');
  row.className = 'develop-buttons';
  parent.append(row);
  return row;
}

export function section(parent, name) {
  const wrapper = document.createElement('details');
  wrapper.className = 'develop-group';
  const title = document.createElement('summary');
  title.textContent = name;
  wrapper.append(title);
  parent.append(wrapper);
  return wrapper;
}

export function select(parent, label, values, change) {
  const select = document.createElement('select');
  select.setAttribute('aria-label', label);
  select.replaceChildren(...values.map(([value, display]) => new Option(display, value)));
  select.onchange = () => change(select.value);
  parent.append(select);
  return select;
}

export function toggle(parent, label, change) {
  const row = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.onchange = () => change(input.checked);
  row.append(input, label);
  parent.append(row);
  return input;
}

export function filePicker(parent, accept, change, multiple = false) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = multiple;
  input.hidden = true;
  input.onchange = () => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length) void change(files);
  };
  parent.append(input);
  return input;
}

export const titleCase = value => value[0].toUpperCase() + value.slice(1);
export const bounded = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export function stagePoint(event, stage) {
  const bounds = stage.getBoundingClientRect();
  return [
    bounded((event.clientX - bounds.left) / bounds.width),
    bounded((event.clientY - bounds.top) / bounds.height),
  ];
}
