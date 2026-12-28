/**
 * 服务入口：页面只从这里取服务。
 * 当前全部走 local adapter；未来切换云开发时替换 adapter 实现即可。
 */
export * as ai from './ai.service';
export * as alarm from './alarm.service';
export * as card from './card.service';
export * as data from './data.service';
export * as dream from './dream.service';
export * as insight from './insight.service';
export * as keyword from './keyword.service';
export * as moderation from './moderation.service';
export * as profile from './profile.service';
export * as quota from './quota.service';
export * as square from './square.service';
export * as sync from './sync.service';
export * as tarot from './tarot.service';
export * as tour from './tour.service';
