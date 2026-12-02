/* 晚潮岛 · 单一事实来源
 *
 * apps      哪个软件、什么状态、去哪
 * places    在哪个建筑/遗迹、如何被选中
 * districts 分区
 * plots     地块容量、占用、保护区
 *
 * 规则：目录、3D 拾取、详情卡、深链都读这里，不许各自维护。
 * 稳定 id 永不改名；迁移用 placeAliases。
 */

export const apps = [
  {
    id: 'fapiaohe',
    name: '发票盒',
    status: 'live',
    url: 'https://fapiaohe.wayne-apps.online',
    description: '发票归档与报销追踪。数电票解析、多用户账本、附件留档。',
    actionLabel: '打开发票盒',
    placeId: 'tax',            // 岛上的落点
    since: '2026-11',
  },
  {
    id: 'ming',
    name: 'ming',
    status: 'planned',          // 本地待上线，生产地址未指定
    url: null,
    description: '术数排盘与可视化，从旧祠推门入盘。',
    actionLabel: '推门入盘',
    placeId: 'shrine',
    statusNote: '筹备中，开张后可以在旧祠推门入盘',
  },
];

export const districts = [
  { id: 'village',        name: '生活台地',   expansion: '只在路径边缘少量添建，保留主要草坡' },
  { id: 'harbor',         name: '港湾服务区', expansion: '保护沙滩与码头主视线' },
  { id: 'heritage-cape',  name: '旧祠海岬',   expansion: '古迹保护区，不安排新商业排屋' },
  { id: 'backshore-future', name: '背侧未来区域', status: 'not-built',
    expansion: '主岛密度不合适时才评估开发；首期场景不展示假建筑' },
];

/* 当前场景里真实存在的建筑。appId 为 null 表示纯地标或尚未配置应用。 */
export const places = [
  {
    id: 'store', title: '木犀便利店', kind: 'landmark', appId: null,
    districtId: 'village', plotId: 'store-existing',
    action: { label: '关于岛主', url: 'https://github.com/gold-fire-earth' },
    accessibleLabel: '木犀便利店，关于岛主',
  },
  {
    id: 'tax', title: '税务事务所', kind: 'service', appId: 'fapiaohe',
    districtId: 'harbor', plotId: 'tax-harbor',
    accessibleLabel: '税务事务所，发票盒，营业中',
  },
  {
    id: 'clinic', title: '诊所', kind: 'space', appId: null,
    districtId: 'village', plotId: 'clinic-terrace',
    accessibleLabel: '诊所，尚未配置应用',
  },
  {
    id: 'hall', title: '公共会馆', kind: 'space', appId: null,
    districtId: 'village', plotId: 'hall-highland',
    accessibleLabel: '公共会馆，尚未配置应用',
  },
  {
    id: 'tea', title: '茶馆', kind: 'space', appId: null,
    districtId: 'village', plotId: 'tea-edge',
    accessibleLabel: '茶馆，尚未配置应用',
  },
  {
    id: 'shrine', title: '海岬旧祠', kind: 'heritage', appId: 'ming',
    districtId: 'heritage-cape', plotId: 'shrine-existing',
    interactionParts: ['shrine', 'torii', 'statue', 'starstone'],
    accessibleLabel: '海岬旧祠，ming，筹备中',
  },
  {
    id: 'bath', title: '澡堂', kind: 'space', appId: null,
    districtId: 'village', plotId: 'bath-old',
    note: '旧地标。海岬旧祠建成后这里退役，旧深链会迁到 shrine。',
    accessibleLabel: '澡堂，待重建为旧祠',
  },
];

/* 旧 id → 新 id：分享过的链接不能失效 */
export const placeAliases = {
  bath: 'shrine',
};

export const plots = [
  { id: 'store-existing',   districtId: 'village', state: 'occupied', placeId: 'store' },
  { id: 'tax-harbor',       districtId: 'harbor',  state: 'occupied', placeId: 'tax' },
  { id: 'clinic-terrace',   districtId: 'village', state: 'occupied', placeId: 'clinic' },
  { id: 'hall-highland',    districtId: 'village', state: 'occupied', placeId: 'hall' },
  { id: 'tea-edge',         districtId: 'village', state: 'occupied', placeId: 'tea' },
  { id: 'bath-old',         districtId: 'village', state: 'occupied', placeId: 'bath' },
  { id: 'shrine-existing',  districtId: 'heritage-cape', state: 'occupied', placeId: 'shrine' },
  {
    id: 'village-edge-reserve', districtId: 'village', state: 'reserved-natural', placeId: null,
    requires: ['灰盒测量', '避开保护区', '主机位遮挡检查', '确定服务状态与 URL', '独立建筑美术'],
  },
];

export const protectedAreas = [
  'front-beach', 'inlet-and-bridge-mouth', 'main-meadow', 'heritage-setting', 'recognition-sightlines',
];

/* ---------- 派生 ---------- */

export const appById = Object.fromEntries(apps.map((a) => [a.id, a]));
export const placeById = Object.fromEntries(places.map((p) => [p.id, p]));

/** 解析深链里的 place 参数，兼容旧别名 */
export function resolvePlaceId(raw) {
  if (!raw) return null;
  const id = String(raw).toLowerCase();
  const mapped = placeAliases[id] || id;
  if (placeById[mapped]) return mapped;   // 新 id 已存在
  if (placeById[id]) return id;           // 还没建，退回旧 id
  return null;
}

/** 营业目录：只有 live 且有合法 https 地址的才出现 */
export function liveApps() {
  return apps.filter((a) => a.status === 'live' && /^https:\/\//.test(a.url || ''));
}

/** 一个场所的可点动作；返回 {label, url, disabled, note} */
export function placeAction(place) {
  if (place.action) return { label: place.action.label, url: place.action.url, disabled: false };
  const app = place.appId ? appById[place.appId] : null;
  if (!app) return { label: '纯地标', url: null, disabled: true, note: '这里不提供应用入口' };
  if (app.status === 'live' && /^https:\/\//.test(app.url || '')) {
    return { label: app.actionLabel || '打开应用', url: app.url, disabled: false };
  }
  return {
    label: app.actionLabel || '尚未开放',
    url: null,
    disabled: true,
    note: app.statusNote || '筹备中',
  };
}
