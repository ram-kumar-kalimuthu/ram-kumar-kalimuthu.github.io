// One record per season. `css` colours the page, everything else is the paint on the palette.
// petal: from the heart to the rim. wood: ink, body, half light, light. cool / warm: what is mixed in
// for the shade and the sun. flowers / leaves: how much of the branch carries each. fall: share of
// falling leaves among petals. wash: how strong the watercolour behind the branch is.
// scene: the paint for the 3D scenes. low, mid, high: the ground from its lowest terrace up. deep and
// glow: the darkest shade, and the light thrown back into it. leafy: leaves among the small trees' blossom.
export const THEMES = {
  bloom: {
    name: 'Full bloom', short: 'Bloom', ja: '満開',
    css: { ground: '#ffffff', ink: '#141012', soft: '#5d5055', line: '#d9ccd0', accent: '#d0140f', bark: '#3c2b28' },
    top: '#ffffff', end: '#ffffff',
    petal: ['#b32a56', '#ea93ad', '#fbd8e0', '#fffcfa'], leaf: ['#6b3a26', '#a08a42', '#dfd598'], wilt: '#7a2136',
    wood: ['#2c151a', '#61413b', '#ad8f88', '#f3e8e2'], cool: '#ebc9d6', warm: '#fffdfa', washes: ['#8fc3dd', '#f39ab6', '#c22a5c'], wash: 0.62,
    pond: ['#ffffff', '#d7dee6', '#f7cfdb', '#ffffff'],
    shade: '#7d6f94', shadow: 0.16, flowers: 1, leaves: 0.1, fall: 0, wind: -15, count: 1,
    scene: { low: '#f19ab4', mid: '#fbe6e8', high: '#e4eef5', deep: '#8f7aa6', glow: '#f6b9c9', crown: '#f3b7c8', leafy: 0.04 }
  },
  sky: {
    name: 'Blue sky', short: 'Sky', ja: '青空',
    css: { ground: '#a9d6f3', ink: '#0d1a26', soft: '#2f4657', line: '#7fb8dc', accent: '#a90f38', bark: '#2f2a30' },
    top: '#7dbfeb', end: '#e3f3fc',
    petal: ['#b02a58', '#e892ad', '#fbd6df', '#ffffff'], leaf: ['#5a3a26', '#93903e', '#dcd795'], wilt: '#6d2140',
    wood: ['#15121b', '#3e3338', '#7d7389', '#d8d2d8'], cool: '#a9b8e4', warm: '#fffbf0', washes: ['#4f9fd2', '#ffffff', '#ffffff'], wash: 0.5,
    pond: ['#e3f3fc', '#6db3e2', '#ffffff', '#ffffff'],
    shade: '#1f4f78', shadow: 0, flowers: 1, leaves: 0.1, fall: 0, wind: -34, count: 1.1,
    scene: { low: '#f29fb9', mid: '#f7f3f8', high: '#c6e2f5', deep: '#6f7fbb', glow: '#fbcbd8', crown: '#f7c6d3', leafy: 0.04 }
  },
  leaves: {
    name: 'New leaves', short: 'Leaves', ja: '葉桜',
    css: { ground: '#e4f2d3', ink: '#122010', soft: '#43563c', line: '#a9c98c', accent: '#1f6f2f', bark: '#2e2a1c' },
    top: '#dcefc6', end: '#f3f9ea',
    petal: ['#a81f4e', '#e07c9c', '#f8cbd5', '#fffaf7'], leaf: ['#1f5a26', '#6fae34', '#dcec9a'], wilt: '#6b2a34',
    wood: ['#15130f', '#40352a', '#85796c', '#ddd3bd'], cool: '#cdcfc6', warm: '#fffef0', washes: ['#8fbf6a', '#e6df6e', '#3f8a35'], wash: 0.55,
    pond: ['#f3f9ea', '#a8cf8d', '#dff0c4', '#ffffff'],
    shade: '#5d8a3c', shadow: 0.16, flowers: 0.34, leaves: 1, fall: 0.42, wind: -20, count: 0.8,
    scene: { low: '#a6cf78', mid: '#eaf3d4', high: '#fbfaea', deep: '#6f8a66', glow: '#d3e8a4', crown: '#a9c873', leafy: 0.72 }
  },
  autumn: {
    name: 'Autumn', short: 'Autumn', ja: '桜紅葉',
    css: { ground: '#efe9f1', ink: '#1c1217', soft: '#54434e', line: '#c9b7c9', accent: '#a5121f', bark: '#33242a' },
    top: '#ece6f0', end: '#f8f4f8',
    petal: ['#a81f4e', '#e07c9c', '#f8cbd5', '#fffaf7'], leaf: ['#7d0f22', '#d64524', '#f6b64c'], wilt: '#4a1a1c',
    wood: ['#170f14', '#43302f', '#84707b', '#dccbc6'], cool: '#a78fb8', warm: '#fff3d6', washes: ['#a99bcf', '#f2a56f', '#b7231f'], wash: 0.62,
    pond: ['#f8f4f8', '#c5b3cb', '#f0b59a', '#fff3e0'],
    shade: '#7d5a7c', shadow: 0.16, flowers: 0, leaves: 1, fall: 1, wind: -26, count: 0.55,
    scene: { low: '#ea8350', mid: '#f7e0c8', high: '#e9e2f0', deep: '#76557f', glow: '#f8bd80', crown: '#e58a4e', leafy: 1 }
  },
  glass: {
    name: 'Clear glass', short: 'Glass', ja: '透明',
    css: { ground: '#f3dfe6', ink: '#160f13', soft: '#392a31', line: '#ffffff', accent: '#ae0e30', bark: '#3c2b28' },
    top: '#e9edf6', end: '#f7dfe7',
    petal: ['#b32a56', '#ea93ad', '#fbd8e0', '#fffcfa'], leaf: ['#6b3a26', '#a08a42', '#dfd598'], wilt: '#7a2136',
    wood: ['#2c151a', '#61413b', '#ad8f88', '#f3e8e2'], cool: '#ebc9d6', warm: '#fffdfa', washes: ['#8fc3dd', '#f39ab6', '#c22a5c'], wash: 0,
    pond: ['#f7dfe7', '#cfd9e8', '#f5bccd', '#ffffff'],
    shade: '#7d3f52', shadow: 0, flowers: 1, leaves: 0.1, fall: 0, wind: -17, count: 1,
    scene: { low: '#ee93ae', mid: '#fae3e8', high: '#e3e9f4', deep: '#8b709c', glow: '#f4b3c5', crown: '#f1b0c3', leafy: 0.04 }
  }
}
