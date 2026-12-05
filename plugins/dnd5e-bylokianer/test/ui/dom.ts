// Obsidian's DOM helpers (`createEl`, `createSvg`, `setCssProps` …) on happy-dom's prototypes, as
// Obsidian adds them to the browser's. Strict where Obsidian is strict: an array `cls` goes to
// `classList.add`, which throws on a token with a space — the bug that once hid the graph's nodes.

interface Info {
  cls?: string | string[];
  text?: string;
  href?: string;
  attr?: Record<string, string | number | boolean | null>;
  type?: string;
  value?: string;
  placeholder?: string;
}

/** `classList.add` as browsers do it: a token with a space throws (happy-dom lets it pass). */
function addClasses(el: Element, classes: readonly string[]): void {
  const bad = classes.find((c) => c === '' || /\s/.test(c));
  if (bad !== undefined) {
    throw new DOMException(`The token provided ('${bad}') contains HTML space characters`);
  }
  el.classList.add(...classes);
}

function apply(el: Element, info: Info = {}): void {
  if (Array.isArray(info.cls)) addClasses(el, info.cls);
  else if (info.cls !== undefined) el.setAttribute('class', info.cls);
  if (info.text !== undefined) el.textContent = info.text;
  if (info.href !== undefined) el.setAttribute('href', info.href);
  if (info.type !== undefined) el.setAttribute('type', info.type);
  if (info.placeholder !== undefined) el.setAttribute('placeholder', info.placeholder);
  for (const [key, value] of Object.entries(info.attr ?? {})) {
    if (value !== null && value !== false) el.setAttribute(key, String(value));
  }
  if (info.value !== undefined && 'value' in el) (el as HTMLInputElement).value = info.value;
}

function createEl(this: Node, tag: string, info?: Info | string): HTMLElement {
  const el = document.createElement(tag);
  apply(el, typeof info === 'string' ? { cls: info } : info);
  this.appendChild(el);
  return el;
}

function createSvg(this: Node, tag: string, info?: Info): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  apply(el, info);
  this.appendChild(el);
  return el;
}

const helpers = {
  createEl,
  createDiv(this: Node, info?: Info) {
    return createEl.call(this, 'div', info);
  },
  createSpan(this: Node, info?: Info) {
    return createEl.call(this, 'span', info);
  },
  createSvg,
  empty(this: Node) {
    while (this.firstChild) this.removeChild(this.firstChild);
  },
  appendText(this: Node, text: string) {
    this.appendChild(document.createTextNode(text));
  },
  addClass(this: Element, ...classes: string[]) {
    addClasses(this, classes);
  },
  removeClass(this: Element, ...classes: string[]) {
    this.classList.remove(...classes);
  },
  toggleClass(this: Element, cls: string, on: boolean) {
    this.classList.toggle(cls, on);
  },
  hasClass(this: Element, cls: string) {
    return this.classList.contains(cls);
  },
  setText(this: Element, text: string) {
    this.textContent = text;
  },
  setAttr(this: Element, key: string, value: string | number | boolean | null) {
    if (value === null || value === false) this.removeAttribute(key);
    else this.setAttribute(key, String(value));
  },
  setCssProps(this: HTMLElement, props: Record<string, string>) {
    for (const [key, value] of Object.entries(props)) this.style.setProperty(key, value);
  },
  setCssStyles(this: HTMLElement, styles: Partial<CSSStyleDeclaration>) {
    Object.assign(this.style, styles);
  },
  hide(this: HTMLElement) {
    this.setCssProps({ display: 'none' });
  },
  instanceOf(this: Node, type: abstract new () => unknown) {
    return this instanceof type;
  },
};

for (const [name, fn] of Object.entries(helpers)) {
  Object.defineProperty(Node.prototype, name, { value: fn, configurable: true, writable: true });
}

// `UIEvent.targetNode`: the event's target as a node, which Obsidian adds to the browser's events.
Object.defineProperty(Event.prototype, 'targetNode', {
  get(this: Event) {
    return this.target instanceof Node ? this.target : null;
  },
  configurable: true,
});

const globals: Record<string, unknown> = {
  createDiv: (info?: Info) => createEl.call(document.createDocumentFragment(), 'div', info),
  createSpan: (info?: Info) => createEl.call(document.createDocumentFragment(), 'span', info),
  createFragment: () => document.createDocumentFragment(),
  activeDocument: document,
  activeWindow: window,
};
for (const [name, value] of Object.entries(globals)) {
  Object.defineProperty(window, name, { value, configurable: true, writable: true });
}

const FIELDS = ['input', 'select', 'textarea'];

/** What a form control holds now, beyond its attributes: its value, a ticked box, a picked option. */
function state(node: Element, show: (text: string) => string): string[] {
  const out: string[] = [];
  if (FIELDS.includes(node.localName)) {
    out.push(`value=${JSON.stringify(show((node as HTMLInputElement).value))}`);
  }
  if (node.localName === 'input' && (node as HTMLInputElement).checked) out.push(':checked');
  if (node.localName === 'option' && (node as HTMLOptionElement).selected) out.push(':selected');
  return out;
}

const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;

/** The trimmed text of a text node; '' for anything else or blank text. */
const textOf = (node: Node) =>
  node.nodeType === Node.TEXT_NODE ? (node.textContent ?? '').trim() : '';

/**
 * The DOM below an element as text for snapshots, without `innerHTML`: one line per element,
 * indented two spaces per depth — `tag.classes` (sorted), `[name=value]` per other attribute
 * (sorted), the state of a form control (`value=…`, `:checked`, `:selected`). An element's only
 * text stays on its line; text beside child elements gets a line of its own, in document order.
 * `show` maps every text and value before it is written (to hide data texts, say).
 */
export function domShape(el: Element, show: (text: string) => string = (s) => s): string {
  const lines: string[] = [];
  const walk = (node: Element, depth: number) => {
    const classes = [...node.classList].sort().map((c) => `.${c}`);
    const attrs = [...node.attributes]
      .filter((a) => a.name !== 'class')
      .map((a) => `[${a.name}=${a.value}]`)
      .sort();
    const head = [node.localName + classes.join(''), ...attrs, ...state(node, show)];
    const kids = [...node.childNodes].filter((c) => isElement(c) || textOf(c) !== '');
    const [only] = kids;
    if (kids.length === 1 && only !== undefined && !isElement(only)) {
      head.push(JSON.stringify(show(textOf(only))));
      lines.push('  '.repeat(depth) + head.join(' '));
      return;
    }
    lines.push('  '.repeat(depth) + head.join(' '));
    for (const kid of kids) {
      if (isElement(kid)) walk(kid, depth + 1);
      else lines.push(`${'  '.repeat(depth + 1)}${JSON.stringify(show(textOf(kid)))}`);
    }
  };
  walk(el, 0);
  return lines.join('\n');
}
