export function bindCodeCopy(root) {
  for (const block of root.querySelectorAll('pre')) {
    const code = block.querySelector('code');
    if (!code || !navigator.clipboard) continue;

    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    block.before(wrapper);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '코드 복사';
    button.setAttribute('aria-live', 'polite');
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent ?? '');
        button.textContent = '복사됨';
      } catch {
        button.textContent = '복사 실패';
      }
    });
    wrapper.append(button, block);
  }
}
