export const categoryIcons = {
  folder: '폴더', book: '책', code: '코드', cpu: 'CPU', network: '네트워크',
  database: '데이터베이스', layers: '레이어', terminal: '터미널',
  'graduation-cap': '학습', bot: '로봇',
};

const files = import.meta.glob('/node_modules/lucide-static/icons/{folder,book,code,cpu,network,database,layers,terminal,graduation-cap,bot}.svg', {
  eager: true, query: '?raw', import: 'default',
});

export function categorySvg(name) {
  return files['/node_modules/lucide-static/icons/' + name + '.svg'];
}
