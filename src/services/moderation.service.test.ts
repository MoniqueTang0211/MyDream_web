import { describe, expect, it } from 'vitest';
import * as moderation from './moderation.service';

describe('moderation.service 发布前审核', () => {
  it('普通梦境文本与普通数字放行', () => {
    const result = moderation.audit({
      title: '昨晚的梦',
      content: '昨天 23:41 在第三个路口看到 11 月 23 日的月亮，2026 年好像过得很快。',
    });
    expect(result.ok).toBe(true);
  });

  it('拦截手机号（含空格与全角数字）', () => {
    expect(moderation.audit({ content: '加我 13800138000' }).ok).toBe(false);
    expect(moderation.audit({ content: '电话 138 0013 8000' }).ok).toBe(false);
    expect(moderation.audit({ content: '电话１３８００１３８０００' }).ok).toBe(false);
  });

  it('拦截带前缀的 QQ 号，放行普通长数字', () => {
    expect(moderation.audit({ content: 'QQ：12345678' }).ok).toBe(false);
    expect(moderation.audit({ content: '扣扣 12345' }).ok).toBe(false);
    expect(moderation.audit({ content: '我的房间号是 12345678' }).ok).toBe(true);
  });

  it('拦截座机号码', () => {
    expect(moderation.audit({ content: '电话 010-12345678' }).ok).toBe(false);
  });

  it('拦截 UGC 违禁词，包含空格混淆写法', () => {
    expect(moderation.audit({ content: '今晚梦到了色情内容' }).ok).toBe(false);
    expect(moderation.audit({ content: '有人在群里赌 博' }).ok).toBe(false);
  });

  it('昵称同样参与审核', () => {
    expect(moderation.audit({ content: '正常的梦', nickname: 'QQ123456' }).ok).toBe(false);
  });

  it('命中时返回原因', () => {
    const result = moderation.audit({ content: '联系我 13912345678' });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('联系方式');
  });
});
