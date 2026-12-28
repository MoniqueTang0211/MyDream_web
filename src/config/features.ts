/**
 * 功能开关：所有"暂不开放"的能力集中在这里，提审前只改这个文件。
 * 说明见 docs/01-迁移决策.md
 */

export type CopyPackId = 'A' | 'B';

// 文案包：'B' 保留塔罗字样（当前），'A' 全面改为意象卡（审核驳回时切换）
export const copyPack: CopyPackId = 'B';

// AI 能力：个人主体阶段关闭，接口保留
export const aiEnabled = false;
export const aiImageEnabled = false;

// ---------- 云开发 ----------
// 环境 ID：开发者工具「云开发」控制台 → 设置 → 环境设置 里复制
export const cloudEnv = '';
// 云存储文件 ID 前缀：从控制台任意一张图的 fileID 里截取 cloud://envId.bucketId 这一段
export const cloudFileBase = '';
// 牌面图开关：默认使用随包资源 public/tarot；配置 VITE_TAROT_IMAGE_BASE 可覆盖为 CDN
export const tarotImageEnabled = true;

// 塔罗逆位：牌库 22 张 meanings.reversed 已补齐，结果页有倒转样式与「逆位」角标。
// 逆位时正文取 meanings.reversed.light，不再套用按正位撰写的视角表（见 services/tarot.service.ts）。
export const tarotReversed = true;

// 广场模式：'readonly' 只展示示例；'live' 开放真实发布（发布前必须通过审核）
export type SquareMode = 'readonly' | 'live';
export const squareMode: SquareMode = 'live';

// 助眠音乐：个人主体阶段仅前台播放
export const backgroundAudio = false;

// 梦境卡：每天可生成次数（本地原型级限制）
export const dreamCardDailyQuota = 3;
