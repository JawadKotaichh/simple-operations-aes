export const byId = id => document.getElementById(id);
export const status = value => { byId('connected-status').textContent = value; };
export const field = (form, name) => form.elements.namedItem(name);
export const date = value => new Date(value).toLocaleString();

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function fail(message) {
  throw new Error(message);
}

export async function busy(control, action) {
  if (control.disabled) return;
  control.disabled = true;
  try {
    await action();
  } catch (error) {
    status(error?.publicMessage ?? (error && Object.getPrototypeOf(error) === Error.prototype ? error.message :
      'The operation failed. Check the connection and try again.'));
  } finally {
    control.disabled = false;
  }
}

export function button(text, action) {
  const control = element('button', text, 'secondary');
  control.type = 'button';
  control.addEventListener('click', () => void busy(control, action));
  return control;
}

export function click(id, action) {
  const control = byId(id);
  control.addEventListener('click', () => void busy(control, action));
}

export function submit(id, action) {
  const form = byId(id);
  form.addEventListener('submit', event => {
    event.preventDefault();
    void busy(event.submitter ?? form.querySelector('button'), () => action(form));
  });
}

export function download(data, name) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
