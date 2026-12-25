#!/bin/sh
# puts the page in one file: ./pack.sh out.html
cd "$(dirname "$0")" && node -e "
const fs = require('fs'), read = (f) => fs.readFileSync(f, 'utf8');
fs.writeFileSync(process.argv[1], read('index.html')
  .replace(/<link rel=\"stylesheet\" href=\"look.css\" \/>/, () => '<style>\n' + read('look.css') + '</style>')
  .replace(/<script src=\"(.*?)\"><\/script>/g, (_, f) => '<script>\n' + read(f) + '</script>'));
" "$1"
