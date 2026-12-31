function highlighted(children) {
  const result = [];
  let marked;
  for (const child of children) {
    if (child.type !== 'text') {
      (marked ?? result).push(child);
      continue;
    }
    const parts = child.value.split('==');
    for (const [index, value] of parts.entries()) {
      if (index && marked) {
        result.push(marked.length ? { type: 'element', tagName: 'mark', properties: {}, children: marked } : { type: 'text', value: '====' });
        marked = undefined;
      } else if (index) marked = [];
      if (value) (marked ?? result).push({ type: 'text', value });
    }
  }
  if (marked) result.push({ type: 'text', value: '==' }, ...marked);
  return result;
}

export default {
  name: 'note-formatting',
  element: {
    filter: ['blockquote', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'td', 'th', 'strong', 'em', 'del'],
    visit(node, context) {
      if (node.tagName === 'blockquote') {
        const first = node.children.find((child) => child.type === 'element' && child.tagName === 'p');
        const text = first?.children[0];
        if (text?.type === 'text' && /^\[!NOTE\](?:\n|$)/i.test(text.value)) {
          context.replaceNode(node, {
            ...node, tagName: 'aside', properties: { className: ['note-callout'], ariaLabel: '참고' },
            children: node.children.map((child) => child === first
              ? { ...first, children: [{ ...text, value: text.value.replace(/^\[!NOTE\]\n?/i, '') }, ...first.children.slice(1)] }
              : child),
          });
        }
      } else if (node.children.some((child) => child.type === 'text' && child.value.includes('=='))) {
        context.replaceNode(node, { ...node, children: highlighted(node.children) });
      }
    },
  },
};
