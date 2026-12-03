/** Build message markup from text nodes. Unrecognized HTML stays literal. */
function element(tag, content) {
  const el = document.createElement(tag);
  if (content != null) el.append(content);
  return el;
}

let mathLibrary;
function math(tex, display) {
  const holder = element(display ? 'div' : 'span', tex);
  holder.className = display ? 'formula display-math' : 'formula';
  if (!tex || tex.length > 4096) return holder;
  mathLibrary ??= import('./vendor/katex-mathml.js');
  mathLibrary
    .then(({ render }) => {
      if (!holder.isConnected) return;
      try {
        render(tex, holder, {
          displayMode: display,
          output: 'mathml',
          trust: false,
          throwOnError: true,
          maxExpand: 150,
          maxSize: 15,
          strict: 'ignore'
        });
      } catch {
        holder.textContent = tex;
      }
    })
    .catch(() => {
      /* Source remains readable if the optional module fails. */
    });
  return holder;
}

function inline(source) {
  const fragment = document.createDocumentFragment();
  const tokens =
    /\\\((.+?)\\\)|\$([^$\n]+)\$|(`+)(.+?)\3|\*\*(.+?)\*\*|__(.+?)__|\*([^*\n]+)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let cursor = 0;
  for (const match of source.matchAll(tokens)) {
    fragment.append(source.slice(cursor, match.index));
    const [, latex, dollar, codeTicks, code, bold1, bold2, emphasis, label, url] = match;
    if (latex || dollar) fragment.append(math(latex || dollar, false));
    else if (codeTicks) fragment.append(element('code', code));
    else if (bold1 || bold2) fragment.append(element('strong', bold1 || bold2));
    else if (emphasis) fragment.append(element('em', emphasis));
    else {
      const a = element('a', label);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      fragment.append(a);
    }
    cursor = match.index + match[0].length;
  }
  fragment.append(source.slice(cursor));
  return fragment;
}

function cells(line) {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((s) => s.trim().replace(/\\\|/g, '|'));
}

export function renderRichText(text) {
  const root = document.createDocumentFragment();
  const lines = String(text).split(/\r?\n/);
  let paragraph, list;
  function reset() {
    paragraph = null;
    list = null;
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      reset();
      continue;
    }
    const fence = /^(`{3,}|~{3,})/.exec(line);
    if (fence) {
      reset();
      const code = [];
      while (++i < lines.length && !lines[i].trimStart().startsWith(fence[1])) code.push(lines[i]);
      root.append(element('pre', element('code', code.join('\n'))));
      continue;
    }
    if (line.startsWith('$$') || line.startsWith('\\[')) {
      reset();
      const end = line.startsWith('$$') ? '$$' : '\\]';
      let equation = line.slice(2);
      while (!equation.trimEnd().endsWith(end) && i + 1 < lines.length) equation += '\n' + lines[++i];
      root.append(
        math(
          equation
            .trimEnd()
            .replace(/(\$\$|\\\])$/, '')
            .trim(),
          true
        )
      );
      continue;
    }
    if (
      line.includes('|') &&
      lines[i + 1]?.includes('|') &&
      cells(lines[i + 1]).every((s) => /^:?-{3,}:?$/.test(s))
    ) {
      reset();
      const table = element('table'),
        header = table.createTHead().insertRow();
      const headings = cells(line);
      for (const cell of headings) header.append(element('th', inline(cell)));
      const body = table.createTBody();
      i++;
      while (i + 1 < lines.length && lines[i + 1].includes('|')) {
        const fields = cells(lines[++i]),
          row = body.insertRow();
        headings.forEach((_, j) => row.append(element('td', inline(fields[j] || ''))));
      }
      const container = element('div', table);
      container.className = 'table-scroll';
      root.append(container);
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)/.exec(line);
    if (heading) {
      reset();
      root.append(element('h' + Math.min(6, heading[1].length + 2), inline(heading[2])));
      continue;
    }
    const item = /^([-*•+]|\d+[.)])\s+(.+)/.exec(line);
    if (item) {
      paragraph = null;
      const tag = /\d/.test(item[1]) ? 'ol' : 'ul';
      if (list?.localName !== tag) {
        list = element(tag);
        root.append(list);
      }
      list.append(element('li', inline(item[2])));
      continue;
    }
    if (line.startsWith('> ')) {
      reset();
      root.append(element('blockquote', inline(line.slice(2))));
      continue;
    }
    list = null;
    if (!paragraph) {
      paragraph = element('p');
      root.append(paragraph);
    } else paragraph.append(element('br'));
    paragraph.append(inline(line));
  }
  return root;
}

// Format complete Markdown blocks while retaining incomplete code fences, tables
// and display equations as a single text node until their boundaries are known.
export function createStreamingText(container) {
  let unfinished = '',
    scan = 0,
    fence = '',
    mathEnd = '';
  const tail = document.createTextNode('');
  container.append(tail);
  return function append(delta) {
    unfinished += delta;
    let boundary = 0,
      end;
    while ((end = unfinished.indexOf('\n', scan)) !== -1) {
      const line = unfinished.slice(scan, end).trim();
      scan = end + 1;
      if (fence) {
        if (line.startsWith(fence)) fence = '';
      } else if (mathEnd) {
        if (line.endsWith(mathEnd)) mathEnd = '';
      } else if (/^(`{3,}|~{3,})/.test(line)) {
        fence = line.match(/^(`{3,}|~{3,})/)[1];
      } else if (line.startsWith('$$') || line.startsWith('\\[')) {
        const close = line.startsWith('$$') ? '$$' : '\\]';
        if (!line.slice(2).endsWith(close)) mathEnd = close;
      } else if (!line) {
        boundary = scan;
      }
    }
    if (boundary) {
      container.insertBefore(renderRichText(unfinished.slice(0, boundary)), tail);
      unfinished = unfinished.slice(boundary);
      scan -= boundary;
      tail.data = unfinished;
    } else {
      tail.appendData(delta);
    }
  };
}
