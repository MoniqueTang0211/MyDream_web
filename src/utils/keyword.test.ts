import { describe, expect, it } from 'vitest';
import * as insight from '../services/insight.service';
import * as keyword from './keyword';

describe('keyword.extract 意象抽取', () => {
  it('词典命中：补充的常见食物与场景也能识别', () => {
    const words = keyword.extract('我在海边吃糖果，后来又去了超市').map((item) => item.word);
    expect(words).toContain('海');
    expect(words).toContain('糖果');
    expect(words).toContain('超市');
  });

  it('数量词兜底：词典未收录的名词也能抽出意象', () => {
    const items = keyword.extract('梦里有一只恐龙，远处还有一座城堡');
    const words = items.map((item) => item.word);
    expect(words).toContain('恐龙');
    expect(words).toContain('城堡');
    expect(items.find((item) => item.word === '恐龙')?.type).toBe('object');
    expect(items.find((item) => item.word === '城堡')?.type).toBe('scene');
  });

  it('数量词兜底会过滤虚词和已命中的词', () => {
    const words = keyword.extract('一个人走过来，手里拿着一只小猫').map((item) => item.word);
    expect(words).not.toContain('人');
    expect(words).not.toContain('人走过');
    expect(words).toContain('猫');
  });

  it('词典收录的意象无需数量词也能命中', () => {
    expect(keyword.extract('梦里小羊一直跟着我').map((item) => item.word)).toContain('小羊');
    expect(keyword.extract('草地上有一只绵羊').map((item) => item.word)).toContain('小羊');
  });
});

describe('insight.build 意象数量', () => {
  it('一篇梦境可以抽出多个意象，上限提升到 8 个', () => {
    const built = insight.build({
      title: '糖果梦',
      content: '我在海边吃糖果和巧克力，旁边有气球、风筝，还看见一只恐龙和一座城堡',
      mood: '喜悦',
    });
    expect(built.symbols.length).toBeGreaterThanOrEqual(5);
    expect(built.symbols).toContain('糖果');
    expect(built.symbols).toContain('巧克力');
    expect(built.symbols).toContain('恐龙');
  });
});
