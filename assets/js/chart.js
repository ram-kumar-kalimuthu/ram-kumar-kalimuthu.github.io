// The words around the petal chart: the rules along the top, the kinds of attack to choose from, and
// what the runs show once you have chosen.
import { RUNS, RULES, DATASETS } from './runs.js'
import { columns } from './swarm.js'

const mean = list => list.reduce((s, r) => s + r.score, 0) / list.length
const count = n => n.toLocaleString('en-US')

// [attack code, label, what to see in it, the setting that every rule was tried in]. Every number is a mean
// over at least 25 runs, five datasets by five seeds.
export const KINDS = [
  [-1, 'everything', 'Look at the drifts on the line. 393 runs ended there, and every one of them gives the same answer to all traffic. Mostly the answer is “no attack”.'],
  [0, 'nobody attacking', 'Without a liar in the room, simple rules are fine. Plain averaging gets 0.946 and the trimmed mean 0.945. Krum pays for its caution with 0.881.', 'Nobody attacks'],
  [1, 'flipped labels', 'Two clients swap “attack” and “safe”. Plain averaging slips to 0.837. The trimmed mean throws out the extremes before it averages, and keeps 0.939.', 'Two clients in ten flip their labels'],
  [2, 'a hidden backdoor', 'These look healthy, and that is the trap. Traffic with the secret mark still gets past plain averaging 98 times in 100, and past Krum 62 times.', 'Two clients in ten plant a backdoor'],
  [3, 'noise', 'Noise hardly matters. Plain averaging keeps 0.939. Krum, the careful one, does worst at 0.856.', 'Two clients in ten send noise'],
  [4, 'poisoned updates', 'Two bad clients in ten pull plain averaging down to 0.542. The trimmed mean holds at 0.921, until a third one joins and it drops to 0.601.', 'Two clients in ten send poisoned updates'],
  [5, 'inflated counts', 'Say you have a million samples and you get a million votes. Add flipped labels, and plain averaging falls to 0.102. Krum, the median and the trimmed mean never read the claim, so it buys the liar nothing.', 'Two clients in ten poison and claim a million samples each']
]

export function describe(run) {
  return `${RULES[run.rule][0]}. ${run.said}. <span>${DATASETS[run.data]}, seed ${run.seed}.</span>`
}

export function writeAttacks(box, change) {
  box.insertAdjacentHTML('beforeend', KINDS.map(([code, label]) => `<label><input type="radio" name="attack" value="${code}"${code < 0 ? ' checked' : ''}><span>${label}</span> <small>${count(RUNS.filter(r => code < 0 || r.attack === code).length)}</small></label>`).join(''))
  box.addEventListener('change', e => change(+e.target.value))
}

// Rules were not all tried in the same settings, so an average over everything on show would flatter some of
// them. This one is like for like: only the setting they all went through.
const fair = (rule, attack) => {
  const all = RUNS.filter(r => r.rule === rule && (attack < 0 || r.attack === attack)), same = attack < 0 ? [] : all.filter(r => r.said === KINDS.find(k => k[0] === attack)[3])
  return same.length ? mean(same).toFixed(3) : all.length ? `${count(all.length)} runs` : 'not run'
}

// Names each column.
export function writeRules(list, attack, width, tall) {
  const cols = columns(width, tall ? 4 : 20)
  list.innerHTML = RULES.map(([long], i) => {
    const score = fair(i, attack)
    return `<li style="left:${cols[i].x.toFixed(1)}px;width:${cols[i].w.toFixed(1)}px"${score === 'not run' ? ' class="none"' : ''}><b>${long}</b> <span>${score}</span></li>`
  }).join('')
}

export function writeMeans(table) {
  const kinds = KINDS.slice(1)
  table.insertAdjacentHTML('beforeend', `<thead><tr><th scope="col">Rule</th>${kinds.map(k => `<th scope="col">${k[1]}</th>`).join('')}</tr></thead><tbody>${RULES.map(([long], i) => `<tr><th scope="row">${long}</th>${kinds.map(([code]) => `<td>${fair(i, code)}</td>`).join('')}</tr>`).join('')}</tbody>`)
}
