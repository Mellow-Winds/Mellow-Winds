import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const read = path => readFileSync(path, 'utf8')
const colors = 'A8B8D8 A8C8C4 A1C795 D9A9B5 74B69A 73B7C6 719FD0 D6B574 C6AB70 D29A5F BF7866 919AC7'.split(' ')
const quotes = ['华光流彩万象新','只要你的渴望尚未平息，抬头应该可以看到那无光的闪耀','不到园林，怎知春色如许','深林幽谷之间，蔷薇伴月安绽','遇事不怒，吃饱睡足','愿逐月华流照君','需要晚风','纪念的螺壳里，仍存在着那年夏天的海','读万卷书，行万里路','愿我们走很远以后，仍会为一场晚霞停下脚步','前生何年枕石眠','岁月流转，唯有思念与归风不变']
const month = Number(new Intl.DateTimeFormat('en', {month:'numeric', timeZone:'Asia/Shanghai'}).format(new Date())) - 1
const repeat = (n, draw) => Array.from({length:n}, (_,i) => draw(i)).join('')
function landscape(m, dark) {
  const ink = dark ? '#edf2ff' : '#20324b'
  const hue = '#' + colors[m]
  const snow = [11,0,1].includes(m)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 248">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${dark?'#111c35':hue}"/><stop offset=".78" stop-color="${dark?hue:'#fff6e7'}"/></linearGradient>
    <clipPath id="frame"><rect width="960" height="248" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#frame)">
    <rect width="960" height="248" fill="url(#sky)"/>
    <circle cx="745" cy="98" r="52" fill="#fff8dc" opacity=".16"/>
    <circle cx="745" cy="98" r="36" fill="#fff8dc"/>
    <path fill="${hue}" d="M0 157L92 125 206 164 256 152 422 184 564 130 594 136 674 96 785 161 902 119 960 132V248H0"/>
    <path fill="#fff" opacity="${snow?.8:.18}" d="M604 131L674 96 729 128 680 111 693 126 657 111Z"/>
    <path fill="#293e59" opacity=".42" d="M0 146Q124 210 240 184T513 169L592 181 786 134 838 146 960 93V248H0"/>
    <path fill="#172d43" opacity=".86" d="M0 169Q180 190 277 222T625 210Q782 180 960 152V248H0"/>
    <g fill="none" stroke="#fff" opacity=".56">
      ${repeat(4,i=>`<path d="M-5 ${191+i*5} Q190 149 379 ${204+i*4} T782 197 T998 176"/>`)}
    </g>
    <g fill="${snow?'white':hue}">${repeat(48,i=>`<ellipse cx="${468+i*137%492}" cy="${i*71%179}" rx="${snow?1.5:4}" ry="1.5" transform="rotate(-17 ${468+i*137%492} ${i*71%179})"/>`)}</g>
    <g fill="${ink}">
    <text x="52" y="126" font-family="Georgia,serif" font-size="56">Mellow Winds</text></g>
  </g></svg>`
}

function load() {
  const api = (...args) => JSON.parse(execFileSync('gh',['api',...args],{encoding:'utf8'}))
  const query = '{user(login:"Mellow-Winds"){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionLevel}}}}}}'
  const levels = ['NONE','FIRST_QUARTILE','SECOND_QUARTILE','THIRD_QUARTILE','FOURTH_QUARTILE']
  const days = api('graphql','-f','query='+query).data.user.contributionsCollection.contributionCalendar.weeks.flatMap(w=>w.contributionDays.map(d=>[d.date,levels.indexOf(d.contributionLevel)]))
  // 每种活动取八条，保留完整时间和时区，统一排序后再截取。
  function search(path) {
    const result = api('search/'+path+'&per_page=8')
    if (result.incomplete_results || !Array.isArray(result.items)) throw Error('Incomplete GitHub search')
    return result.items
  }
  const commits = search('commits?q=author:Mellow-Winds+user:Mellow-Winds+is:public+-repo:Mellow-Winds/Mellow-Winds&sort=author-date&order=desc')
  // 使用创建时间，关闭或合并 PR 不改变原有顺序。
  const pulls = search('issues?q=author%3AMellow-Winds+is%3Apr+-user%3AMellow-Winds+is%3Apublic&sort=created')
  const events = [
    ...commits.map(c => [c.commit.author.date, c.repository.name+' '+c.sha.slice(0,7), c.html_url, c.commit.message.split('\n')[0]]),
    ...pulls.map(p => [p.created_at, p.repository_url.split('/').slice(-2).join('/')+' #'+p.number, p.html_url, p.title])
  ].sort((a,b) => Date.parse(b[0])-Date.parse(a[0])).slice(0,8)
  return {days,events}
}

if (process.argv.includes('--local')) {
  writeFileSync('assets/day.svg',landscape(month,false))
  writeFileSync('assets/night.svg',landscape(month,true))
  process.exit(0)
}
const {days,events} = load()
if(days.length<350 || days.some(([,n])=>n<0) || !events.length) throw Error('Incomplete profile data')
const offset = new Date(days[0][0]).getUTCDay()
const grid = days.map(([date,n],i)=>{
  const x = Math.floor((i+offset)/7)*18
  const y = (i+offset)%7*18+24
  const m = Number(date.slice(5,7))-1
  const label = date.endsWith('-01') ? `<text x="${x}" y="14" font-family="monospace" font-size="13" fill="#78859b">${date.slice(5,7)}</text>` : ''
  return label+`<rect x="${x}" y="${y}" width="15" height="15" rx="4" fill="${n?'#'+colors[m]:'#8995a6'}" opacity="${[.14,.36,.58,.8,1][n]}"/>`
}).join('\n')

// 只更新标记之间的内容，标记缺失或重复时停止，保护手写介绍。
let md = read('README.md')
function update(key, body) {
  const start = '<!-- '+key+':start -->', end = '<!-- '+key+':end -->'
  const a = md.indexOf(start), b = md.indexOf(end)
  if(a<0 || b<a || a!==md.lastIndexOf(start) || b!==md.lastIndexOf(end)) throw Error('Invalid markers: '+key)
  md = md.slice(0,a+start.length)+'\n'+body+'\n'+md.slice(b)
}
const escape = s => s.replace(/[&<>*_~\x60\[\]\\]/g,c=>'&#'+c.charCodeAt(0)+';')
const date = time => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date(time))
update('activity',events.map(([time,label,url,title]) =>
  `- ${date(time)}　[${escape(label)}](${url})　${escape(title)}`
).join('\n'))
update('calendar',`${days[0][0]} 至 ${days.at(-1)[0]}，共 **${days.filter(([,n])=>n).length}** 天有贡献。 [查看公开动态 ↗](https://github.com/Mellow-Winds?tab=overview)`)
update('quote','<p align="center">'+quotes[month]+'</p>')
writeFileSync('assets/year.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 154">'+grid+'</svg>')
writeFileSync('assets/day.svg',landscape(month,false))
writeFileSync('assets/night.svg',landscape(month,true))
writeFileSync('README.md',md.replaceAll('\r\n','\n'))
