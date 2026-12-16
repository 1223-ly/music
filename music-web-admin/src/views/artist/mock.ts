/**
 * 歌手管理 Mock 数据：41 位歌手，覆盖全部审核状态 / 展示状态 / 多种关联与合作方式。
 *
 * 数据自洽设计：
 * - 前 10 位歌手与歌曲管理模块（src/views/music/mock.ts）的 MUSIC_ARTISTS 同 ID 同名，
 *   歌曲数 / 关联歌曲直接从歌曲库 musicSongs 派生（首位艺人 = 主唱，第二位 = 合作或 feat.）；
 * - 第 11 位起的歌手以"合作 / feat."形式关联真实歌曲库，保证关联歌曲弹窗可见真实歌曲；
 * - 分类被引用数、歌曲数、专辑数均由明细数据计算，而非硬编码。
 *
 * 该文件同时被前端（筛选字典 / 表单候选）与 mock 中间件（mock/handlers.ts）引用，
 * 保证"页面看到的字典 = 接口返回的数据"。
 */
import type {
  AlbumOption,
  Artist,
  ArtistAlbumRelation,
  ArtistAlias,
  ArtistCategory,
  ArtistGender,
  ArtistSongRelation,
  AuditRecord,
  AuditStatus,
  OperationRecord,
} from './types'
import { musicSongs } from '../music/mock'

// ---------- 分类字典（可被分类管理弹窗增删改） ----------

export const ARTIST_CATEGORIES: ArtistCategory[] = [
  { id: 1, name: '华语流行', sort: 1, status: 'enabled', remark: '通用大类' },
  { id: 2, name: '民谣', sort: 2, status: 'enabled', remark: '' },
  { id: 3, name: '摇滚', sort: 3, status: 'enabled', remark: '' },
  { id: 4, name: '电子', sort: 4, status: 'enabled', remark: '' },
  { id: 5, name: '嘻哈', sort: 5, status: 'enabled', remark: '' },
  { id: 6, name: '爵士', sort: 6, status: 'enabled', remark: '' },
  { id: 7, name: '国风', sort: 7, status: 'enabled', remark: '' },
  { id: 8, name: '影视原声', sort: 8, status: 'disabled', remark: '已并入"华语流行"，仅存量引用' },
]

// ---------- 专辑字典（关联专辑弹窗的候选池；类型见 types.ts 的 AlbumOption） ----------

const pad = (value: number): string => String(value).padStart(2, '0')

/** 固定日期生成（以 2026-03-01 为基准向前偏移），保证 mock 数据稳定不随时间漂移 */
function dateText(dayOffset: number, hour = 10, minute = 30): string {
  const base = Date.UTC(2026, 2, 1)
  const d = new Date(base - dayOffset * 86400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(hour)}:${pad(minute)}:00`
}

function dayDateText(dayOffset: number): string {
  return dateText(dayOffset).slice(0, 10)
}

/** 专辑候选池：前 6 张与歌曲管理的专辑名一致，其余为扩展专辑 */
export const ARTIST_ALBUMS: AlbumOption[] = [
  { id: 5001, name: '城市漫游指南', releaseDate: dayDateText(400), albumType: '录音室专辑' },
  { id: 5002, name: '雨季备忘录', releaseDate: dayDateText(380), albumType: 'EP' },
  { id: 5003, name: '白色噪音集', releaseDate: dayDateText(360), albumType: '精选辑' },
  { id: 5004, name: '午夜飞行', releaseDate: dayDateText(340), albumType: '录音室专辑' },
  { id: 5005, name: '夏日终点站', releaseDate: dayDateText(320), albumType: 'EP' },
  { id: 5006, name: '自选辑 2026', releaseDate: dayDateText(300), albumType: '精选辑' },
  { id: 5007, name: '晚风电台', releaseDate: dayDateText(280), albumType: '录音室专辑' },
  { id: 5008, name: '银河月台', releaseDate: dayDateText(260), albumType: 'EP' },
  { id: 5009, name: '未命名 Demo', releaseDate: dayDateText(240), albumType: '单曲' },
  { id: 5010, name: '环岛志', releaseDate: dayDateText(220), albumType: 'Live 现场辑' },
  { id: 5011, name: '逆光行走', releaseDate: dayDateText(200), albumType: '录音室专辑' },
  { id: 5012, name: '碎片收藏', releaseDate: dayDateText(180), albumType: '精选辑' },
  { id: 5013, name: '海雾信号', releaseDate: dayDateText(160), albumType: 'EP' },
  { id: 5014, name: '折叠城市', releaseDate: dayDateText(140), albumType: '录音室专辑' },
  { id: 5015, name: '一千零一夜现场', releaseDate: dayDateText(120), albumType: 'Live 现场辑' },
  { id: 5016, name: '起风了再出发', releaseDate: dayDateText(100), albumType: '单曲' },
]

// ---------- 歌手种子数据 ----------

interface ArtistSeed {
  name: string
  stageName: string
  gender: ArtistGender
  region: string
  birthday: string
  debutDate: string
  company: string
  categoryIds: number[]
  tags: string[]
  /** 姓名拼音（CamelCase），拼音 / 首字母别名由此派生 */
  pinyin: string
  /** 别名（圈内常用称呼） */
  nickname?: string
  /** 曾用名 */
  former?: string
  /** 英文名 */
  english?: string
}

/** 前 10 位与歌曲管理的 MUSIC_ARTISTS 同 ID 同名（歌曲关联按歌曲库派生） */
const SEEDS: ArtistSeed[] = [
  { name: '陈叙白', stageName: '陈叙白', gender: 1, region: '中国大陆', birthday: '1996-04-12', debutDate: '2018-06-01', company: '星弦文化', categoryIds: [1, 7], tags: ['热门推荐', '经典回顾'], pinyin: 'ChenXuBai' },
  { name: 'Luna 海', stageName: 'Luna 海', gender: 2, region: '中国台湾', birthday: '1994-09-23', debutDate: '2016-03-14', company: '声浪娱乐', categoryIds: [1, 4], tags: ['热门推荐', '新声代'], pinyin: 'lunaHai', english: 'Luna Hai' },
  { name: '一苇渡江', stageName: '一苇渡江', gender: 1, region: '中国大陆', birthday: '1990-11-02', debutDate: '2013-05-20', company: '独立发行', categoryIds: [2, 3], tags: ['独立音乐人'], pinyin: 'YiWeiDuJiang', nickname: '苇子' },
  { name: 'Northwave', stageName: 'Northwave', gender: 0, region: '韩国', birthday: '', debutDate: '2019-08-08', company: '海豚音乐', categoryIds: [4, 5], tags: ['潜力新人'], pinyin: 'northwave', english: 'Northwave' },
  { name: '苏禾', stageName: '苏禾', gender: 1, region: '中国大陆', birthday: '1993-07-19', debutDate: '2015-10-01', company: '月光社', categoryIds: [2], tags: ['宝藏歌手'], pinyin: 'SuHe', nickname: '禾苗' },
  { name: 'CITYLIGHT', stageName: 'CITYLIGHT', gender: 0, region: '中国香港', birthday: '', debutDate: '2020-01-15', company: '云端唱片', categoryIds: [4], tags: ['新声代'], pinyin: 'citylight', english: 'CITYLIGHT' },
  { name: '白噪音乐团', stageName: '白噪音乐团', gender: 0, region: '中国大陆', birthday: '', debutDate: '2012-09-09', company: '独立发行', categoryIds: [3, 6], tags: ['独立音乐人', '经典回顾'], pinyin: 'BaiZaoYinYueTuan', nickname: '白噪' },
  { name: '洛尘', stageName: '洛尘', gender: 1, region: '中国大陆', birthday: '1991-02-28', debutDate: '2011-04-18', company: '星弦文化', categoryIds: [1, 5], tags: ['经典回顾'], pinyin: 'LuoChen', former: '骆晨' },
  { name: 'Momo 雨', stageName: 'Momo 雨', gender: 2, region: '日本', birthday: '1997-12-05', debutDate: '2017-07-07', company: '海豚音乐', categoryIds: [1, 4], tags: ['热门推荐', '综艺新星'], pinyin: 'momoYu', english: 'Momo Yu' },
  { name: '青屿', stageName: '青屿', gender: 2, region: '中国大陆', birthday: '1998-05-16', debutDate: '2021-02-03', company: '月光社', categoryIds: [2, 7], tags: ['宝藏歌手', '新声代'], pinyin: 'QingYu', nickname: '屿宝' },
  { name: '江晚吟', stageName: '江晚吟', gender: 2, region: '中国大陆', birthday: '1995-03-08', debutDate: '2019-05-05', company: '星弦文化', categoryIds: [1, 7], tags: ['热门推荐'], pinyin: 'JiangWanYin', nickname: '吟姐' },
  { name: '森屿麦', stageName: '森屿麦', gender: 2, region: '中国大陆', birthday: '1999-08-21', debutDate: '2022-04-11', company: '独立发行', categoryIds: [2, 4], tags: ['新声代', '独立音乐人'], pinyin: 'SenYuMai' },
  { name: '阿希玛', stageName: '阿希玛', gender: 1, region: '中国大陆', birthday: '1992-06-30', debutDate: '2014-08-15', company: '声浪娱乐', categoryIds: [5], tags: ['宝藏歌手'], pinyin: 'Ashima', former: '依希玛' },
  { name: '温叙', stageName: '温叙', gender: 1, region: '中国大陆', birthday: '1990-10-17', debutDate: '2012-11-11', company: '月光社', categoryIds: [2, 6], tags: ['经典回顾', '独立音乐人'], pinyin: 'WenXu' },
  { name: '白霜未晞', stageName: '白霜未晞', gender: 2, region: '中国大陆', birthday: '1996-01-25', debutDate: '2020-09-23', company: '云端唱片', categoryIds: [7, 4], tags: ['潜力新人', '宝藏歌手'], pinyin: 'BaiShuangWeiXi' },
  { name: '三月柳', stageName: '三月柳', gender: 2, region: '中国台湾', birthday: '1994-04-04', debutDate: '2018-03-03', company: '声浪娱乐', categoryIds: [1], tags: ['热门推荐', '综艺新星'], pinyin: 'SanYueLiu', nickname: '柳三三' },
  { name: '邵一鸣', stageName: '邵一鸣', gender: 1, region: '中国大陆', birthday: '1988-09-09', debutDate: '2009-06-06', company: '星弦文化', categoryIds: [3, 1], tags: ['经典回顾'], pinyin: 'ShaoYiMing', former: '邵明' },
  { name: '月见里', stageName: '月见里', gender: 2, region: '日本', birthday: '1997-02-14', debutDate: '2021-07-22', company: '海豚音乐', categoryIds: [4, 6], tags: ['新声代'], pinyin: 'YueJianLi' },
  { name: '铁风筝乐团', stageName: '铁风筝乐团', gender: 0, region: '中国大陆', birthday: '', debutDate: '2010-05-01', company: '独立发行', categoryIds: [3], tags: ['独立音乐人', '经典回顾'], pinyin: 'TieFengZhengYueTuan', nickname: '铁风筝' },
  { name: '韩晨曦', stageName: '韩晨曦', gender: 1, region: '中国大陆', birthday: '1993-12-12', debutDate: '2016-09-09', company: '声浪娱乐', categoryIds: [1, 5], tags: ['综艺新星'], pinyin: 'HanChenXi' },
  { name: '花覆草', stageName: '花覆草', gender: 2, region: '中国大陆', birthday: '1998-11-11', debutDate: '2023-01-08', company: '月光社', categoryIds: [2, 7], tags: ['潜力新人'], pinyin: 'HuaFuCao' },
  { name: '池鱼思故渊', stageName: '池鱼思故渊', gender: 1, region: '中国大陆', birthday: '1989-05-27', debutDate: '2011-08-08', company: '独立发行', categoryIds: [6, 2], tags: ['经典回顾', '宝藏歌手'], pinyin: 'ChiYuSiGuYuan', nickname: '池鱼' },
  { name: '星尘合唱团', stageName: '星尘合唱团', gender: 0, region: '中国大陆', birthday: '', debutDate: '2015-06-20', company: '云端唱片', categoryIds: [6, 1], tags: ['经典回顾'], pinyin: 'XingChenHeChangTuan', nickname: '星尘' },
  { name: '罗兰', stageName: '罗兰', gender: 2, region: '中国香港', birthday: '1995-07-14', debutDate: '2017-10-26', company: '声浪娱乐', categoryIds: [1, 4], tags: ['热门推荐'], pinyin: 'LuoLan', english: 'Roland' },
  { name: '岑无名', stageName: '岑无名', gender: 1, region: '中国大陆', birthday: '1991-03-21', debutDate: '2013-12-30', company: '独立发行', categoryIds: [2, 3], tags: ['独立音乐人'], pinyin: 'CenWuMing', former: '岑明' },
  { name: '雾岛听风', stageName: '雾岛听风', gender: 1, region: '中国大陆', birthday: '1994-08-08', debutDate: '2018-12-12', company: '海豚音乐', categoryIds: [4, 7], tags: ['潜力新人', '新声代'], pinyin: 'WuDaoTingFeng' },
  { name: '许听澜', stageName: '许听澜', gender: 2, region: '中国大陆', birthday: '1997-04-02', debutDate: '2020-06-18', company: '星弦文化', categoryIds: [1, 7], tags: ['热门推荐', '新声代'], pinyin: 'XuTingLan' },
  { name: '南栀', stageName: '南栀', gender: 2, region: '中国大陆', birthday: '1999-09-30', debutDate: '2022-08-19', company: '月光社', categoryIds: [2], tags: ['宝藏歌手', '新声代'], pinyin: 'NanZhi', nickname: '栀子' },
  { name: '燕归巢', stageName: '燕归巢', gender: 1, region: '中国大陆', birthday: '1990-01-19', debutDate: '2014-02-14', company: '云端唱片', categoryIds: [5, 3], tags: ['经典回顾'], pinyin: 'YanGuiChao' },
  { name: '半夏微凉', stageName: '半夏微凉', gender: 2, region: '中国大陆', birthday: '1996-06-06', debutDate: '2019-11-11', company: '声浪娱乐', categoryIds: [1, 2], tags: ['综艺新星'], pinyin: 'BanXiaWeiLiang', nickname: '半夏' },
  { name: '皮皮虾乐队', stageName: '皮皮虾乐队', gender: 0, region: '中国大陆', birthday: '', debutDate: '2018-04-04', company: '独立发行', categoryIds: [3, 5], tags: ['独立音乐人', '潜力新人'], pinyin: 'PiPiXiaYueDui', nickname: '皮皮虾' },
  { name: '何以歌', stageName: '何以歌', gender: 1, region: '中国大陆', birthday: '1992-10-24', debutDate: '2015-05-16', company: '星弦文化', categoryIds: [7, 1], tags: ['经典回顾', '热门推荐'], pinyin: 'HeYiGe', former: '何歌' },
  { name: '云深不知处', stageName: '云深不知处', gender: 2, region: '中国大陆', birthday: '1998-02-09', debutDate: '2021-09-01', company: '海豚音乐', categoryIds: [4, 7], tags: ['新声代'], pinyin: 'YunShenBuZhiChu' },
  { name: '拾光者', stageName: '拾光者', gender: 1, region: '中国大陆', birthday: '1987-12-31', debutDate: '2010-03-15', company: '独立发行', categoryIds: [2, 6], tags: ['宝藏歌手'], pinyin: 'ShiGuangZhe', nickname: '拾光' },
  { name: '麦浪', stageName: '麦浪', gender: 2, region: '中国大陆', birthday: '1993-08-18', debutDate: '2017-01-26', company: '月光社', categoryIds: [2, 1], tags: ['热门推荐'], pinyin: 'MaiLang', nickname: '麦子' },
  { name: '墨小筝', stageName: '墨小筝', gender: 2, region: '中国大陆', birthday: '1997-11-08', debutDate: '2020-02-29', company: '云端唱片', categoryIds: [7], tags: ['潜力新人', '宝藏歌手'], pinyin: 'MoXiaoZheng', nickname: '小筝' },
  { name: '陈拾叁', stageName: '陈拾叁', gender: 1, region: '中国大陆', birthday: '1995-05-05', debutDate: '2016-12-25', company: '声浪娱乐', categoryIds: [5, 4], tags: ['综艺新星'], pinyin: 'ChenShiSan', former: '陈十三' },
  { name: '玖月晴凉', stageName: '玖月晴凉', gender: 2, region: '中国台湾', birthday: '1994-10-10', debutDate: '2018-08-08', company: '海豚音乐', categoryIds: [1, 6], tags: ['热门推荐', '经典回顾'], pinyin: 'JiuYueQingLiang' },
  { name: '长安客', stageName: '长安客', gender: 1, region: '中国大陆', birthday: '1991-07-07', debutDate: '2013-09-13', company: '独立发行', categoryIds: [7, 3], tags: ['独立音乐人'], pinyin: 'ChangAnKe', nickname: '客官' },
  { name: '蓝鲸之声', stageName: '蓝鲸之声', gender: 0, region: '中国大陆', birthday: '', debutDate: '2019-10-01', company: '云端唱片', categoryIds: [6, 1], tags: ['潜力新人'], pinyin: 'LanJingZhiSheng', nickname: '蓝鲸' },
  { name: '黎小满', stageName: '黎小满', gender: 2, region: '中国大陆', birthday: '2000-03-03', debutDate: '2023-06-06', company: '月光社', categoryIds: [1, 2], tags: ['新声代', '潜力新人'], pinyin: 'LiXiaoMan', nickname: '小满' },
]

/** 审核状态分布：覆盖全部 4 种（approved 21 / pending 8 / draft 7 / rejected 5） */
const STATUS_PLAN: AuditStatus[] = [
  'approved', 'approved', 'pending', 'draft', 'approved', 'approved', 'pending', 'rejected',
  'approved', 'draft', 'approved', 'pending', 'approved', 'approved', 'draft', 'approved',
  'rejected', 'approved', 'pending', 'approved', 'draft', 'approved', 'pending', 'approved',
  'rejected', 'approved', 'draft', 'approved', 'pending', 'approved', 'rejected', 'draft',
  'approved', 'pending', 'approved', 'approved', 'pending', 'rejected', 'approved', 'draft',
  'approved',
]

const DESCRIPTIONS = [
  '声线干净而有叙事感，代表作品多次进入季度热歌榜前十。',
  '独立音乐场景中成长起来的唱作人，词曲一手包办，风格自成一派。',
  '以现场表现力著称，巡演常售罄，舞台互动是其标志性特色。',
  '跨界活跃于影视配乐与综艺舞台，作品覆盖多部热门剧集原声带。',
  '新锐厂牌主推艺人，短视频平台爆款频出，受众以年轻群体为主。',
]

/** 组装别名 / 检索词：昵称 -> 艺名 -> 曾用名 -> 英文名 -> 拼音 -> 首字母，首行为主别名 */
function buildAliases(seed: ArtistSeed, artistId: number): ArtistAlias[] {
  const rows: ArtistAlias[] = []
  let seq = 1
  const push = (type: ArtistAlias['type'], name: string): void => {
    rows.push({ id: artistId * 10 + seq++, type, name, isPrimary: false })
  }
  if (seed.nickname) push('alias', seed.nickname)
  if (seed.stageName !== seed.name) push('stage', seed.stageName)
  if (seed.former) push('former', seed.former)
  if (seed.english) push('english', seed.english)
  push('pinyin', seed.pinyin.toLowerCase())
  // 首字母：首字符大写 + 后续所有大写字母（'ChenXuBai' -> 'CXB'，'lunaHai' -> 'LH'）
  const initial =
    (seed.pinyin[0] ?? '').toUpperCase() + (seed.pinyin.slice(1).match(/[A-Z]/g) ?? []).join('')
  push('initial', initial)
  const primary = rows[0]
  if (primary) primary.isPrimary = true
  return rows
}

/** 审核记录：仅 pending / approved / rejected 有 */
function buildAuditRecords(artistId: number, status: AuditStatus): AuditRecord[] {
  if (status === 'pending') {
    return [
      {
        id: artistId * 10 + 1,
        status: 'submitted',
        auditor: '待分配',
        comment: '等待审核队列分配',
        time: dateText(2),
      },
    ]
  }
  if (status === 'approved') {
    return [
      {
        id: artistId * 10 + 1,
        status: 'submitted',
        auditor: '系统',
        comment: '进入审核队列',
        time: dateText(6),
      },
      {
        id: artistId * 10 + 2,
        status: 'approved',
        auditor: '审核员甲',
        comment: '资料完整，头像与简介符合规范',
        time: dateText(4),
      },
    ]
  }
  if (status === 'rejected') {
    return [
      {
        id: artistId * 10 + 1,
        status: 'submitted',
        auditor: '系统',
        comment: '进入审核队列',
        time: dateText(6),
      },
      {
        id: artistId * 10 + 2,
        status: 'rejected',
        auditor: '审核员乙',
        comment: '头像含水印不符合规范，简介缺少代表作品信息',
        time: dateText(4),
      },
    ]
  }
  return []
}

function buildOperationRecords(
  artistId: number,
  name: string,
  status: AuditStatus,
  operator: string,
): OperationRecord[] {
  const records: OperationRecord[] = [
    {
      id: artistId * 100 + 1,
      operator,
      action: '创建',
      detail: `创建歌手「${name}」资料`,
      time: dateText(40),
    },
  ]
  if (status !== 'draft') {
    records.push({
      id: artistId * 100 + 2,
      operator,
      action: '提交审核',
      detail: `提交「${name}」资料进入审核`,
      time: dateText(6),
    })
  }
  if (status === 'approved') {
    records.push({
      id: artistId * 100 + 3,
      operator: '审核员甲',
      action: '审核通过',
      detail: `「${name}」资料审核通过`,
      time: dateText(4),
    })
  }
  if (status === 'rejected') {
    records.push({
      id: artistId * 100 + 3,
      operator: '审核员乙',
      action: '审核驳回',
      detail: `「${name}」资料审核驳回`,
      time: dateText(4),
    })
  }
  return records
}

// ---------- 数据集 ----------

export interface ArtistRecord extends Artist {
  aliases: ArtistAlias[]
  auditRecords: AuditRecord[]
  operationRecords: OperationRecord[]
}

/** 歌手-歌曲关联（按歌手 ID 分组；handlers 直接增删改，前端经接口访问） */
export const artistSongRelations: Record<number, ArtistSongRelation[]> = {}

/** 歌手-专辑关联（按歌手 ID 分组） */
export const artistAlbumRelations: Record<number, ArtistAlbumRelation[]> = {}

export const artists: ArtistRecord[] = SEEDS.map((seed, index) => {
  const id = index + 1
  const auditStatus = STATUS_PLAN[index] ?? 'draft'
  // 展示状态与审核状态联动：仅审核通过的歌手可展示（演示用部分审核通过者保持隐藏）
  const visibility = auditStatus === 'approved' && index % 4 !== 3 ? 'visible' : 'hidden'
  const operator = index % 3 === 0 ? 'admin' : 'editor'
  return {
    id,
    name: seed.name,
    stageName: seed.stageName,
    avatar: '',
    region: seed.region,
    gender: seed.gender,
    birthday: seed.gender === 0 ? '' : seed.birthday,
    debutDate: seed.debutDate,
    company: seed.company,
    tags: seed.tags,
    description: DESCRIPTIONS[index % DESCRIPTIONS.length] ?? '',
    categoryIds: seed.categoryIds,
    categoryNames: seed.categoryIds
      .map((categoryId) => ARTIST_CATEGORIES.find((item) => item.id === categoryId)?.name ?? '')
      .filter(Boolean),
    auditStatus,
    visibility,
    songCount: 0,
    albumCount: 0,
    createTime: dateText(index + 40),
    updateTime: dateText(index),
    operator,
    aliases: buildAliases(seed, id),
    auditRecords: buildAuditRecords(id, auditStatus),
    operationRecords: buildOperationRecords(id, seed.name, auditStatus, operator),
  }
})

// ---------- 关联关系派生 ----------

// 歌曲库歌手（id 1-10）：按歌曲的 artistIds 派生，首位艺人为主唱
musicSongs.forEach((song, index) => {
  song.artistIds.forEach((artistId, position) => {
    const list = artistSongRelations[artistId] ?? (artistSongRelations[artistId] = [])
    list.push({
      songId: song.id,
      songName: song.name,
      albumName: song.albumName,
      durationSec: song.durationSec,
      status: song.status,
      relation: position === 0 ? 'lead' : index % 5 === 0 ? 'feat' : 'collab',
    })
  })
})

// 扩展歌手（id 11-41）：以合作 / feat. 形式关联真实歌曲库（演示数据，
// 真实环境中关联关系由歌曲表 artistIds 派生）
for (let id = 11; id <= SEEDS.length; id++) {
  const count = 2 + (id % 5)
  const start = (id * 7) % musicSongs.length
  const seen = new Set<number>()
  for (let k = 0; k < count; k++) {
    const song = musicSongs[(start + k * 3) % musicSongs.length]
    if (!song || seen.has(song.id)) continue
    seen.add(song.id)
    ;(artistSongRelations[id] ?? (artistSongRelations[id] = [])).push({
      songId: song.id,
      songName: song.name,
      albumName: song.albumName,
      durationSec: song.durationSec,
      status: song.status,
      relation: (id + k) % 4 === 0 ? 'feat' : 'collab',
    })
  }
}

// 专辑关联：歌曲库歌手按其歌曲的专辑名派生（主艺人）
for (let id = 1; id <= 10; id++) {
  const albumNames = [...new Set((artistSongRelations[id] ?? []).map((item) => item.albumName))]
  artistAlbumRelations[id] = albumNames
    .map((name) => ARTIST_ALBUMS.find((album) => album.name === name))
    .filter((album): album is AlbumOption => !!album)
    .map((album) => ({
      albumId: album.id,
      albumName: album.name,
      releaseDate: album.releaseDate,
      albumType: album.albumType,
      relation: 'main',
    }))
}
// 扩展歌手：随机分配 1-3 张专辑（参与艺人 / 合辑收录为主）
for (let id = 11; id <= SEEDS.length; id++) {
  const relations: ArtistAlbumRelation[] = []
  const seen = new Set<number>()
  const count = 1 + (id % 3)
  for (let j = 0; j < count; j++) {
    const album = ARTIST_ALBUMS[(id * 3 + j * 5) % ARTIST_ALBUMS.length]
    if (!album || seen.has(album.id)) continue
    seen.add(album.id)
    relations.push({
      albumId: album.id,
      albumName: album.name,
      releaseDate: album.releaseDate,
      albumType: album.albumType,
      relation: j === 0 && id % 3 === 0 ? 'main' : (id + j) % 3 === 0 ? 'compilation' : 'guest',
    })
  }
  artistAlbumRelations[id] = relations
}

// 歌曲 / 专辑计数由明细派生，保证与关联弹窗数据自洽
artists.forEach((artist) => {
  artist.songCount = artistSongRelations[artist.id]?.length ?? 0
  artist.albumCount = artistAlbumRelations[artist.id]?.length ?? 0
})

// 驳回原因冗余到列表（表格 tooltip 用）
artists.forEach((artist) => {
  if (artist.auditStatus === 'rejected') {
    artist.lastAuditComment = artist.auditRecords.at(-1)?.comment
  }
})
