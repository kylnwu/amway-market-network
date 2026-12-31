// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function nowIso() {
  return new Date().toISOString();
}

function jsonError(e, status, code, message) {
  return e.json(status, { ok: false, error: { code: code, message: message } });
}

function readSetting(key, fallback) {
  try {
    const record = $app.findFirstRecordByData('settings', 'key', key);
    const value = record.getString('value');
    return value || fallback;
  } catch (err) {
    return fallback;
  }
}

function writeSetting(key, value) {
  let record;
  try {
    record = $app.findFirstRecordByData('settings', 'key', key);
  } catch (err) {
    record = new Record($app.findCollectionByNameOrId('settings'));
    record.set('key', key);
  }
  record.set('value', value);
  $app.save(record);
}

function writeAudit(actorType, actorId, action, targetType, targetId, before, after) {
  const collection = $app.findCollectionByNameOrId('audit_logs');
  const record = new Record(collection);
  record.set('actor_type', actorType);
  record.set('actor_id', actorId || '');
  record.set('action', action);
  record.set('target_type', targetType || '');
  record.set('target_id', targetId || '');
  record.set('before', before || {});
  record.set('after', after || {});
  $app.save(record);
}

function isAdminAuth(auth) {
  if (!auth) return false;
  const name = auth.collection().name;
  return name === 'admins' || name === '_superusers';
}

function isMemberAuth(auth) {
  return Boolean(auth) && auth.collection().name === 'members';
}

function defaultRankId() {
  return readSetting('default_rank_id', '');
}

function rankInfo(rankId) {
  if (!rankId) return { id: '', name: '', color: '#64748b' };
  try {
    const rank = $app.findRecordById('ranks', rankId);
    return {
      id: rank.id,
      name: rank.getString('name'),
      color: rank.getString('color'),
    };
  } catch (err) {
    return { id: rankId, name: '', color: '#64748b' };
  }
}

function memberPublic(record) {
  const rank = rankInfo(record.getString('rank'));
  return {
    id: record.id,
    name: record.getString('name'),
    phone: record.getString('phone'),
    gender: record.getString('gender'),
    avatar: record.getString('avatar'),
    wechat: record.getString('wechat'),
    city: record.getString('city'),
    joined_at: record.getString('joined_at'),
    rank: rank.id,
    rank_name: rank.name,
    rank_color: rank.color,
    sponsor: record.getString('sponsor'),
    parent: record.getString('parent'),
    birth_order: record.getInt('birth_order'),
    order_index: record.getInt('order_index'),
    state: record.getString('state') || 'normal',
    is_root: record.getBool('is_root'),
    must_change_password: record.getBool('must_change_password'),
  };
}

function memberTreeItem(record, parentId, orderIndex, descendants) {
  const rank = rankInfo(record.getString('rank'));
  return {
    id: record.id,
    parentId: parentId || null,
    orderIndex: orderIndex,
    isRoot: record.getBool('is_root'),
    name: record.getString('name'),
    rank: rank.id,
    rankName: rank.name,
    rankColor: rank.color,
    state: record.getString('state') || 'normal',
    descendants: descendants,
  };
}

function allLiveMembers() {
  const all = $app.findAllRecords('members');
  return all.filter((m) => m.getString('state') !== 'deleted');
}

function childrenMap(members) {
  const map = {};
  members.forEach((m) => {
    const parent = m.getString('parent');
    if (!parent) return;
    if (!map[parent]) map[parent] = [];
    map[parent].push(m);
  });
  Object.keys(map).forEach((key) => {
    map[key].sort((a, b) => a.getInt('order_index') - b.getInt('order_index'));
  });
  return map;
}

function descendantCountMap(members) {
  const map = childrenMap(members);
  const counts = {};
  const visit = (id) => {
    let total = 0;
    (map[id] || []).forEach((child) => {
      total += 1 + visit(child.id);
    });
    counts[id] = total;
    return total;
  };
  members.forEach((m) => {
    if (m.getBool('is_root')) visit(m.id);
  });
  // Visit any disconnected nodes too (defensive)
  members.forEach((m) => {
    if (counts[m.id] === undefined) visit(m.id);
  });
  return counts;
}

function ancestorsOf(record) {
  const out = [];
  let cursor = record;
  let guard = 0;
  while (cursor && guard < 2000) {
    out.push(cursor.id);
    const parentId = cursor.getString('parent');
    if (!parentId) break;
    try {
      cursor = $app.findRecordById('members', parentId);
    } catch (err) {
      break;
    }
    guard += 1;
  }
  return out;
}

function descendantsOf(record, members) {
  const map = childrenMap(members);
  const out = [];
  const stack = [record.id];
  while (stack.length) {
    const id = stack.pop();
    (map[id] || []).forEach((child) => {
      out.push(child.id);
      stack.push(child.id);
    });
  }
  return out;
}

function visibleIds(viewer) {
  const live = allLiveMembers();
  const byId = {};
  live.forEach((m) => {
    byId[m.id] = m;
  });
  if (!byId[viewer.id]) return {};
  const set = {};
  ancestorsOf(viewer).forEach((id) => {
    if (byId[id]) set[id] = true;
  });
  descendantsOf(viewer, live).forEach((id) => {
    if (byId[id]) set[id] = true;
  });
  return set;
}

function buildTree(viewer, asAdmin) {
  const live = allLiveMembers();
  const counts = descendantCountMap(live);
  let visible = {};
  if (asAdmin) {
    live.forEach((m) => {
      visible[m.id] = true;
    });
  } else {
    visible = visibleIds(viewer);
  }

  const nodes = [];
  live.forEach((m) => {
    if (!visible[m.id]) return;
    const parent = m.getString('parent');
    const parentVisible = parent && visible[parent] ? parent : null;
    nodes.push(memberTreeItem(m, parentVisible, m.getInt('order_index'), counts[m.id] || 0));
  });

  let rootId = readSetting('root_member_id', '');
  if (!rootId) {
    const roots = live.filter((m) => m.getBool('is_root'));
    if (roots.length) rootId = roots[0].id;
  }
  return { nodes: nodes, rootId: rootId };
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) return false;
  if (!/[A-Za-z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  return true;
}

function uniquePhone(phone) {
  try {
    $app.findFirstRecordByData('members', 'phone', phone);
    return false;
  } catch (err) {
    return true;
  }
}

function nextBirthOrder(sponsorId) {
  if (!sponsorId) return 0;
  const list = $app.findRecordsByFilter('members', 'sponsor = {:sponsor}', '', 1000, 0, { sponsor: sponsorId });
  let max = -1;
  list.forEach((m) => {
    const value = m.getInt('birth_order');
    if (value > max) max = value;
  });
  return max + 1;
}

function nextOrderIndex(parentId) {
  if (!parentId) return 0;
  const list = $app.findRecordsByFilter('members', 'parent = {:parent}', '', 1000, 0, { parent: parentId });
  let max = -1;
  list.forEach((m) => {
    const value = m.getInt('order_index');
    if (value > max) max = value;
  });
  return max + 1;
}

function createMember(data) {
  const collection = $app.findCollectionByNameOrId('members');
  const record = new Record(collection);
  record.set('email', data.phone + '@member.local');
  record.set('emailVisibility', false);
  record.set('verified', true);
  record.setPassword(data.password);
  record.set('name', data.name);
  record.set('phone', data.phone);
  record.set('gender', data.gender);
  record.set('wechat', data.wechat || '');
  record.set('city', data.city || '');
  record.set('joined_at', data.joined_at || nowIso());
  record.set('rank', data.rank || defaultRankId());
  record.set('sponsor', data.sponsor || '');
  record.set('parent', data.parent || '');
  record.set('birth_order', data.birth_order || 0);
  record.set('order_index', data.order_index || 0);
  record.set('state', 'normal');
  record.set('is_root', Boolean(data.is_root));
  record.set('must_change_password', false);
  record.set('token_version', 1);
  record.set('note', data.note || '');
  record.set('invited_by_link', data.invited_by_link || '');
  $app.save(record);
  return record;
}

function linkIsActive(link) {
  if (!link) return false;
  if (link.getString('revoked_at')) return false;
  const expires = link.getString('expires_at');
  if (!expires) return false;
  if (new Date(expires).getTime() <= Date.now()) return false;
  try {
    const creator = $app.findRecordById('members', link.getString('creator'));
    return creator.getString('state') === 'normal';
  } catch (err) {
    return false;
  }
}

function activeLinkCount(memberId) {
  const links = $app.findRecordsByFilter('invite_links', 'creator = {:creator}', '', 100, 0, { creator: memberId });
  let count = 0;
  links.forEach((link) => {
    if (linkIsActive(link)) count += 1;
  });
  return count;
}

function linkStatus(link) {
  if (link.getString('revoked_at')) return 'revoked';
  const expires = link.getString('expires_at');
  if (!expires || new Date(expires).getTime() <= Date.now()) return 'expired';
  try {
    const creator = $app.findRecordById('members', link.getString('creator'));
    if (creator.getString('state') !== 'normal') return 'revoked';
  } catch (err) {
    return 'revoked';
  }
  return 'active';
}

module.exports = {
  nowIso,
  jsonError,
  readSetting,
  writeSetting,
  writeAudit,
  isAdminAuth,
  isMemberAuth,
  defaultRankId,
  rankInfo,
  memberPublic,
  memberTreeItem,
  allLiveMembers,
  buildTree,
  validatePasswordStrength,
  uniquePhone,
  nextBirthOrder,
  nextOrderIndex,
  createMember,
  linkIsActive,
  activeLinkCount,
  linkStatus,
  visibleIds,
};
