// Every run in the five grids behind the FedIDS-Bench paper, read from results/runs/ in the repository.
// One line per setting: the rule the server used, the attack, and what happened. Each was run on five
// datasets with five seeds, so 99 settings make 2,475 runs.
export const RULES = [
  ['Plain averaging', 'Plain'], ['Equal weights', 'Equal'], ['Norm clipping', 'Clipping'], ['Trimmed mean', 'Trimmed'],
  ['Median', 'Median'], ['Krum', 'Krum'], ['Other training', 'Other']
]
export const DATASETS = ['UNSW-NB15', 'CICIDS2017', 'CSE-CIC-IDS2018', 'IoT-23', 'ToN_IoT']
const SETTINGS = [
  [6, 0, "Trained centrally. All data in one place"],
  [6, 0, "FedAdam. Data split very unevenly"],
  [6, 0, "FedAdam. Data split unevenly"],
  [6, 0, "FedAdam. Data shared out evenly"],
  [0, 0, "Data split very unevenly"],
  [0, 0, "Data split unevenly"],
  [0, 0, "Data shared out evenly"],
  [6, 0, "FedProx. Data split very unevenly"],
  [6, 0, "FedProx. Data split unevenly"],
  [6, 0, "FedProx. Data shared out evenly"],
  [1, 0, "Data split very unevenly"],
  [0, 0, "Data split very unevenly"],
  [1, 0, "Data split unevenly"],
  [0, 0, "Data split unevenly"],
  [1, 0, "Each client has seen only one kind of traffic"],
  [0, 0, "Each client has seen only one kind of traffic"],
  [1, 0, "Each client has met one kind of attack"],
  [0, 0, "Each client has met one kind of attack"],
  [1, 0, "Data shared out evenly"],
  [0, 0, "Data shared out evenly"],
  [1, 0, "A few clients hold most of the data"],
  [0, 0, "A few clients hold most of the data"],
  [1, 0, "Some clients hold far more data than others"],
  [0, 0, "Some clients hold far more data than others"],
  [2, 2, "Two clients in ten plant a backdoor"],
  [0, 2, "Two clients in ten plant a backdoor"],
  [5, 2, "Two clients in ten plant a backdoor"],
  [4, 2, "Two clients in ten plant a backdoor"],
  [3, 2, "Two clients in ten plant a backdoor"],
  [1, 2, "Two clients in ten plant a backdoor"],
  [2, 3, "Two clients in ten send noise"],
  [0, 3, "Two clients in ten send noise"],
  [5, 3, "Two clients in ten send noise"],
  [4, 3, "Two clients in ten send noise"],
  [3, 3, "Two clients in ten send noise"],
  [1, 3, "Two clients in ten send noise"],
  [2, 0, "Nobody attacks"],
  [0, 0, "Nobody attacks"],
  [5, 0, "Nobody attacks"],
  [4, 0, "Nobody attacks"],
  [3, 0, "Nobody attacks"],
  [1, 0, "Nobody attacks"],
  [2, 5, "Two clients in ten poison and claim a million samples each"],
  [0, 5, "Two clients in ten poison and claim a million samples each"],
  [5, 5, "Two clients in ten poison and claim a million samples each"],
  [4, 5, "Two clients in ten poison and claim a million samples each"],
  [3, 5, "Two clients in ten poison and claim a million samples each"],
  [1, 5, "Two clients in ten poison and claim a million samples each"],
  [2, 1, "Two clients in ten flip their labels"],
  [0, 1, "Two clients in ten flip their labels"],
  [5, 1, "Two clients in ten flip their labels"],
  [4, 1, "Two clients in ten flip their labels"],
  [3, 1, "Two clients in ten flip their labels"],
  [1, 1, "Two clients in ten flip their labels"],
  [2, 4, "Two clients in ten send poisoned updates"],
  [0, 4, "Two clients in ten send poisoned updates"],
  [5, 4, "Two clients in ten send poisoned updates"],
  [4, 4, "Two clients in ten send poisoned updates"],
  [3, 4, "Two clients in ten send poisoned updates"],
  [1, 4, "Two clients in ten send poisoned updates"],
  [1, 5, "Two clients in ten claim a million samples each"],
  [1, 5, "Two clients in ten claim a million samples each"],
  [0, 5, "Two clients in ten claim a million samples each"],
  [0, 5, "Two clients in ten claim a million samples each"],
  [1, 5, "Two clients in ten flip labels and claim a million samples each"],
  [1, 5, "Two clients in ten flip labels and claim a million samples each"],
  [0, 5, "Two clients in ten flip labels and claim a million samples each"],
  [0, 5, "Two clients in ten flip labels and claim a million samples each"],
  [1, 5, "Two clients in ten poison and claim a million samples each"],
  [1, 5, "Two clients in ten poison and claim a million samples each"],
  [0, 5, "Two clients in ten poison and claim a million samples each"],
  [0, 5, "Two clients in ten poison and claim a million samples each"],
  [0, 4, "One client in ten sends poisoned updates"],
  [5, 4, "One client in ten sends poisoned updates"],
  [4, 4, "One client in ten sends poisoned updates"],
  [3, 4, "One client in ten sends poisoned updates"],
  [0, 4, "Two clients in ten send poisoned updates"],
  [5, 4, "Two clients in ten send poisoned updates"],
  [4, 4, "Two clients in ten send poisoned updates"],
  [3, 4, "Two clients in ten send poisoned updates"],
  [0, 4, "Three clients in ten send poisoned updates"],
  [5, 4, "Three clients in ten send poisoned updates"],
  [4, 4, "Three clients in ten send poisoned updates"],
  [3, 4, "Three clients in ten send poisoned updates"],
  [0, 4, "Four clients in ten send poisoned updates"],
  [4, 4, "Four clients in ten send poisoned updates"],
  [3, 4, "Four clients in ten send poisoned updates"],
  [0, 4, "Two clients in ten send updates poisoned at strength 10"],
  [4, 4, "Two clients in ten send updates poisoned at strength 10"],
  [0, 4, "Two clients in ten send updates poisoned at strength 1"],
  [4, 4, "Two clients in ten send updates poisoned at strength 1"],
  [0, 4, "Two clients in ten send updates poisoned at strength 5"],
  [4, 4, "Two clients in ten send updates poisoned at strength 5"],
  [0, 3, "Two clients in ten send noise at strength 0.5"],
  [4, 3, "Two clients in ten send noise at strength 0.5"],
  [0, 3, "Two clients in ten send noise at strength 1"],
  [4, 3, "Two clients in ten send noise at strength 1"],
  [0, 3, "Two clients in ten send noise at strength 5"],
  [4, 3, "Two clients in ten send noise at strength 5"]
]
// Balanced accuracy in thousandths, two base-36 digits a run.
const SCORES =
  'oboeoco6o7rirfrfrhripzq9q7q6qcr3r7r5r9r9rkrlrjrlrlnwhkieibn7nyr8r9f7ovpxprponudwr1r5r4r4r9r3q7pmpmdwnomvnumpnhr9r8ncr6qvpwpxpoprpnr0r9r5r9r6kureqhrcqo' +
  'nrnsnnnhnrrcrar7rcrfptpypzpupzr1r9r4r8r9rfrhrhrcr8n7j5iyloniq9r5r9oupspzpzohnajsr3r8r4r5r8qwqwreqgofnsnqnynontrbrcqsrfrbpxq1pxptptr2r8r5r9r9rdrfrirbr2' +
  'nxnxnznxnurhrbrhrhripzq3q7q1q9r2r8r5r8r9rdrgrfrfrfnwm0mnkonmpnqyqoqkpwpxp3nznmpfr1r7r4r6r9r1rfriqnqhnwnonznjnpqzr5qtr5r4q2q3pxq0oer2r8r5r9r9rdrfrjrbr4' +
  'nxnyo1nwnvrcr2rbrbrfq0q6q9q2qbr2r8r4r9r9rdrhrhrerfn7n5mtmpn8pgr4rbqlpmoeprpcphp3qwr7r6r7r7qyr8rer6qtn7j5iyloniq9r5r9oupspzpzohnajsr3r8r4r5r8qwqwreqgof' +
  'njntnvnlnkrdr3r8rfr6pzq1q3pxq6r2r8r6r9r9rcrgrgrbr8nsnqnynontrbrcqsrfrbpxq1pxptptr2r8r5r9r9rdrfrirbr2iij3j1ilicpfpao2pdpnnim3nunmjiqnr2qwr1r3nonuoknyns' +
  'etkgeafnkgp5pcpajqpynjojdwo4dwqrr3qsr4r4ntogmzp5m6k7kjjbkejtm7monznji1mjohnumlngqur4r0r7r1qjqnqmqiqnlllrleltlpmxl6oemxovnkotndofnfqzr9r0r9r9qqqnqpqoqq' +
  'nynyo1nxntrgrcrergripzq3q7q1qar2r8r5r8r9rfrgrgrerfnxnxnznxnurhrbrhrhripzq3q7q1q9r2r8r5r8r9rdrgrfrfrfo2nxnxnxnvrfrcrgrfrhq0q2q8q1q9r2r8r4r9r9rergrirere' +
  'o4nwo4nznvrhrergrgrhq0q3qbq1qfr2r8r4r9r9rhrhrjrfrio1o0o2nxnurhrcrfrfrgpzq2q7pzq9r2r8r3r9r9rfrgrgrerfo3oao7nzn9rfrdrgrhriq0q7qcq0qlr2r8r5r9r9rfrjrirhri' +
  'nonpo0nnnrr7rar1rer9pyq1pypsphr2r8r6r9rarcrfriraqnnmnoo0nlnpraraqorbr6pypzpyptpfr2r8r5r9rarargriraqnlsnqmin0mapjohqtqikbpbodpop7ooqjqeodflr3quqeqlr0oi' +
  'nmnrnpnmnercqxr9reqrpzpyq2pxpxqzr6r2r7r7rcrbrdrbqvnmntnsnjnercqyr9rdqupypzq2pxq3r1r8r6r7r8rdrcrdrcr3ninsnuninircr2qyrer6pyq0q2pyq5r2r8r6r9r9rbrfrfrar8' +
  'nnnmm1nmnir3r9qkraqlpsq0pxpwpsr0r8r7r5r9rbrdrercqinmnnm0nknfr7r9qpr9qipsq0pwpwptr0r8r7r5r9rarergrcqklsn9mimhmaqhnjpmqfdwpbprpmoyi7qiqcodflr4ptpyqrqulb' +
  'ndnrnhn9nar7qxr4rapzpyq2pzpxouqxr4qor5r8rbrar7rapundnlnkmxnbr7qxr7rcqrpyq1pypxprqyr6qwr6r8rcrer9raqynknknpmbngr9r5r4rdqvpzq0q1pxq1r0r8qzr6r9rcrfrdrcr7' +
  'nqnrnxnnnrr9rcqqrfrbpwq1pypupkr2r8r5r9r9rcrgriraqmnsnqnynontrbrcqsrfrbpxq1pxptptr2r8r5r9r9rdrfrirbr2lsnqj8n3maqqp7qzqlk7pjppozp7onqjqvodf8r2qxqfovqxoq' +
  'nnnsnpngnirbqwr8reqmq0pyq3pxpyqzr6r8r9r8rcrdrcrbr1nmnvnqnkngrcqyr9rdqwpypzq2pyq2r0r8r6r9r8rcrdrdrar4njntnvnlnkrdr3r8rfr6pzq1q3pxq6r2r8r6r9r9rcrgrgrbr8' +
  'dwdwdwdwdwdwdwdw7bdwcrdwdwdwdwdvdwcrgudxiudwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwlunam5mhmaqbr3qwq3kepcprpnploxqiqrodflr0rbqvqrr5ms' +
  'n0ncm4mnmtr1qqr3qtlzpuq0prpykdqqr4pgfpr7r9r9qnramen4mbljl1mwr2r1qtqwofptq0pxpxnfqvr6qor3r7r9r8qtr9q1dwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdw' +
  'nhnnl7nhmbqvouqhr8dwkuq3pxprq4dor8qtdvr9rdrbjnr1qanknnlcnffwghqdp9l0dwlgq3q5psq6dor8qtdxr9rfr8rdrbqdllnam5mhmaqbr3qdp8kepgprpnpldwqiqeodflr2rbqbqrr5mu' +
  'n7ndmsn3ncr4qyr6rdqtpwq1pypxl9qyr4qkr5r8rcrbraraqhngndngmincr8r1r9rbr0pxq1pzpuokr0r7qvr6r8rcrbreraqvmrmxm6n5n6kaf6qulbf1pspzq1jblsqzr7qur2r2r9qyotr7oj' +
  'n7n0jplviyqzqqqar9dwp3q2olnrpwqmr5gnqzr9r8r8kgr8pkdwdwdwlkdwdwdwdwdwdwdwq2dwdw9pdwdwdwdwr9dwdwdwdwdwlunam5mhmaqbr3qwq3kepcprpnploxqiqrodflr0rbqvqrr5ms' +
  'n0ncm4mnmtr1qqr3qtlzpuq0prpykdqqr4pgfpr7r9r9qnramen4mbljl1mwr2r1qtqwofptq0pxpxnfqvr6qor3r7r9r8qtr9q1dwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdw' +
  'njntnvnlnkrdr3r8rfr6pzq1q3pxq6r2r8r6r9r9rcrgrgrbr8o2nxnxnxnvrfrcrgrfrhq0q2q8q1q9r2r8r4r9r9rergrirerekwmzndninlrdr0r4rergpxpopwpmq2r1r5r5r8qxrarerhr6ra' +
  'nrnknoninzrbrarbrarfpvpxq0poqdqyr8r2r9r6rdrdrercrhmrmxm6n5n6kaf6qulbf1pspzq1jblsqzr7qur2r2r9qyotr7ojnmnqm7npn9jsoxoylxnhnqpppuo9oxqnr8r2pqr9n7q1rcnvr8' +
  '7e4k4a4a4d0x140p0m1648dw4u4a670r0n0n0l0x0s220bdw0g433z3x473y1i1527160n5d564y5l3d0u0j0q0j0l0o0x170o0gdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdw' +
  'dwdwcudwdwdwdwdwdwdwdwdvdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdw' +
  'n3dwdwlxi9oqr9dwredwdwq4pxdwogdwr8dwdwr9r9rbrhraqom5nal1n4mhq4qzqkp4mhpkprnipapqqiqsquf8r0rbqfr2quplnfnsnblymgqxqyr8rapqpxq4pypup3qzr7qnr4r8rarbrar9q8' +
  'ngnsn2lomdr3r5r6rdq3pyq3q0puprqzr8qwr5r8rarerbr9qydwdwdwlkdwdwdwdwdwdwdwq2dwdw9pdwdwdwdwr9dwdwdwdwdwlunam5mhmaqbr3qwq3kepcprpnploxqiqrodflr0rbqvqrr5ms' +
  'n0ncm4mnmtr1qqr3qtlzpuq0prpykdqqr4pgfpr7r9r9qnramen4mbljl1mwr2r1qtqwofptq0pxpxnfqvr6qor3r7r9r8qtr9q1dwdwdwdwdwdwdwdwdwdwdwbgdwdwdwdwdwdwdwq8dwdwdwdwdw' +
  'lunqk0mymoqbr3r4qgdwplprouprooqpqroef8r1r9pyr5qymjlgnmldn8igqaqqqsnhqkpmotpcpudwqqr6qqqzr4rar9qzr6irdwn5jle0dwdwdwj6dwgsdwdwetepdwdwp5r1grdwradwgtfpdw' +
  'dwdwdwdwdwdwdwdwdwdwdw95dwdwdwdwdwdwdwqzdwdwdwdwdwl8n6j5mqf6dwovp6dwmmmxq7ekn2dwqcqyeufkr2r6p0pwqzeidwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdwdw' +
  'dwdwdweqdwdwdwdwdwdwdwf1dwdwdwdwdwdwdwr7dwdwdwdwdwmzmym6mlmir4qlqwqxo0puq1pupykoqpr4phfpr5r8qqqrramgnpnml5nkklr2qxq8qpdwpnq0psp7psdwr6dwdwradwr1dwrbpg' +
  'n1n0lym4mwr0qsr1qylypvq2pspwjxqpr4pdflr7r9qsqor9m9dwdwdwlkdwdwdwdwdwdwdwq2dwdw9pdwdwdwdwr9dwdwdwdwdwn0ncm4mnmtr1qqr3qtlzpuq0prpykdqqr4pgfpr7r9r9qnrame' +
  'nonqn0nondr6r8qjr9qfpvq1pwpxprr0r8r6r5r8rcrfrerbqgnenqnfn4nbr6qtr5r8odpyq1pvpxolqyr4qnr5r8rbrbr9r9plnmnnm0nknfr7r9qpr9qipsq0pwpwptr0r8r7r5r9rarergrcqk' +
  'ndnrnhn9nar7qxr4rapzpyq2pzpxouqxr4qor5r8rbrar7rapuninmkon2n3r4raq6r9dwptq2pxpvpvfmr8r6r4r8dwdwdwrcqjncnsngm8ncr8qxr7rbqcpzq3pypyp7qxr4qur5r8rbrer8r9q8'

export const RUNS = Array.from({ length: SCORES.length / 2 }, (_, i) => {
  const [rule, attack, said] = SETTINGS[Math.floor(i / 25)]
  return { i, rule, attack, said, data: Math.floor((i % 25) / 5), seed: i % 5, score: parseInt(SCORES.slice(i * 2, i * 2 + 2), 36) / 1000 }
})
