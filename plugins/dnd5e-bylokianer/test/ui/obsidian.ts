// A stand-in for the `obsidian` module in the UI tests: just enough of the classes and functions the
// renderers import to run them in happy-dom. Obsidian's npm package ships types only.

export class Component {
  load(): void {}
  unload(): void {}
  addChild<C extends Component>(child: C): C {
    return child;
  }
  removeChild<C extends Component>(child: C): C {
    child.unload();
    return child;
  }
  register(_cb: () => unknown): void {}
  registerEvent(_ref: unknown): void {}
  registerDomEvent(el: EventTarget, type: string, cb: EventListener): void {
    el.addEventListener(type, cb);
  }
}

export class ItemView extends Component {
  contentEl: HTMLElement = document.createElement('div');
  constructor(readonly leaf: unknown) {
    super();
  }
  getState(): Record<string, unknown> {
    return {};
  }
  setState(_state: unknown, _result: unknown): Promise<void> {
    return Promise.resolve();
  }
}

export class Modal extends Component {
  modalEl: HTMLElement = document.createElement('div');
  contentEl: HTMLElement = this.modalEl.createDiv();
  constructor(readonly app: unknown) {
    super();
  }
  open(): void {}
  close(): void {}
  setTitle(_title: string): this {
    return this;
  }
}

export class TFile {}

/** Every notice shown, newest last, so a test can check what the GM was told. */
export const notices: string[] = [];

export class Notice {
  constructor(message: string | DocumentFragment) {
    notices.push(typeof message === 'string' ? message : (message.textContent ?? ''));
  }
  hide(): void {}
}

export class AbstractInputSuggest<T> {
  constructor(_app: unknown, _input: HTMLInputElement) {}
  onSelect(_cb: (value: T) => void): this {
    return this;
  }
  close(): void {}
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait: number) {
  let timer: number | undefined;
  const run = (...args: A) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), wait);
  };
  run.cancel = () => window.clearTimeout(timer);
  return run;
}

export const Keymap = {
  isModEvent: (event: MouseEvent) => event.ctrlKey || event.metaKey,
};

/** Renders text as one paragraph, with `[[links]]` as Obsidian's internal links. */
export const MarkdownRenderer = {
  render(_app: unknown, markdown: string, el: HTMLElement): Promise<void> {
    const p = el.createEl('p');
    for (const part of markdown.split(/(\[\[[^\]]+\]\])/)) {
      const link = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(part);
      if (link === null) p.appendText(part);
      else {
        const target = link[1] ?? '';
        p.createEl('a', {
          cls: 'internal-link',
          text: link[2] ?? target,
          attr: { 'data-href': target },
        });
      }
    }
    return Promise.resolve();
  },
};

export function setIcon(el: HTMLElement, name: string): void {
  el.setAttribute('data-icon', name);
}

export function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+/g, '/');
}

export { parse as parseYaml } from 'yaml';

export class FuzzySuggestModal<T> extends Modal {
  setPlaceholder(_text: string): void {}
  getItems(): T[] {
    return [];
  }
}

/** Obsidian's settings row, enough for the dialogs: name, text, dropdown, buttons. */
export class Setting {
  readonly settingEl: HTMLElement;
  readonly controlEl: HTMLElement;
  constructor(parent: HTMLElement) {
    this.settingEl = parent.createDiv({ cls: 'setting-item' });
    this.settingEl.createDiv({ cls: 'setting-item-name' });
    this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
  }
  setName(name: string): this {
    this.settingEl.querySelector('.setting-item-name')?.setText(name);
    return this;
  }
  setDesc(_desc: string): this {
    return this;
  }
  setHeading(): this {
    this.settingEl.addClass('setting-item-heading');
    return this;
  }
  addText(cb: (text: TextComponent) => void): this {
    cb(new TextComponent(this.controlEl));
    return this;
  }
  addDropdown(cb: (dropdown: DropdownComponent) => void): this {
    cb(new DropdownComponent(this.controlEl));
    return this;
  }
  addButton(cb: (button: ButtonComponent) => void): this {
    cb(new ButtonComponent(this.controlEl));
    return this;
  }
  addToggle(cb: (toggle: ToggleComponent) => void): this {
    cb(new ToggleComponent(this.controlEl));
    return this;
  }
  addExtraButton(cb: (button: ButtonComponent) => void): this {
    cb(new ButtonComponent(this.controlEl, 'clickable-icon'));
    return this;
  }
}

class TextComponent {
  readonly inputEl: HTMLInputElement;
  constructor(parent: HTMLElement) {
    this.inputEl = parent.createEl('input', { type: 'text' });
  }
  setValue(value: string): this {
    this.inputEl.value = value;
    return this;
  }
  setPlaceholder(text: string): this {
    this.inputEl.placeholder = text;
    return this;
  }
  onChange(cb: (value: string) => unknown): this {
    this.inputEl.addEventListener('input', () => cb(this.inputEl.value));
    return this;
  }
}

class ToggleComponent {
  readonly toggleEl: HTMLInputElement;
  constructor(parent: HTMLElement) {
    this.toggleEl = parent.createEl('input', {
      cls: 'checkbox-container',
      attr: { type: 'checkbox' },
    });
  }
  setValue(on: boolean): this {
    this.toggleEl.checked = on;
    return this;
  }
  onChange(cb: (on: boolean) => unknown): this {
    this.toggleEl.addEventListener('change', () => cb(this.toggleEl.checked));
    return this;
  }
}

class DropdownComponent {
  readonly selectEl: HTMLSelectElement;
  constructor(parent: HTMLElement) {
    this.selectEl = parent.createEl('select');
  }
  addOption(value: string, label: string): this {
    this.selectEl.createEl('option', { text: label, attr: { value } });
    return this;
  }
  setValue(value: string): this {
    this.selectEl.value = value;
    return this;
  }
  onChange(cb: (value: string) => unknown): this {
    this.selectEl.addEventListener('change', () => cb(this.selectEl.value));
    return this;
  }
}

class ButtonComponent {
  readonly buttonEl: HTMLButtonElement;
  constructor(parent: HTMLElement, cls?: string) {
    this.buttonEl = parent.createEl('button', cls === undefined ? undefined : { cls });
  }
  setButtonText(text: string): this {
    this.buttonEl.setText(text);
    return this;
  }
  setCta(): this {
    this.buttonEl.addClass('mod-cta');
    return this;
  }
  setIcon(name: string): this {
    this.buttonEl.setAttribute('data-icon', name);
    return this;
  }
  setTooltip(text: string): this {
    this.buttonEl.setAttribute('aria-label', text);
    return this;
  }
  onClick(cb: () => unknown): this {
    this.buttonEl.addEventListener('click', () => cb());
    return this;
  }
}

/** The Live Preview state field; the dice editor extension only reads it. */
export const editorLivePreviewField = {};

/** The editor's file state field; the dice editor extension only reads it. */
export const editorInfoField = {};

/** Context menus: the items are kept so a test can pick one. */
export class Menu {
  static last: Menu | null = null;
  items: { title: string; click: () => void }[] = [];
  addItem(build: (item: MenuItem) => void): this {
    const entry = { title: '', click: () => undefined as void };
    const item: MenuItem = {
      setTitle: (title) => ((entry.title = title), item),
      onClick: (click) => ((entry.click = click), item),
    };
    build(item);
    this.items.push(entry);
    return this;
  }
  showAtMouseEvent(): void {
    Menu.last = this;
  }
}
interface MenuItem {
  setTitle(title: string): MenuItem;
  onClick(click: () => void): MenuItem;
}

export function getLanguage(): string {
  return 'en';
}

export class MarkdownView {}

export class MarkdownRenderChild extends Component {
  constructor(readonly containerEl: HTMLElement) {
    super();
  }
}

export class PluginSettingTab {
  containerEl: HTMLElement = document.createElement('div');
  constructor(
    readonly app: unknown,
    readonly plugin: unknown,
  ) {}
}

/** The plugin base: what `onload` registers is recorded, so a test can read the wiring. */
export class Plugin extends Component {
  registered = {
    commands: [] as string[],
    ribbon: [] as string[],
    views: [] as string[],
    codeBlocks: [] as string[],
    postProcessors: 0,
    editorExtensions: 0,
    settingTabs: 0,
  };
  constructor(readonly app: unknown) {
    super();
  }
  loadData(): Promise<unknown> {
    return Promise.resolve(null);
  }
  saveData(): Promise<void> {
    return Promise.resolve();
  }
  addCommand(command: { id: string }): void {
    this.registered.commands.push(command.id);
  }
  addRibbonIcon(icon: string): void {
    this.registered.ribbon.push(icon);
  }
  registerView(type: string): void {
    this.registered.views.push(type);
  }
  registerMarkdownCodeBlockProcessor(language: string): void {
    this.registered.codeBlocks.push(language);
  }
  registerMarkdownPostProcessor(): void {
    this.registered.postProcessors++;
  }
  registerEditorExtension(): void {
    this.registered.editorExtensions++;
  }
  addSettingTab(): void {
    this.registered.settingTabs++;
  }
  registerEvent(): void {}
}
