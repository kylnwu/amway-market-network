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
    nickname: record.getString('nickname'),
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
    note: record.getString('note'),
  };
}

function memberTreeItem(record, parentId, orderIndex, descendants, cachedRank) {
  const rank = cachedRank || rankInfo(record.getString('rank'));
  return {
    id: record.id,
    parentId: parentId || null,
    orderIndex: orderIndex,
    isRoot: record.getBool('is_root'),
    nickname: record.getString('nickname'),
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

function descendantCountMap(members, existingMap) {
  const map = existingMap || childrenMap(members);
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

function descendantsOf(record, members, existingMap) {
  const map = existingMap || childrenMap(members);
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

function visibleIds(viewer, existingMembers, existingMap) {
  const live = existingMembers || allLiveMembers();
  const byId = {};
  live.forEach((m) => {
    byId[m.id] = m;
  });
  if (!byId[viewer.id]) return {};
  const set = {};
  // Walk ancestors in memory instead of one DB lookup per level.
  let cursor = byId[viewer.id];
  let guard = 0;
  while (cursor && guard < 2000) {
    set[cursor.id] = true;
    const parentId = cursor.getString('parent');
    if (!parentId || !byId[parentId]) break;
    cursor = byId[parentId];
    guard += 1;
  }
  descendantsOf(viewer, live, existingMap || childrenMap(live)).forEach((id) => {
    if (byId[id]) set[id] = true;
  });
  return set;
}

function buildTree(viewer, asAdmin) {
  const live = allLiveMembers();
  const childMap = childrenMap(live);
  const counts = descendantCountMap(live, childMap);
  const ranks = {};
  $app.findAllRecords('ranks').forEach((r) => {
    ranks[r.id] = { id: r.id, name: r.getString('name'), color: r.getString('color') };
  });
  let visible = {};
  if (asAdmin) {
    live.forEach((m) => {
      visible[m.id] = true;
    });
  } else {
    visible = visibleIds(viewer, live, childMap);
  }

  const nodes = [];
  live.forEach((m) => {
    if (!visible[m.id]) return;
    const parent = m.getString('parent');
    const parentVisible = parent && visible[parent] ? parent : null;
    nodes.push(memberTreeItem(m, parentVisible, m.getInt('order_index'), counts[m.id] || 0, ranks[m.getString('rank')]));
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


function memberAudit(record) {
  const rank = rankInfo(record.getString('rank'));
  return {
    nickname: record.getString('nickname'),
    phone: record.getString('phone'),
    gender: record.getString('gender'),
    avatar: record.getString('avatar'),
    wechat: record.getString('wechat'),
    city: record.getString('city'),
    joined_at: record.getString('joined_at'),
    rank: rank.id,
    rank_name: rank.name,
    note: record.getString('note'),
    state: record.getString('state') || 'normal',
  };
}

function phoneTakenByOther(phone, memberId) {
  try {
    const found = $app.findFirstRecordByData('members', 'phone', phone);
    return found.id !== memberId;
  } catch (err) {
    return false;
  }
}

function todayAsia() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

function validRankId(rankId) {
  if (!rankId) return false;
  try {
    $app.findRecordById('ranks', rankId);
    return true;
  } catch (err) {
    return false;
  }
}


function adminRankList() {
  return $app.findRecordsByFilter('ranks', '', 'sort_order', 500, 0, {});
}

function rankMemberCount(rankId) {
  const all = $app.findAllRecords('members');
  let count = 0;
  all.forEach((m) => {
    if (m.getString('rank') === rankId) count += 1;
  });
  return count;
}

function rankColorTaken(color, exceptId) {
  const list = $app.findAllRecords('ranks');
  return list.some((r) => r.getString('color').toUpperCase() === color && r.id !== exceptId);
}

function rankNameTaken(name, exceptId) {
  const list = $app.findAllRecords('ranks');
  return list.some((r) => r.getString('name') === name && r.id !== exceptId);
}

function auditActorLabel(record) {
  const type = record.getString('actor_type');
  const id = record.getString('actor_id');
  if (type === 'system') return '系统';
  if (type === 'member') {
    try {
      return $app.findRecordById('members', id).getString('nickname');
    } catch (err) {
      return id;
    }
  }
  if (type === 'admin') {
    try {
      const admin = $app.findRecordById('admins', id);
      return admin.getString('username') || admin.getString('email') || id;
    } catch (err) {
      try {
        return $app.findRecordById('_superusers', id).getString('email') || id;
      } catch (err2) {
        return id;
      }
    }
  }
  return id;
}

function auditTargetLabel(record) {
  const type = record.getString('target_type');
  const id = record.getString('target_id');
  if (!id) return '';
  if (type === 'member') {
    try {
      return $app.findRecordById('members', id).getString('nickname');
    } catch (err) {
      return id;
    }
  }
  if (type === 'rank') {
    try {
      return $app.findRecordById('ranks', id).getString('name');
    } catch (err) {
      return id;
    }
  }
  if (type === 'deletion_request') {
    try {
      const request = $app.findRecordById('deletion_requests', id);
      return $app.findRecordById('members', request.getString('target')).getString('nickname');
    } catch (err) {
      return id;
    }
  }
  return id;
}


function avatarMime(filename) {
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function saveAvatar(e, record) {
  const pair = e.request.formFile('file');
  const header = pair && pair[1] ? pair[1] : null;
  if (!header) return jsonError(e, 400, 'VALIDATION', '请选择头像文件');
  if (header.size > 2097152) return jsonError(e, 400, 'FILE_TOO_LARGE', '头像不能超过 2MB');
  const filename = String(header.filename || '');
  if (!/\.(jpe?g|png|webp)$/i.test(filename)) {
    return jsonError(e, 400, 'FILE_TYPE', '只支持 jpg、png、webp');
  }
  record.set('avatar', $filesystem.fileFromMultipart(header));
  $app.save(record);

  // Re-encode the uploaded image to a 256x256 square JPEG and replace the
  // original file. PocketBase's thumbnail pipeline decodes the pixels, so
  // EXIF metadata (including GPS) is not carried over.
  try {
    const fs = $app.newFilesystem();
    const originalKey = record.collection().id + '/' + record.id + '/' + record.getString('avatar');
    const tempKey = record.collection().id + '/' + record.id + '/avatar_256.jpg';
    fs.createThumb(originalKey, tempKey, '256x256');
    const processed = fs.getReuploadableFile(tempKey, false);
    record.set('avatar', processed);
    $app.save(record);
    try {
      fs.delete(tempKey);
    } catch (err) {
      // temp thumb is already gone if PocketBase cleaned it up
    }
    fs.close();
  } catch (err) {
    // Keep the original upload rather than failing the whole request if a
    // platform build lacks thumbnail support.
  }
  return null;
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
  record.set('nickname', data.nickname);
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

function toMillis(value) {
  if (!value) return 0;
  return new Date(String(value).replace(' ', 'T')).getTime();
}

function nowPlusDays(days) {
  return new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
}

function createNotification(recipientType, recipientId, type, title, body, payload) {
  const collection = $app.findCollectionByNameOrId('notifications');
  const record = new Record(collection);
  record.set('recipient_type', recipientType);
  record.set('recipient_id', recipientId);
  record.set('type', type);
  record.set('title', title);
  record.set('body', body);
  record.set('payload', payload || {});
  $app.save(record);
  return record;
}

function notificationPublic(record) {
  return {
    id: record.id,
    type: record.getString('type'),
    title: record.getString('title'),
    body: record.getString('body'),
    payload: record.get('payload') || {},
    read_at: record.getString('read_at'),
    created: record.getString('created'),
  };
}

function notifyAdmins(type, title, body, payload) {
  const admins = $app.findAllRecords('admins');
  if (admins.length === 0) {
    createNotification('admin', 'all', type, title, body, payload);
    return;
  }
  admins.forEach((admin) => createNotification('admin', admin.id, type, title, body, payload));
}

function revokeLinksForMember(memberId, reason) {
  const links = $app.findRecordsByFilter('invite_links', 'creator = {:creator}', '', 500, 0, { creator: memberId });
  links.forEach((link) => {
    if (link.getString('revoked_at')) return;
    link.set('revoked_at', nowIso());
    link.set('revoke_reason', reason);
    $app.save(link);
  });
}

function activeDeletionFor(targetId) {
  const list = $app.findRecordsByFilter('deletion_requests', 'target = {:target}', '', 100, 0, { target: targetId });
  for (const record of list) {
    const status = record.getString('status');
    if (status === 'pending' || status === 'grace') return record;
  }
  return null;
}

function recentRejection(requesterId, targetId) {
  const list = $app.findRecordsByFilter('deletion_requests', 'target = {:target}', '', 100, 0, { target: targetId });
  let latest = 0;
  list.forEach((record) => {
    if (record.getString('requester') !== requesterId) return;
    if (record.getString('status') !== 'rejected') return;
    latest = Math.max(latest, toMillis(record.getString('resolved_at')));
  });
  if (!latest) return false;
  return Date.now() - latest < 3 * 24 * 3600 * 1000;
}

function moveChildrenUp(record) {
  const recordId = record.id;
  const parentId = record.getString('parent');
  if (!parentId) return;
  const parent = $app.findRecordById('members', parentId);

  const allMembers = $app.findAllRecords('members');
  const allSiblings = allMembers.filter((m) => m.getString('parent') === parentId);
  const siblings = allSiblings.filter((m) => m.getString('state') !== 'deleted');
  const slot = siblings.findIndex((m) => m.id === recordId);

  const allChildren = allMembers.filter((m) => m.getString('parent') === recordId);
  const children = allChildren.filter((m) => m.getString('state') !== 'deleted');

  // Move the deleted record out of the parent's child list first. Point it
  // at itself with a unique high order so it never collides with its own
  // children or live siblings while we reorder.
  record.set('parent', recordId);
  record.set('order_index', maxOrderForParent(recordId) + 1);
  $app.save(record);

  const next = siblings.filter((m) => m.id !== recordId);
  if (children.length > 0) {
    const insertAt = slot < 0 ? next.length : Math.min(slot, next.length);
    next.splice(insertAt, 0, children[0]);
    for (let i = 1; i < children.length; i += 1) next.push(children[i]);
  }

  next.forEach((member, index) => {
    member.set('parent', parentId);
    member.set('order_index', index);
    $app.save(member);
  });

  // The deleted record no longer participates in the parent's child list.
  // Point parent at itself so the (parent, order_index) unique index never
  // collides with live siblings. sponsor_id stays untouched for restore.
  record.set('parent', recordId);
  record.set('state', 'deleted');
  record.set('deleted_at', nowIso());
  record.set('token_version', record.getInt('token_version') + 1);
  $app.save(record);
  return parent;
}

function deleteMember(record, actorType, actorId) {
  if (record.getBool('is_root')) throw new Error('root cannot be deleted');
  const parent = moveChildrenUp(record);
  record.set('deleted_by', actorType + ':' + (actorId || ''));
  $app.save(record);
  return parent;
}

function deletionRequestPublic(record) {
  return {
    id: record.id,
    requester: record.getString('requester'),
    target: record.getString('target'),
    status: record.getString('status'),
    requested_at: record.getString('requested_at'),
    grace_days: record.getInt('grace_days'),
    grace_started_at: record.getString('grace_started_at'),
    deadline_at: record.getString('deadline_at'),
    resolved_at: record.getString('resolved_at'),
    resolved_by: record.getString('resolved_by'),
  };
}

function sweepDeletions() {
  const requests = $app.findRecordsByFilter('deletion_requests', '', '', 1000, 0, {});
  let count = 0;
  requests.forEach((request) => {
    const status = request.getString('status');
    if (status !== 'pending' && status !== 'grace') return;
    const deadline = toMillis(request.getString('deadline_at'));
    if (!deadline || deadline > Date.now()) return;

    const targetId = request.getString('target');
    let target;
    try {
      target = $app.findRecordById('members', targetId);
    } catch (err) {
      return;
    }

    request.set('status', 'auto_deleted');
    request.set('resolved_at', nowIso());
    request.set('resolved_by', 'system');
    $app.save(request);

    if (target.getString('state') !== 'deleted') {
      deleteMember(target, 'system', '');
    }

    createNotification(
      'member',
      request.getString('requester'),
      'deletion.auto',
      '删除已自动完成',
      target.getString('nickname') + ' 的 60 天期限已到，系统已自动删除。',
      { request: request.id, target: targetId },
    );
    notifyAdmins(
      'deletion.auto',
      '删除已自动完成',
      target.getString('nickname') + ' 已到期自动删除。',
      { request: request.id, target: targetId },
    );
    writeAudit('system', '', 'deletion.auto', 'deletion_request', request.id, {}, { target: targetId });
    count += 1;
  });
  return count;
}

function maxOrderForParent(parentId) {
  let max = -1;
  const list = $app.findRecordsByFilter('members', 'parent = {:parent}', '', 5000, 0, { parent: parentId });
  list.forEach((m) => {
    const value = m.getInt('order_index');
    if (value > max) max = value;
  });
  return max;
}

function restoreMember(record, actorType, actorId) {
  if (record.getBool('is_root')) throw new Error('root cannot be restored');
  if (record.getString('state') !== 'deleted') throw new Error('not deleted');

  const allBefore = $app.findAllRecords('members');
  const beforeById = {};
  allBefore.forEach((m) => { beforeById[m.id] = m; });

  // New parent: sponsor if alive, otherwise nearest non-deleted sponsor ancestor.
  let parentId = record.getString('sponsor');
  let guard = 0;
  while (parentId && guard < 5000) {
    const candidate = beforeById[parentId];
    if (candidate && candidate.getString('state') !== 'deleted') break;
    parentId = candidate ? candidate.getString('sponsor') : '';
    guard += 1;
  }
  if (!parentId) {
    const root = allBefore.find((m) => m.getBool('is_root'));
    parentId = root ? root.id : '';
  }
  if (!parentId) throw new Error('no parent for restore');

  record.set('state', 'normal');
  record.set('parent', parentId);
  record.set('order_index', maxOrderForParent(parentId) + 1);
  record.set('deleted_at', '');
  record.set('deleted_by', '');
  record.set('token_version', record.getInt('token_version') + 1);
  $app.save(record);

  const all = $app.findAllRecords('members');
  const byId = {};
  byId[record.id] = record;
  all.forEach((m) => { if (!byId[m.id]) byId[m.id] = m; });

  const bySponsor = {};
  all.forEach((m) => {
    const sponsor = m.getString('sponsor');
    if (!sponsor) return;
    if (!bySponsor[sponsor]) bySponsor[sponsor] = [];
    bySponsor[sponsor].push(m);
  });

  // Collect every descendant by sponsor (including deleted nodes).
  const subtree = [];
  const stack = [record.id];
  let step = 0;
  while (stack.length && step < 20000) {
    const id = stack.pop();
    const kids = bySponsor[id] || [];
    kids.forEach((kid) => {
      subtree.push(kid);
      stack.push(kid.id);
    });
    step += 1;
  }

  const touchedParents = {};
  // Reattach every non-deleted descendant to its nearest non-deleted sponsor ancestor.
  subtree.forEach((descendant) => {
    if (descendant.getString('state') === 'deleted') return;
    let p = descendant.getString('sponsor');
    let inner = 0;
    while (p && inner < 5000) {
      const candidate = byId[p];
      if (candidate && candidate.getString('state') !== 'deleted') break;
      p = candidate ? candidate.getString('sponsor') : '';
      inner += 1;
    }
    if (!p) return;
    if (descendant.getString('parent') !== p) {
      descendant.set('parent', p);
      descendant.set('order_index', maxOrderForParent(p) + 1);
      $app.save(descendant);
    }
    touchedParents[p] = true;
  });
  touchedParents[parentId] = true;

  // Rebuild sibling order for touched parents by original birth_order.
  Object.keys(touchedParents).forEach((pid) => {
    const kids = $app.findRecordsByFilter('members', 'parent = {:parent}', 'birth_order', 5000, 0, { parent: pid });
    const live = kids.filter((kid) => kid.getString('state') !== 'deleted');
    // Move everyone to a high temporary order first, then assign 0..n.
    // This avoids transient collisions with the (parent, order_index)
    // unique index.
    live.forEach((kid, index) => {
      kid.set('order_index', 100000 + index);
      $app.save(kid);
    });
    live.forEach((kid, index) => {
      kid.set('order_index', index);
      $app.save(kid);
    });
  });

  createNotification(
    'member',
    record.id,
    'member.restored',
    '节点已恢复',
    '管理员已恢复你的节点。上下级关系已按原注册关系收回。',
    { member: record.id },
  );
  writeAudit(actorType || 'admin', actorId || '', 'member.restore', 'member', record.id, {}, { parent: parentId });
  return record;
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
  avatarMime,
  saveAvatar,
  uniquePhone,
  nextBirthOrder,
  nextOrderIndex,
  createMember,
  memberAudit,
  phoneTakenByOther,
  todayAsia,
  validRankId,
  adminRankList,
  rankMemberCount,
  rankColorTaken,
  rankNameTaken,
  auditActorLabel,
  auditTargetLabel,
  linkIsActive,
  activeLinkCount,
  linkStatus,
  visibleIds,
  toMillis,
  nowPlusDays,
  createNotification,
  notificationPublic,
  notifyAdmins,
  revokeLinksForMember,
  activeDeletionFor,
  recentRejection,
  moveChildrenUp,
  deleteMember,
  deletionRequestPublic,
  sweepDeletions,
  restoreMember,
  maxOrderForParent,
};
