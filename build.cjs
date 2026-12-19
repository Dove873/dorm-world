const fs = require('node:fs')
const read = name => fs.readFileSync('src/' + name, 'utf8')
const tag = '<script src="three.min.js"></script>'
const source = read('index.html').replace('<script src="football.js"></script>',()=>'<script>'+read('football.js')+'</script>').replace('<script src="world.js"></script>',()=>'<script>'+read('world.js')+'</script>').replace('<script src="ballistics.js"></script><script>',()=>'<script>'+read('ballistics.js')).replace('</script><script src="online.js"></script><script src="shared.js"></script><script>', () => read('online.js')+'\n'+read('shared.js'))
if (!source.includes(tag)) throw new Error('未找到 Three.js 脚本标签')
const embedded=source.replace(/(basket|tennis|football|twilight|night|aerial|campus|dorm|hoops|swim)\.jpg/g,file=>'data:image/jpeg;base64,'+fs.readFileSync('src/'+file).toString('base64'))
const game = embedded.replace(tag, () => '<script>/*' + read('THREE-LICENSE.txt') + '*/\n' + read('three.min.js') + '\n</script>')
fs.mkdirSync('public', { recursive: true })
fs.writeFileSync('public/index.html', game)
