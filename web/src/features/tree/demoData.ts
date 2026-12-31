import type { LayoutNode } from './layout';

export interface DemoMember extends LayoutNode {
  name: string;
  rank: string;
  color: string;
}

export const DEMO_TITLE = '盛和系统';
export const DEMO_SUBTITLE = '伙伴网络';

/**
 * Demo data only. Real data comes from PocketBase later.
 * Layout is computed from parentId + orderIndex.
 */
export const DEMO_MEMBERS: DemoMember[] = [
  { id: 'root', parentId: null, orderIndex: 0, isRoot: true, name: '创始人', rank: '全球政策咨询委员', color: '#E11D48' },

  { id: 'han', parentId: 'root', orderIndex: 0, name: '韩梅', rank: '直销员', color: '#2DD4BF' },
  { id: 'li', parentId: 'root', orderIndex: 1, name: '李娜', rank: '经销商', color: '#FB923C' },
  { id: 'wang', parentId: 'root', orderIndex: 2, name: '王强', rank: '菁英创客', color: '#A3E635' },
  { id: 'zhao', parentId: 'root', orderIndex: 3, name: '赵敏', rank: '营销主任', color: '#22D3EE' },
  { id: 'zhou', parentId: 'root', orderIndex: 4, name: '周涛', rank: '营销经理', color: '#C084FC' },

  { id: 'han1', parentId: 'han', orderIndex: 0, name: '刘洋', rank: '直销员', color: '#2DD4BF' },
  { id: 'han2', parentId: 'han', orderIndex: 1, name: '孙悦', rank: '经销商', color: '#FB923C' },
  { id: 'han3', parentId: 'han', orderIndex: 2, name: '吴磊', rank: '直销员', color: '#2DD4BF' },

  { id: 'li1', parentId: 'li', orderIndex: 0, name: '陈志远', rank: '营销助理', color: '#34D399' },
  { id: 'li2', parentId: 'li', orderIndex: 1, name: '何静', rank: '直销员', color: '#2DD4BF' },
  { id: 'li3', parentId: 'li', orderIndex: 2, name: '马超', rank: '经销商', color: '#FB923C' },
  { id: 'li4', parentId: 'li', orderIndex: 3, name: '冯雪', rank: '直销员', color: '#2DD4BF' },

  { id: 'wang1', parentId: 'wang', orderIndex: 0, name: '高远', rank: '营销主任', color: '#22D3EE' },
  { id: 'wang2', parentId: 'wang', orderIndex: 1, name: '林夕', rank: '直销员', color: '#2DD4BF' },
  { id: 'wang3', parentId: 'wang', orderIndex: 2, name: '许诺', rank: '经销商', color: '#FB923C' },

  { id: 'zhao1', parentId: 'zhao', orderIndex: 0, name: '徐磊', rank: '高级营销主任', color: '#38BDF8' },
  { id: 'zhao2', parentId: 'zhao', orderIndex: 1, name: '邓超', rank: '直销员', color: '#2DD4BF' },

  { id: 'zhou1', parentId: 'zhou', orderIndex: 0, name: '郑爽', rank: '助理营销经理', color: '#818CF8' },
  { id: 'zhou2', parentId: 'zhou', orderIndex: 1, name: '黄磊', rank: '直销员', color: '#2DD4BF' },
  { id: 'zhou3', parentId: 'zhou', orderIndex: 2, name: '杨帆', rank: '经销商', color: '#FB923C' },

  { id: 'li1a', parentId: 'li1', orderIndex: 0, name: '陈小北', rank: '直销员', color: '#2DD4BF' },
  { id: 'li1b', parentId: 'li1', orderIndex: 1, name: '陈小南', rank: '直销员', color: '#2DD4BF' },
  { id: 'li2a', parentId: 'li2', orderIndex: 0, name: '何一', rank: '直销员', color: '#2DD4BF' },
  { id: 'li2b', parentId: 'li2', orderIndex: 1, name: '何二', rank: '直销员', color: '#2DD4BF' },
  { id: 'li3a', parentId: 'li3', orderIndex: 0, name: '马小', rank: '直销员', color: '#2DD4BF' },

  { id: 'han1a', parentId: 'han1', orderIndex: 0, name: '刘一', rank: '直销员', color: '#2DD4BF' },
  { id: 'han1b', parentId: 'han1', orderIndex: 1, name: '刘二', rank: '直销员', color: '#2DD4BF' },

  { id: 'wang1a', parentId: 'wang1', orderIndex: 0, name: '高小', rank: '直销员', color: '#2DD4BF' },
  { id: 'wang1b', parentId: 'wang1', orderIndex: 1, name: '高远二', rank: '直销员', color: '#2DD4BF' },
];

export function descendantCounts(members: DemoMember[]): Record<string, number> {
  const children = new Map<string, string[]>();
  for (const m of members) {
    if (!m.parentId) continue;
    const list = children.get(m.parentId) ?? [];
    list.push(m.id);
    children.set(m.parentId, list);
  }
  const counts: Record<string, number> = {};
  const visit = (id: string): number => {
    let total = 0;
    for (const child of children.get(id) ?? []) {
      total += 1 + visit(child);
    }
    counts[id] = total;
    return total;
  };
  visit('root');
  return counts;
}
