/** A one-shot modal for file operations. Escape and Cancel always leave the file alone. */
export function fileChoice<T extends string>(title: string, detail: string, choices: Record<T, string>): Promise<T | null> {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'm-auto w-[440px] max-w-[94vw] rounded-xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/30';
    const heading = document.createElement('h2');
    heading.className = 'text-base font-semibold';
    heading.textContent = title;
    dialog.setAttribute('aria-label', title);
    const message = document.createElement('p');
    message.className = 'text-sm my-3 break-words text-slate-600';
    message.textContent = detail;
    const actions = document.createElement('div');
    actions.className = 'flex flex-wrap justify-end gap-2 mt-5';
    const button = (label: string, result: string, primary = false) => {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'px-3 py-2 text-xs rounded-md font-medium ' +
        (primary ? 'bg-indigo-700 text-white hover:bg-indigo-600' : 'bg-slate-100 hover:bg-slate-200');
      control.textContent = label;
      control.onclick = () => dialog.close(result);
      actions.append(control);
    };
    button('Cancel', '');
    const keys = Object.keys(choices) as T[];
    keys.forEach((key, index) => button(choices[key], key, index === keys.length - 1));
    dialog.append(heading, message, actions);
    dialog.onclose = () => {
      dialog.remove();
      resolve(keys.find(key => key === dialog.returnValue) ?? null);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
